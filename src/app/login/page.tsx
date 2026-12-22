import { Wordmark } from "@/components/wordmark";
import { LoginForm } from "./login-form";

export default function LoginPage() {
  return (
    <main className="grid min-h-screen bg-bg lg:grid-cols-2">
      <section className="flex flex-col justify-between border-b border-border px-6 py-8 md:px-12 lg:border-b-0 lg:border-r lg:px-16 lg:py-16">
        <Wordmark />
        <div className="mt-8 max-w-[28rem] lg:mt-0">
          <h1 className="text-[36px] font-semibold leading-[44px] md:text-[48px] md:leading-[56px]">
            Head of Sales
          </h1>
          <p className="mt-3 text-[20px] leading-8">Outbound Sales Closer</p>
        </div>
        <p className="mt-6 text-[18px] leading-7 lg:mt-0">Hiring desk</p>
      </section>

      <section className="flex items-start px-4 py-8 md:items-center md:px-12 lg:px-16">
        <div className="w-full max-w-[440px] rounded-xl border border-border bg-surface p-6 md:p-8">
          <h2 className="text-[32px] font-semibold leading-10">Sign in</h2>
          <LoginForm />
        </div>
      </section>
    </main>
  );
}
