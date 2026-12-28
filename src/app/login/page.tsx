import { Wordmark } from "@/components/wordmark";
import { ToastProvider } from "@/components/ui/toast";
import { LoginForm } from "./login-form";

export default function LoginPage() {
  return (
    <ToastProvider>
      <main className="flex min-h-screen items-center justify-center bg-bg px-4 py-10">
        <div className="w-full max-w-[420px]">
          <div className="mb-8 text-center">
            <Wordmark className="text-[28px] leading-8 md:text-[32px] md:leading-9" />
          </div>
          <div className="rounded-xl border border-border bg-surface p-6 md:p-8">
            <h1 className="text-[32px] font-semibold leading-10">Sign in</h1>
            <LoginForm />
          </div>
          <p className="mt-5 text-center text-[16px] leading-6 text-secondary">Hiring desk</p>
          <p className="mt-2 text-center text-[16px] leading-6 text-secondary">
            <a href="/benchmark" className="underline decoration-border underline-offset-4 hover:text-text">
              Role pay estimate
            </a>
          </p>
        </div>
      </main>
    </ToastProvider>
  );
}
