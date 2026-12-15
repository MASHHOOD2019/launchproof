import type { ReactNode } from "react";
type Props = { children: ReactNode; className?: string };
export function GlassPanel({ children, className = "" }: Props) {
  return <section className={`glass ${className}`}>{children}</section>;
}
