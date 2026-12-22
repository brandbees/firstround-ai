export function Wordmark({ className = "" }: { className?: string }) {
  return (
    <span className={`font-logo text-[22px] font-semibold leading-7 tracking-[-0.02em] ${className}`}>
      FirstRound AI
    </span>
  );
}
