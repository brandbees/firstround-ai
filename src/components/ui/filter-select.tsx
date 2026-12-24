"use client";

import { useEffect, useId, useRef, useState } from "react";

export function FilterSelect({
  label,
  value,
  options,
  onChange,
  className = "",
}: {
  label: string;
  value: string;
  options: { value: string; label: string }[];
  onChange: (value: string) => void;
  className?: string;
}) {
  const id = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const current = options.find((option) => option.value === value)?.label ?? label;

  useEffect(() => {
    if (!open) return;
    function onPointer(event: MouseEvent) {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={rootRef} className={`relative ${className}`}>
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={id}
        aria-label={label}
        onClick={() => setOpen((currentOpen) => !currentOpen)}
        className={`flex h-10 w-full cursor-pointer items-center justify-between gap-3 rounded-lg border bg-surface px-3 text-left text-[16px] leading-6 text-text ${
          open ? "border-accent" : "border-border hover:border-text/30"
        }`}
      >
        <span className="truncate">{current}</span>
        <span aria-hidden className="text-[12px] leading-none text-secondary">
          ▾
        </span>
      </button>
      {open ? (
        <ul
          id={id}
          role="listbox"
          aria-label={label}
          className="absolute right-0 z-20 mt-1 min-w-full overflow-hidden rounded-lg border border-border bg-surface py-1 shadow-[0_8px_20px_rgba(26,25,22,0.08)]"
        >
          {options.map((option) => {
            const selected = option.value === value;
            return (
              <li key={option.value} role="option" aria-selected={selected}>
                <button
                  type="button"
                  className={`flex h-10 w-full cursor-pointer items-center px-3 text-left text-[16px] leading-6 ${
                    selected ? "bg-accent text-accent-ink" : "text-text hover:bg-bg"
                  }`}
                  onClick={() => {
                    onChange(option.value);
                    setOpen(false);
                  }}
                >
                  {option.label}
                </button>
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}
