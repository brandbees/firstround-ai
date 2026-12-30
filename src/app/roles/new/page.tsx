import { auth } from "@/auth";
import { AppShell } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { BuilderForm } from "./builder-form";

export default async function NewRolePage() {
  const session = await auth();
  return (
    <AppShell email={session?.user?.email}>
      <main>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-[40px] font-semibold leading-[48px] md:text-[44px] md:leading-[52px]">
              New role
            </h1>
            <p className="mt-3 max-w-[640px] text-[18px] leading-7 text-text">
              Write the role, then add location, work mode, and years. You will review the JD, save
              it, then build questions and scoring.
            </p>
          </div>
          <Button href="/" variant="secondary">
            Back to desk
          </Button>
        </div>
        <div className="mt-8">
          <BuilderForm />
        </div>
      </main>
    </AppShell>
  );
}
