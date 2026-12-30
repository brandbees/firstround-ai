"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { addUsage, costUsd, emptyUsage, type UsageTotals } from "@/lib/cost";
import { englishCaption } from "@/lib/english-caption";
import { interviewerClosedScreen, screenIsComplete } from "@/lib/screen-progress";
import { withWebmDuration } from "@/lib/webm-duration";
import { MicTest } from "./mic-test";

type Line = { role: "candidate" | "interviewer"; text: string; at?: number };

function formatTime(total: number) {
  const m = Math.floor(total / 60)
    .toString()
    .padStart(2, "0");
  const s = Math.floor(total % 60)
    .toString()
    .padStart(2, "0");
  return `${m}:${s}`;
}

function formatCap(total: number) {
  const m = Math.floor(total / 60);
  const s = Math.floor(total % 60)
    .toString()
    .padStart(2, "0");
  return `${m}:${s}`;
}

export function VoiceRoom({
  capSeconds,
  title = "Voice screen",
  subtitle = "Short voice screen",
  consentLocked = false,
  allowRetry = true,
  questions = [],
  rolePlay = "",
}: {
  capSeconds: number;
  title?: string;
  subtitle?: string;
  consentLocked?: boolean;
  allowRetry?: boolean;
  questions?: string[];
  rolePlay?: string;
}) {
  const router = useRouter();
  const [liveCap, setLiveCap] = useState(capSeconds);
  const [consent, setConsent] = useState(consentLocked);
  const [status, setStatus] = useState<"idle" | "connecting" | "live" | "saving" | "ended" | "error">("idle");
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const [lines, setLines] = useState<Line[]>([]);
  const [draft, setDraft] = useState<Line | null>(null);
  const [result, setResult] = useState<{ durationSec: number; costUsd: number } | null>(null);
  const [micReady, setMicReady] = useState(false);
  const [micNote, setMicNote] = useState<string | null>(null);
  const [micOpen, setMicOpen] = useState(false);
  const [bonusNote, setBonusNote] = useState<string | null>(null);

  const pcRef = useRef<RTCPeerConnection | null>(null);
  const dcRef = useRef<RTCDataChannel | null>(null);
  const micRef = useRef<MediaStream | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const sessionIdRef = useRef<string | null>(null);
  const usageRef = useRef<UsageTotals>(emptyUsage());
  const linesRef = useRef<Line[]>([]);
  const startedAtRef = useRef<number | null>(null);
  const endingRef = useRef(false);
  const abortRef = useRef(false);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const mixRef = useRef<AudioContext | null>(null);
  const mixDestRef = useRef<MediaStreamAudioDestinationNode | null>(null);
  const connectStartedRef = useRef<number | null>(null);
  const connectMsRef = useRef<number | null>(null);
  const recordedAtRef = useRef<number | null>(null);
  const connectedRef = useRef(false);
  const clockStartedRef = useRef(false);
  const connectTimerRef = useRef<number | null>(null);
  const dropTimerRef = useRef<number | null>(null);
  const persistTimerRef = useRef<number | null>(null);
  const persistTickRef = useRef<number | null>(null);
  const audioUploadRef = useRef(Promise.resolve());
  const audioUploadBusyRef = useRef(false);
  const lastAudioBytesRef = useRef(0);
  const bonusUsedRef = useRef(false);
  const extendingRef = useRef(false);
  const liveCapRef = useRef(capSeconds);
  const startRequestedRef = useRef(false);
  const warmingRef = useRef(false);
  const greetingSentRef = useRef(false);
  const greetingDoneRef = useRef(false);
  const interviewerSpeakingRef = useRef(false);
  const interviewerSpokeRef = useRef(false);
  const connectPromiseRef = useRef<Promise<void> | null>(null);

  const remaining = Math.max(liveCap - elapsed, 0);
  const liveCost = useMemo(() => costUsd("gpt-realtime-2.1-mini", usageRef.current), [lines, elapsed]);
  const transcriptRef = useRef<HTMLDivElement | null>(null);
  const capLabel = formatCap(liveCap);
  const draftRef = useRef<Line | null>(null);

  useEffect(() => {
    const pane = transcriptRef.current;
    if (!pane) return;
    pane.scrollTop = pane.scrollHeight;
  }, [lines, draft]);

  useEffect(() => {
    return () => {
      void stopRecorder();
      stopMedia();
    };
  }, []);

  useEffect(() => {
    if (status !== "live" && status !== "connecting") return;
    const warn = (event: BeforeUnloadEvent) => {
      flushLiveProgress();
      event.preventDefault();
      event.returnValue = "";
    };
    const onHide = () => flushLiveProgress();
    const onVisibility = () => {
      if (document.visibilityState === "hidden") flushLiveProgress();
    };
    persistTickRef.current = window.setInterval(() => {
      void mixRef.current?.resume().catch(() => undefined);
      void persistProgress();
      void uploadAudioSnapshot();
    }, 4000);
    window.addEventListener("beforeunload", warn);
    window.addEventListener("pagehide", onHide);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      if (persistTickRef.current) window.clearInterval(persistTickRef.current);
      persistTickRef.current = null;
      window.removeEventListener("beforeunload", warn);
      window.removeEventListener("pagehide", onHide);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [status]);

  useEffect(() => {
    if (status !== "live") return;
    const id = window.setInterval(() => {
      if (!startedAtRef.current) return;
      const next = Math.floor((Date.now() - startedAtRef.current) / 1000);
      setElapsed(next);
      if (next >= liveCapRef.current) {
        void handleTimeUp();
      }
    }, 250);
    return () => window.clearInterval(id);
  }, [status, liveCap]);

  useEffect(() => {
    if (status !== "live" || draft || endingRef.current) return;
    if (!screenIsComplete({ questions, rolePlay, transcript: lines })) return;
    if (!interviewerClosedScreen(lines)) return;
    const last = lines[lines.length - 1];
    if (!last || last.role !== "interviewer") return;
    setBonusNote("The questions are complete. The call will end in a moment.");
    const id = window.setTimeout(() => {
      if (!endingRef.current) void endCall("complete");
    }, 2500);
    return () => window.clearTimeout(id);
  }, [status, lines, draft, questions, rolePlay]);

  function lineStamp() {
    if (!startedAtRef.current) return 0;
    return Math.max(0, (Date.now() - startedAtRef.current) / 1000);
  }

  function pushLine(role: Line["role"], text: string) {
    const clean = englishCaption(text);
    if (!clean) return;
    const last = linesRef.current[linesRef.current.length - 1];
    const at = lineStamp();
    const next =
      last && last.role === role && (clean.startsWith(last.text) || last.text.startsWith(clean))
        ? [
            ...linesRef.current.slice(0, -1),
            { role, text: clean.length >= last.text.length ? clean : last.text, at: last.at ?? at },
          ]
        : [...linesRef.current, { role, text: clean, at }];
    linesRef.current = next;
    setLines(next);
    draftRef.current = null;
    setDraft(null);
    schedulePersist();
  }

  function setLiveDraft(role: Line["role"], text: string) {
    const clean = englishCaption(text);
    const next = clean ? { role, text: clean } : null;
    draftRef.current = next;
    setDraft(next);
  }

  function deviceKind() {
    return /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent) ? "phone" : "laptop";
  }

  function pickMime() {
    const types = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4"];
    return types.find((type) => MediaRecorder.isTypeSupported(type)) ?? "";
  }

  async function prepareMix(mic: MediaStream) {
    const ctx = new AudioContext();
    if (ctx.state === "suspended") await ctx.resume();
    const dest = ctx.createMediaStreamDestination();
    ctx.createMediaStreamSource(mic).connect(dest);
    mixRef.current = ctx;
    mixDestRef.current = dest;
    chunksRef.current = [];
  }

  function startRecorder() {
    const dest = mixDestRef.current;
    if (!dest || recorderRef.current) return;
    const mime = pickMime();
    const recorder = mime ? new MediaRecorder(dest.stream, { mimeType: mime }) : new MediaRecorder(dest.stream);
    recorder.ondataavailable = (event) => {
      if (event.data.size > 0) chunksRef.current.push(event.data);
    };
    recorder.start(1000);
    recorderRef.current = recorder;
    recordedAtRef.current = Date.now();
  }

  function stopRecorder() {
    const recorder = recorderRef.current;
    if (!recorder || recorder.state === "inactive") {
      mixRef.current?.close().catch(() => undefined);
      mixRef.current = null;
      mixDestRef.current = null;
      recorderRef.current = null;
      return Promise.resolve<Blob | null>(null);
    }

    return new Promise<Blob | null>((resolve) => {
      recorder.onstop = () => {
        const type = recorder.mimeType || "audio/webm";
        const raw = chunksRef.current.length ? new Blob(chunksRef.current, { type }) : null;
        const durationMs = recordedAtRef.current ? Date.now() - recordedAtRef.current : 0;
        mixRef.current?.close().catch(() => undefined);
        mixRef.current = null;
        mixDestRef.current = null;
        recorderRef.current = null;
        chunksRef.current = [];
        recordedAtRef.current = null;
        if (!raw) {
          resolve(null);
          return;
        }
        void withWebmDuration(raw, durationMs)
          .then(resolve)
          .catch(() => resolve(raw));
      };
      if (recorder.state === "recording") recorder.requestData();
      recorder.stop();
    });
  }

  function transcriptForSave() {
    const draft = draftRef.current;
    if (!draft?.text) return linesRef.current;
    return [...linesRef.current, { ...draft, at: lineStamp() }];
  }

  function schedulePersist() {
    if (persistTimerRef.current) window.clearTimeout(persistTimerRef.current);
    persistTimerRef.current = window.setTimeout(() => {
      persistTimerRef.current = null;
      void persistProgress();
    }, 400);
  }

  async function persistProgress(keepalive = false) {
    const sessionId = sessionIdRef.current;
    if (!sessionId || endingRef.current) return;
    const transcript = transcriptForSave();
    if (!transcript.length && !clockStartedRef.current) return;
    await fetch("/api/realtime/progress", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        sessionId,
        transcript,
        usage: usageRef.current,
      }),
      keepalive,
    }).catch(() => undefined);
  }

  function persistBeacon() {
    const sessionId = sessionIdRef.current;
    if (!sessionId || endingRef.current) return;
    const payload = JSON.stringify({
      sessionId,
      transcript: transcriptForSave(),
      usage: usageRef.current,
    });
    const sent = navigator.sendBeacon?.(
      "/api/realtime/progress",
      new Blob([payload], { type: "application/json" }),
    );
    if (!sent) void persistProgress(true);
  }

  async function postAudio(sessionId: string, blob: Blob, keepalive = false) {
    const send = async () => {
      const form = new FormData();
      form.set("sessionId", sessionId);
      form.set("audio", blob, `call.${blob.type.includes("mp4") ? "m4a" : "webm"}`);
      const useKeepalive = keepalive && blob.size < 60000;
      for (let attempt = 0; attempt < 3; attempt += 1) {
        try {
          const response = await fetch("/api/realtime/audio", {
            method: "POST",
            body: form,
            keepalive: useKeepalive,
          });
          if (response.ok) {
            lastAudioBytesRef.current = Math.max(lastAudioBytesRef.current, blob.size);
            return true;
          }
        } catch {
          // Retry below.
        }
        await new Promise((resolve) => window.setTimeout(resolve, 350 * (attempt + 1)));
      }
      return false;
    };

    const run = audioUploadRef.current.then(send, send);
    audioUploadRef.current = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  }

  function screenDone(transcript: Line[]) {
    return screenIsComplete({ questions, rolePlay, transcript });
  }

  async function handleTimeUp() {
    if (endingRef.current || extendingRef.current) return;
    if (screenDone(linesRef.current)) {
      void endCall("complete");
      return;
    }
    const sessionId = sessionIdRef.current;
    if (!bonusUsedRef.current && sessionId) {
      extendingRef.current = true;
      await persistProgress();
      try {
        const response = await fetch("/api/realtime/extend", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ sessionId }),
        });
        const data = (await response.json().catch(() => null)) as {
          capSeconds?: number;
          extended?: boolean;
        } | null;
        if (response.ok && typeof data?.capSeconds === "number" && data.capSeconds > liveCapRef.current) {
          bonusUsedRef.current = true;
          liveCapRef.current = data.capSeconds;
          setLiveCap(data.capSeconds);
          setBonusNote("A question is still open. You have up to 3 extra minutes.");
          extendingRef.current = false;
          return;
        }
      } catch {
        // Fall through and end the call.
      }
      extendingRef.current = false;
    }
    void endCall("cap");
  }

  async function uploadAudioSnapshot(keepalive = false) {
    const sessionId = sessionIdRef.current;
    const recorder = recorderRef.current;
    if (!sessionId || endingRef.current || !recorder || recorder.state === "inactive") return;
    if (audioUploadBusyRef.current) return;
    if (!chunksRef.current.length) return;
    const type = recorder.mimeType || "audio/webm";
    const blob = new Blob(chunksRef.current, { type });
    if (!blob.size || blob.size <= lastAudioBytesRef.current) return;
    audioUploadBusyRef.current = true;
    try {
      await postAudio(sessionId, blob, keepalive);
    } finally {
      audioUploadBusyRef.current = false;
    }
  }

  function flushLiveProgress() {
    if (persistTimerRef.current) window.clearTimeout(persistTimerRef.current);
    persistTimerRef.current = null;
    persistBeacon();
    void uploadAudioSnapshot(true);
  }

  function clearConnectTimers() {
    if (connectTimerRef.current) window.clearTimeout(connectTimerRef.current);
    if (dropTimerRef.current) window.clearTimeout(dropTimerRef.current);
    if (persistTimerRef.current) window.clearTimeout(persistTimerRef.current);
    if (persistTickRef.current) window.clearInterval(persistTickRef.current);
    connectTimerRef.current = null;
    dropTimerRef.current = null;
    persistTimerRef.current = null;
    persistTickRef.current = null;
  }

  function stopMedia() {
    clearConnectTimers();
    dcRef.current?.close();
    pcRef.current?.close();
    micRef.current?.getTracks().forEach((track) => track.stop());
    if (audioRef.current) audioRef.current.srcObject = null;
    dcRef.current = null;
    pcRef.current = null;
    micRef.current = null;
  }

  function waitForIceGathering(pc: RTCPeerConnection) {
    if (pc.iceGatheringState === "complete") return Promise.resolve();
    return new Promise<void>((resolve) => {
      const timeout = window.setTimeout(() => {
        pc.removeEventListener("icegatheringstatechange", onState);
        resolve();
      }, 3000);
      function onState() {
        if (pc.iceGatheringState !== "complete") return;
        window.clearTimeout(timeout);
        pc.removeEventListener("icegatheringstatechange", onState);
        resolve();
      }
      pc.addEventListener("icegatheringstatechange", onState);
      onState();
    });
  }

  function markConnected() {
    if (connectedRef.current || endingRef.current || abortRef.current) return;
    connectedRef.current = true;
    setConnected(true);
    if (connectTimerRef.current) window.clearTimeout(connectTimerRef.current);
    connectTimerRef.current = null;
    connectMsRef.current = connectStartedRef.current ? Date.now() - connectStartedRef.current : null;
    postConnected();
  }

  function postConnected() {
    const sessionId = sessionIdRef.current;
    if (!connectedRef.current || !sessionId) return;
    void fetch("/api/realtime/live", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sessionId, phase: "connected" }),
    }).catch(() => undefined);
  }

  function sendGreeting() {
    const dc = dcRef.current;
    if (greetingSentRef.current || !dc || dc.readyState !== "open") return;
    greetingSentRef.current = true;
    greetingDoneRef.current = false;
    dc.send(JSON.stringify({ type: "response.create" }));
  }

  function repeatHearingCheck() {
    const dc = dcRef.current;
    if (!startRequestedRef.current || !greetingDoneRef.current || interviewerSpeakingRef.current) return;
    if (!dc || dc.readyState !== "open") return;
    greetingDoneRef.current = false;
    dc.send(JSON.stringify({ type: "response.create" }));
  }

  function startInterviewClock() {
    if (!startRequestedRef.current || clockStartedRef.current || endingRef.current || abortRef.current) return;
    clockStartedRef.current = true;
    startRecorder();
    startedAtRef.current = Date.now();
    setElapsed(0);
    setStatus("live");
    const sessionId = sessionIdRef.current;
    if (sessionId) {
      void fetch("/api/realtime/live", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId }),
      }).catch(() => undefined);
    }
  }

  function failConnection(message: string) {
    if (endingRef.current) return;
    setError(message);
    void endCall("error");
  }

  async function startCall() {
    startRequestedRef.current = true;
    setError(null);
    setStatus("connecting");
    if (audioRef.current) {
      audioRef.current.muted = false;
      void audioRef.current.play().catch(() => undefined);
    }
    if (connectPromiseRef.current) {
      await connectPromiseRef.current;
    }
    if (!sessionIdRef.current || !dcRef.current) {
      connectPromiseRef.current = connectSession();
      await connectPromiseRef.current;
    }
    if (audioRef.current) {
      audioRef.current.muted = false;
      void audioRef.current.play().catch(() => undefined);
    }
    sendGreeting();
    repeatHearingCheck();
    if (interviewerSpokeRef.current || interviewerSpeakingRef.current) startInterviewClock();
  }

  async function warmConnection() {
    if (connectPromiseRef.current || pcRef.current || endingRef.current) return;
    warmingRef.current = true;
    connectPromiseRef.current = connectSession().finally(() => {
      sendGreeting();
      warmingRef.current = false;
    });
    await connectPromiseRef.current;
  }

  async function connectSession() {
    setResult(null);
    setLines([]);
    setDraft(null);
    linesRef.current = [];
    draftRef.current = null;
    usageRef.current = emptyUsage();
    endingRef.current = false;
    abortRef.current = false;
    connectedRef.current = false;
    clockStartedRef.current = false;
    greetingSentRef.current = false;
    greetingDoneRef.current = false;
    interviewerSpeakingRef.current = false;
    interviewerSpokeRef.current = false;
    lastAudioBytesRef.current = 0;
    audioUploadBusyRef.current = false;
    audioUploadRef.current = Promise.resolve();
    bonusUsedRef.current = false;
    extendingRef.current = false;
    liveCapRef.current = capSeconds;
    setLiveCap(capSeconds);
    setBonusNote(null);
    setConnected(false);
    connectStartedRef.current = Date.now();
    connectMsRef.current = null;
    sessionIdRef.current = null;

    try {
      const iceResponse = await fetch("/api/realtime/session");
      const iceData = (await iceResponse.json()) as {
        iceServers?: RTCIceServer[];
        error?: string;
      };
      if (!iceResponse.ok) {
        throw new Error(iceData.error ?? "Could not start the call");
      }

      const mic = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
      if (abortRef.current) {
        mic.getTracks().forEach((track) => track.stop());
        return;
      }
      micRef.current = mic;
      await prepareMix(mic);

      const pc = new RTCPeerConnection({ iceServers: iceData.iceServers ?? [] });
      pcRef.current = pc;

      const audio = new Audio();
      audio.autoplay = true;
      audio.muted = !startRequestedRef.current;
      audio.setAttribute("playsinline", "true");
      audio.setAttribute("webkit-playsinline", "true");
      audioRef.current = audio;
      void audio.play().catch(() => undefined);
      pc.ontrack = (event) => {
        audio.srcObject = event.streams[0];
        const dest = mixDestRef.current;
        const ctx = mixRef.current;
        if (ctx && dest) {
          ctx.createMediaStreamSource(event.streams[0]).connect(dest);
        }
      };
      pc.onconnectionstatechange = () => {
        if (pc.connectionState === "connected") markConnected();
        if (pc.connectionState === "failed") {
          failConnection("The voice connection failed. Check your network, then start again.");
        }
      };
      pc.oniceconnectionstatechange = () => {
        if (pc.iceConnectionState === "connected" || pc.iceConnectionState === "completed") {
          markConnected();
        }
        if (pc.iceConnectionState === "failed") {
          failConnection("The voice connection failed. Check your network, then start again.");
        }
        if (pc.iceConnectionState === "disconnected") {
          if (dropTimerRef.current) window.clearTimeout(dropTimerRef.current);
          dropTimerRef.current = window.setTimeout(() => {
            if (pc.iceConnectionState === "disconnected" || pc.iceConnectionState === "failed") {
              failConnection("The voice connection dropped. Check your network, then start again.");
            }
          }, 4000);
        }
      };

      mic.getTracks().forEach((track) => pc.addTrack(track, mic));

      const dc = pc.createDataChannel("oai-events");
      dcRef.current = dc;
      dc.onopen = () => {
        markConnected();
        sendGreeting();
      };
      dc.onmessage = (event) => {
        const payload = JSON.parse(event.data) as Record<string, unknown>;
        handleEvent(payload);
      };

      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      await waitForIceGathering(pc);
      const sdp = pc.localDescription?.sdp;
      if (!sdp) throw new Error("Missing local SDP offer");

      const response = await fetch("/api/realtime/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sdp, consent: true }),
      });
      const data = (await response.json()) as {
        sessionId?: string;
        sdp?: string;
        capSeconds?: number;
        error?: string;
      };
      if (!response.ok || !data.sdp || !data.sessionId) {
        throw new Error(
          response.status === 409
            ? "This call was interrupted. Reload the page to continue."
            : (data.error ?? "Could not start the call"),
        );
      }

      sessionIdRef.current = data.sessionId;
      postConnected();
      if (typeof data.capSeconds === "number" && data.capSeconds > 0) {
        liveCapRef.current = data.capSeconds;
        setLiveCap(data.capSeconds);
      }
      await pc.setRemoteDescription({ type: "answer", sdp: data.sdp });
      connectTimerRef.current = window.setTimeout(() => {
        if (!connectedRef.current) {
          failConnection("The voice connection failed. Check your network, then start again.");
        }
      }, 15000);
      sendGreeting();
    } catch (err) {
      const message =
        err instanceof DOMException && (err.name === "NotAllowedError" || err.name === "PermissionDeniedError")
          ? "Microphone access was blocked. Allow the mic, then start again."
          : err instanceof DOMException && (err.name === "NotFoundError" || err.name === "NotReadableError")
            ? "No working microphone was found. Plug one in or check the browser permission, then start again."
            : err instanceof Error
              ? err.message
              : "Could not start the call";
      if (sessionIdRef.current) {
        setError(message);
        await endCall("error");
        return;
      }
      await stopRecorder();
      stopMedia();
      setError(message);
      setStatus("error");
    }
  }

  function handleEvent(payload: Record<string, unknown>) {
    const type = String(payload.type ?? "");

    if (type === "conversation.item.input_audio_transcription.delta") {
      if (!clockStartedRef.current) return;
      const current = draftRef.current?.role === "candidate" ? draftRef.current.text : "";
      setLiveDraft("candidate", `${current}${String(payload.delta ?? "")}`);
    }

    if (type === "conversation.item.input_audio_transcription.completed") {
      if (!clockStartedRef.current) return;
      pushLine("candidate", String(payload.transcript ?? ""));
      const usage = payload.usage as { seconds?: number } | undefined;
      if (usage?.seconds) {
        usageRef.current = {
          ...usageRef.current,
          transcriptionSeconds: usageRef.current.transcriptionSeconds + usage.seconds,
        };
      }
    }

    if (
      type === "output_audio_buffer.started" ||
      type === "response.output_audio.delta" ||
      type === "response.audio.delta"
    ) {
      interviewerSpeakingRef.current = true;
      interviewerSpokeRef.current = true;
      startInterviewClock();
    }

    if (type === "output_audio_buffer.stopped" || type === "output_audio_buffer.cleared") {
      interviewerSpeakingRef.current = false;
    }

    if (
      type === "response.output_audio_transcript.delta" ||
      type === "response.audio_transcript.delta"
    ) {
      const current = draftRef.current?.role === "interviewer" ? draftRef.current.text : "";
      setLiveDraft("interviewer", `${current}${String(payload.delta ?? "")}`);
      interviewerSpokeRef.current = true;
      startInterviewClock();
    }

    if (type === "response.output_audio_transcript.done" || type === "response.audio_transcript.done") {
      pushLine("interviewer", String(payload.transcript ?? ""));
      interviewerSpokeRef.current = true;
      startInterviewClock();
    }

    if (type === "session.created" || type === "session.updated") {
      sendGreeting();
    }

    if (type === "response.done") {
      greetingDoneRef.current = true;
      interviewerSpeakingRef.current = false;
      const response = payload.response as { usage?: unknown } | undefined;
      usageRef.current = addUsage(usageRef.current, response?.usage);
    }
  }

  async function endCall(reason: "user" | "cap" | "error" | "complete") {
    if (endingRef.current) return;
    endingRef.current = true;
    abortRef.current = true;
    if (persistTimerRef.current) window.clearTimeout(persistTimerRef.current);
    persistTimerRef.current = null;
    if (reason !== "error") setStatus("saving");

    const sessionId = sessionIdRef.current;
    if (!sessionId) {
      stopMedia();
      setStatus(reason === "error" ? "error" : "ended");
      return;
    }

    await audioUploadRef.current.catch(() => undefined);
    const blob = await stopRecorder();
    stopMedia();
    if (blob) {
      await postAudio(sessionId, blob);
    }

    const response = await fetch("/api/realtime/complete", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        sessionId,
        transcript: linesRef.current,
        usage: usageRef.current,
        endedReason: reason,
        measure: {
          connectMs: connectMsRef.current,
          device: deviceKind(),
          userAgent: navigator.userAgent,
          viewport: `${window.innerWidth}x${window.innerHeight}`,
        },
      }),
    });
    const data = (await response.json()) as { durationSec?: number; costUsd?: number };
    setResult({
      durationSec: data.durationSec ?? elapsed,
      costUsd: data.costUsd ?? liveCost,
    });
    if (reason === "error") {
      sessionIdRef.current = null;
      connectedRef.current = false;
      clockStartedRef.current = false;
      setConnected(false);
      setStatus("error");
      return;
    }
    if (!allowRetry) {
      setStatus("saving");
      router.refresh();
      return;
    }
    setStatus("ended");
  }

  const statusLabel =
    status === "live"
      ? "Call in progress"
      : status === "connecting"
        ? connected
          ? "Waiting for the interviewer"
          : "Connecting the call"
        : status === "saving"
          ? "Saving the call"
          : status === "ended"
            ? "Call finished"
            : status === "error"
              ? "Could not start"
              : "Ready to start";

  const helpText =
    status === "live"
      ? bonusNote ?? "Speak normally. Answer each question directly and keep it short. The call ends when the questions are done, or when time runs out."
      : status === "connecting"
        ? connected
          ? "Connected. The interviewer is starting now. Please wait."
          : "Connecting the call. This usually takes a few seconds. Please wait, and allow the microphone if the browser asks."
        : status === "saving"
          ? "Saving the call. Please keep this page open. This can take a few seconds."
          : status === "ended"
            ? allowRetry
              ? result
                ? `This call lasted ${result.durationSec} seconds.`
                : "The call has ended."
              : "Saving your interview. The next screen will confirm it is complete."
            : status === "error"
              ? "Fix the problem below, then start again."
              : consentLocked
                ? `This call lasts ${capLabel}. Test the microphone, then start. Answer each question directly and keep it short.`
                : `This call lasts ${capLabel}. Check the box and test the microphone, then start.`;

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,420px)_minmax(0,1fr)]">
      {status === "saving" ? (
        <div className="flex items-center gap-3 rounded-xl border border-border bg-surface px-4 py-3 text-[18px] leading-7 text-text lg:col-span-2">
          <Spinner className="size-5 text-accent" />
          Saving the call. Please keep this page open.
        </div>
      ) : null}
      <section className="rounded-xl border border-border bg-surface p-6 md:p-8">
        <h1 className="text-[36px] font-semibold leading-[44px] md:text-[40px] md:leading-[48px]">{title}</h1>
        <p className="mt-2 text-[18px] leading-7 text-text">{subtitle}</p>

        <p className="mt-8 text-[18px] font-medium leading-7 text-accent">{statusLabel}</p>
        {status === "ended" && !allowRetry ? null : (
          <>
            <p className="mt-6 text-[64px] font-semibold leading-none tabular-nums text-text md:text-[72px]">
              {formatTime(status === "ended" ? 0 : remaining)}
            </p>
            <p className="mt-3 text-[18px] leading-7 text-text">
              Time left
              {status === "live" ? ` · ${formatTime(elapsed)} elapsed` : ""}
            </p>
          </>
        )}
        <p className="mt-4 text-[18px] leading-7 text-text">{helpText}</p>

        {(status === "idle" || status === "error" || status === "ended") && !consentLocked ? (
          <label className="mt-8 flex cursor-pointer items-start gap-3 text-[18px] leading-7 text-text">
            <input
              type="checkbox"
              checked={consent}
              onChange={(event) => setConsent(event.target.checked)}
              className="mt-1.5 h-5 w-5 cursor-pointer"
            />
            I agree to mic use, a saved recording, and a transcript. An AI interviewer asks the questions.
          </label>
        ) : null}

        {error ? <p className="mt-4 text-[18px] leading-7 text-danger">{error}</p> : null}
        {micNote && (status === "idle" || status === "error") ? (
          <p className="mt-4 text-[18px] leading-7 text-secondary">{micNote}</p>
        ) : null}
        {status === "saving" ? (
          <div className="mt-6 flex items-center gap-3 rounded-xl border border-border bg-bg px-4 py-3 text-[18px] leading-7 text-text">
            <Spinner className="size-5 text-accent" />
            Saving the call. Please keep this page open.
          </div>
        ) : null}

        <div className="mt-6 flex flex-col gap-3">
          {status === "idle" || status === "error" || (status === "ended" && allowRetry) ? (
            <Button type="button" variant="secondary" onClick={() => setMicOpen(true)} className="w-full">
              Test microphone
            </Button>
          ) : null}
          {status === "live" || status === "connecting" ? (
            <Button type="button" variant="secondary" onClick={() => void endCall("user")} className="w-full">
              End call
            </Button>
          ) : status === "saving" || (status === "ended" && !allowRetry) ? null : (
            <Button
              type="button"
              disabled={!consent || !micReady}
              onClick={() => void startCall()}
              className="w-full"
            >
              {status === "ended" ? "Start another call" : "Start call"}
            </Button>
          )}
        </div>
      </section>

      <section className="flex h-[520px] max-h-[520px] flex-col overflow-hidden rounded-xl border border-border bg-surface p-6 md:p-8">
        <h2 className="shrink-0 text-[24px] font-semibold leading-8">Conversation</h2>
        <div ref={transcriptRef} className="mt-4 min-h-0 flex-1 overflow-y-auto">
          {lines.length === 0 && !draft ? (
            <p className="text-[18px] leading-7 text-text">
              {status === "connecting"
                ? connected
                  ? "Connected. Waiting for the interviewer to start speaking."
                  : "Connecting the call. Please wait."
                : status === "live"
                  ? "The interviewer will start speaking in a moment."
                  : status === "saving"
                    ? "Saving the call. Please wait."
                    : "What you and the interviewer say will show here."}
            </p>
          ) : (
            <ol className="flex min-h-full flex-col justify-end gap-3">
              {lines.map((line, index) => {
                const mine = line.role === "candidate";
                return (
                  <li key={`${line.role}-${index}`} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
                    <div
                      className={`max-w-[78%] px-4 py-3 ${
                        mine
                          ? "rounded-2xl rounded-br-md bg-accent text-accent-ink"
                          : "rounded-2xl rounded-bl-md border border-border bg-bg text-text"
                      }`}
                    >
                      <p className={`text-[14px] font-medium leading-5 ${mine ? "text-accent-ink" : "text-text"}`}>
                        {mine ? "You" : "Interviewer"}
                      </p>
                      <p className="mt-1 text-[18px] leading-7">{line.text}</p>
                    </div>
                  </li>
                );
              })}
              {draft ? (
                <li className={`flex ${draft.role === "candidate" ? "justify-end" : "justify-start"}`}>
                  <div
                    className={`max-w-[78%] px-4 py-3 opacity-80 ${
                      draft.role === "candidate"
                        ? "rounded-2xl rounded-br-md bg-accent text-accent-ink"
                        : "rounded-2xl rounded-bl-md border border-border bg-bg text-text"
                    }`}
                  >
                    <p
                      className={`text-[14px] font-medium leading-5 ${
                        draft.role === "candidate" ? "text-accent-ink" : "text-text"
                      }`}
                    >
                      {draft.role === "candidate" ? "You" : "Interviewer"}
                    </p>
                    <p className="mt-1 text-[18px] leading-7">{draft.text}</p>
                  </div>
                </li>
              ) : null}
            </ol>
          )}
        </div>
      </section>
      <MicTest
        open={micOpen}
        onClose={() => setMicOpen(false)}
        onReady={() => {
          setMicReady(true);
          setMicNote("Microphone is working. Preparing the interviewer. You can start the call.");
          setMicOpen(false);
          void warmConnection();
        }}
      />
    </div>
  );
}
