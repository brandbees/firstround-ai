"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

type Tone = "ok" | "error";

type ToastItem = {
  id: number;
  message: string;
  tone: Tone;
};

type ConfirmState = {
  message: string;
  resolve: (value: boolean) => void;
};

type ToastContextValue = {
  toast: (message: string, tone?: Tone) => void;
  confirm: (message: string) => Promise<boolean>;
};

const ToastContext = createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const [confirmState, setConfirmState] = useState<ConfirmState | null>(null);
  const confirmRef = useRef<ConfirmState | null>(null);

  const toast = useCallback((message: string, tone: Tone = "ok") => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setItems((prev) => [...prev.slice(-2), { id, message, tone }]);
    window.setTimeout(() => {
      setItems((prev) => prev.filter((item) => item.id !== id));
    }, 4500);
  }, []);

  const confirm = useCallback((message: string) => {
    return new Promise<boolean>((resolve) => {
      if (confirmRef.current) {
        confirmRef.current.resolve(false);
      }
      const next = { message, resolve };
      confirmRef.current = next;
      setConfirmState(next);
    });
  }, []);

  const closeConfirm = useCallback((value: boolean) => {
    confirmRef.current?.resolve(value);
    confirmRef.current = null;
    setConfirmState(null);
  }, []);

  const value = useMemo(() => ({ toast, confirm }), [toast, confirm]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="pointer-events-none fixed right-4 bottom-4 z-[80] flex w-[min(100%-2rem,360px)] flex-col gap-2">
        {confirmState ? (
          <div
            role="alertdialog"
            aria-live="assertive"
            className="toast-in pointer-events-auto rounded-lg border border-border bg-surface px-4 py-3 shadow-[0_1px_2px_rgba(26,25,22,0.08)]"
          >
            <p className="text-[16px] font-medium leading-6 text-text">{confirmState.message}</p>
            <div className="mt-3 flex justify-end gap-2">
              <button
                type="button"
                className="inline-flex h-9 cursor-pointer items-center rounded-lg border border-border bg-surface px-3 text-[16px] font-medium leading-6 text-text hover:bg-bg"
                onClick={() => closeConfirm(false)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="inline-flex h-9 cursor-pointer items-center rounded-lg bg-danger px-3 text-[16px] font-medium leading-6 text-white hover:opacity-90"
                onClick={() => closeConfirm(true)}
              >
                Delete
              </button>
            </div>
          </div>
        ) : null}
        {items.map((item) => (
          <p
            key={item.id}
            role="status"
            className={`toast-in pointer-events-auto rounded-lg border bg-surface px-4 py-3 text-[16px] font-medium leading-6 shadow-[0_1px_2px_rgba(26,25,22,0.08)] ${
              item.tone === "error" ? "border-danger text-danger" : "border-border text-text"
            }`}
          >
            {item.message}
          </p>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error("useToast must be used within ToastProvider");
  }
  return ctx;
}
