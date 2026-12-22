import type { ReactNode, TdHTMLAttributes, ThHTMLAttributes } from "react";

export function Table({ children }: { children: ReactNode }) {
  return (
    <div className="w-full overflow-x-auto">
      <table className="w-full table-fixed border-collapse text-left text-[18px] leading-7 text-text">{children}</table>
    </div>
  );
}

export function THead({ children }: { children: ReactNode }) {
  return <thead className="text-[16px] font-medium leading-6 text-text">{children}</thead>;
}

export function Th({
  children,
  align = "left",
  className = "",
  ...props
}: ThHTMLAttributes<HTMLTableCellElement> & { align?: "left" | "right" }) {
  return (
    <th
      className={`h-12 border-b border-border px-4 font-medium break-words ${align === "right" ? "text-right" : "text-left"} ${className}`}
      {...props}
    >
      {children}
    </th>
  );
}

export function Td({
  children,
  align = "left",
  className = "",
  ...props
}: TdHTMLAttributes<HTMLTableCellElement> & { align?: "left" | "right" }) {
  return (
    <td
      className={`px-4 py-4 break-words ${align === "right" ? "text-right tabular-nums" : "text-left"} ${className}`}
      {...props}
    >
      {children}
    </td>
  );
}
