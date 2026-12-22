import { auth } from "@/auth";
import { AppShell } from "@/components/app-shell";
import { interviewCapSeconds } from "@/lib/cap";
import { VoiceRoom } from "./voice-room";

export default async function VoicePage() {
  const session = await auth();
  return (
    <AppShell email={session?.user?.email}>
      <VoiceRoom capSeconds={interviewCapSeconds()} />
    </AppShell>
  );
}
