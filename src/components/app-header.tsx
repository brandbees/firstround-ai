import Link from "next/link";
import { signOutAction } from "@/app/login/actions";

export function AppHeader({ email }: { email?: string | null }) {
  return (
    <header className="border-b border-hairline bg-card">
      <div className="mx-auto flex min-h-14 max-w-5xl flex-wrap items-center justify-between gap-3 px-6 py-3">
        <div className="flex items-center gap-6">
          <Link href="/" className="text-[15px] font-medium tracking-tight">
            FirstRound
          </Link>
          <nav className="flex items-center gap-4 text-[13px] text-ink-secondary">
            <Link href="/" className="hover:text-ink">
              Desk
            </Link>
            <Link href="/voice" className="hover:text-ink">
              Voice test
            </Link>
          </nav>
        </div>
        <div className="flex items-center gap-4">
          {email ? <span className="max-w-[180px] truncate text-[12px] text-ink-muted">{email}</span> : null}
          <form action={signOutAction}>
            <button type="submit" className="text-[13px] text-ink-secondary hover:text-ink">
              Sign out
            </button>
          </form>
        </div>
      </div>
    </header>
  );
}
