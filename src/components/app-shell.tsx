"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOutAction } from "@/app/login/actions";
import { ToastProvider } from "@/components/ui/toast";
import { Wordmark } from "@/components/wordmark";

const nav = [
  { href: "/", label: "Desk" },
  { href: "/roles/new", label: "New role" },
];

export function AppShell({
  email,
  children,
}: {
  email?: string | null;
  tone?: "desk" | "room";
  children: ReactNode;
}) {
  const pathname = usePathname();

  return (
    <ToastProvider>
    <div className="flex min-h-screen flex-col bg-bg text-text">
      <header className="border-b border-border bg-surface">
        <div className="mx-auto grid min-h-16 w-full max-w-[1280px] grid-cols-[1fr_auto] items-center gap-x-3 px-4 py-2 md:flex md:h-16 md:px-8 md:py-0">
            <Link
              href="/"
              className="shrink-0 cursor-pointer whitespace-nowrap hover:text-accent"
            >
              <Wordmark className="text-[20px] md:text-[22px]" />
            </Link>
          <div className="flex shrink-0 items-center gap-4 md:order-3">
            {email ? (
              <p className="hidden truncate text-[16px] font-medium leading-6 text-text lg:block">
                {email.split("@")[0]}
              </p>
            ) : null}
            <form action={signOutAction}>
              <button
                type="submit"
                className="inline-flex h-10 cursor-pointer items-center whitespace-nowrap rounded-lg border border-border bg-surface px-4 text-[16px] font-medium leading-6 text-text shadow-[0_1px_2px_rgba(26,25,22,0.08)] hover:bg-bg"
              >
                Sign out
              </button>
            </form>
          </div>
            <nav className="col-span-2 flex items-center gap-1 md:mr-auto md:ml-6">
              {nav.map((item) => {
                const active =
                  item.href === "/"
                    ? pathname === "/"
                    : pathname === item.href || pathname.startsWith(`${item.href}/`) ||
                      (item.href === "/roles/new" && pathname.startsWith("/roles/"));
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`flex h-10 cursor-pointer items-center whitespace-nowrap rounded-lg px-2 text-[18px] font-medium leading-7 md:px-3 ${
                      active ? "bg-bg text-accent" : "text-text hover:bg-bg"
                    }`}
                  >
                    {item.label}
                  </Link>
                );
              })}
            </nav>
        </div>
      </header>
      <div className="mx-auto w-full max-w-[1280px] flex-1 px-4 py-8 md:px-8">{children}</div>
    </div>
    </ToastProvider>
  );
}
