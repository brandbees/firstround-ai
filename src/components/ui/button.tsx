import type { ButtonHTMLAttributes, ReactNode } from "react";
import Link from "next/link";

const styles = {
  primary: "bg-accent text-accent-ink hover:bg-accent-hover",
  secondary: "border border-border bg-surface text-text hover:bg-bg",
} as const;

type ButtonProps = {
  variant?: keyof typeof styles;
  href?: string;
  children: ReactNode;
  className?: string;
} & ButtonHTMLAttributes<HTMLButtonElement>;

export function Button({
  variant = "primary",
  href,
  children,
  className = "",
  type = "button",
  ...props
}: ButtonProps) {
  const classes = `inline-flex h-12 cursor-pointer items-center justify-center rounded-lg px-5 text-[18px] font-medium leading-7 disabled:cursor-not-allowed disabled:opacity-50 ${styles[variant]} ${className}`;

  if (href) {
    return (
      <Link href={href} className={classes}>
        {children}
      </Link>
    );
  }

  return (
    <button type={type} className={classes} {...props}>
      {children}
    </button>
  );
}
