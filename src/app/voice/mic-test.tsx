"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";

type Phase = "idle" | "recording" | "ready" | "playing";

export function MicTest({
  open,
  onClose,
  onReady,
}: {
  open: boolean;
  onClose: () => void;
  onReady: () => void;
}) {
  const [phase, setPhase] = useState<Phase>("idle");
  const [level, setLevel] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [heard, setHeard] = useState(false);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const urlRef = useRef<string | null>(null);
  const meterRef = useRef<number | null>(null);
  const stopRef = useRef<number | null>(null);

  function cleanupMedia() {
    if (meterRef.current) window.clearInterval(meterRef.current);
    if (stopRef.current) window.clearTimeout(stopRef.current);
    meterRef.current = null;
    stopRef.current = null;
    if (recorderRef.current && recorderRef.current.state !== "inactive") {
      recorderRef.current.onstop = null;
      recorderRef.current.stop();
    }
    recorderRef.current = null;
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    audioRef.current?.pause();
    if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    urlRef.current = null;
    setLevel(0);
  }

  useEffect(() => {
    if (!open) {
      cleanupMedia();
      setPhase("idle");
      setError(null);
      setHeard(false);
    }
    return () => cleanupMedia();
  }, [open]);

  async function startTest() {
    setError(null);
    setHeard(false);
    cleanupMedia();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
      streamRef.current = stream;
      const ctx = new AudioContext();
      if (ctx.state === "suspended") await ctx.resume();
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 512;
      ctx.createMediaStreamSource(stream).connect(analyser);
      const data = new Uint8Array(analyser.frequencyBinCount);
      meterRef.current = window.setInterval(() => {
        analyser.getByteFrequencyData(data);
        const peak = data.reduce((max, value) => Math.max(max, value), 0);
        setLevel(Math.min(100, Math.round((peak / 180) * 100)));
      }, 80);

      const mime = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4"].find((type) =>
        MediaRecorder.isTypeSupported(type),
      );
      const recorder = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
      chunksRef.current = [];
      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) chunksRef.current.push(event.data);
      };
      recorder.onstop = () => {
        if (meterRef.current) window.clearInterval(meterRef.current);
        meterRef.current = null;
        stream.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
        void ctx.close().catch(() => undefined);
        const type = recorder.mimeType || "audio/webm";
        const blob = new Blob(chunksRef.current, { type });
        if (!blob.size) {
          setPhase("idle");
          setError("No sound was captured. Check the microphone and try again.");
          return;
        }
        if (urlRef.current) URL.revokeObjectURL(urlRef.current);
        urlRef.current = URL.createObjectURL(blob);
        setPhase("ready");
      };
      recorderRef.current = recorder;
      recorder.start();
      setPhase("recording");
      stopRef.current = window.setTimeout(() => {
        if (recorder.state === "recording") recorder.stop();
      }, 3000);
    } catch (err) {
      cleanupMedia();
      setPhase("idle");
      setError(
        err instanceof DOMException && (err.name === "NotAllowedError" || err.name === "PermissionDeniedError")
          ? "Microphone access was blocked. Allow the mic, then try again."
          : "No working microphone was found. Plug one in or check the browser permission.",
      );
    }
  }

  async function playBack() {
    if (!urlRef.current) return;
    setError(null);
    audioRef.current?.pause();
    const audio = new Audio(urlRef.current);
    audioRef.current = audio;
    setPhase("playing");
    try {
      await audio.play();
      await new Promise<void>((resolve) => {
        audio.onended = () => resolve();
      });
      setHeard(true);
      setPhase("ready");
    } catch {
      setPhase("ready");
      setError("Could not play the test clip. Check the speaker volume and try again.");
    }
  }

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-text/40 p-4 sm:items-center">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="mic-test-title"
        className="w-full max-w-md rounded-xl border border-border bg-surface p-6"
      >
        <h2 id="mic-test-title" className="text-[24px] font-semibold leading-8">
          Test your microphone
        </h2>
        <p className="mt-2 text-[16px] leading-6 text-secondary">
          Say a short sentence for about 3 seconds. Then play it back and confirm you can hear your
          own voice.
        </p>

        <div className="mt-5 h-2 overflow-hidden rounded-full bg-bg">
          <div className="h-full bg-accent transition-[width]" style={{ width: `${level}%` }} />
        </div>
        <p className="mt-2 text-[15px] leading-6 text-secondary">
          {phase === "recording"
            ? "Listening. Speak now."
            : phase === "playing"
              ? "Playing your voice back."
              : phase === "ready"
                ? heard
                  ? "Playback finished. If that was your voice, the microphone is ready."
                  : "Play the clip and listen for your voice."
                : "Start the test when you are ready."}
        </p>

        {error ? <p className="mt-3 text-[16px] leading-6 text-danger">{error}</p> : null}

        <div className="mt-5 flex flex-col gap-3">
          {phase === "idle" || phase === "recording" ? (
            <Button type="button" className="w-full" disabled={phase === "recording"} onClick={() => void startTest()}>
              {phase === "recording" ? "Recording" : "Record 3 seconds"}
            </Button>
          ) : (
            <>
              <Button type="button" variant="secondary" className="w-full" onClick={() => void playBack()}>
                {phase === "playing" ? "Playing" : "Play my voice"}
              </Button>
              <Button type="button" className="w-full" disabled={!heard} onClick={onReady}>
                I heard my voice
              </Button>
              <Button type="button" variant="secondary" className="w-full" onClick={() => void startTest()}>
                Try again
              </Button>
            </>
          )}
          <button
            type="button"
            className="text-left text-[16px] font-medium leading-6 text-secondary hover:text-text"
            onClick={onClose}
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
