import { cn } from "@/lib/utils";

export function RadarMark({ className, live = false }: { className?: string; live?: boolean }) {
  return (
    <span
      className={cn("relative inline-flex size-7 shrink-0 items-center justify-center", className)}
    >
      {live ? (
        <span
          className="absolute inset-1 rounded-full border border-brand/60 animate-radar"
          aria-hidden
        />
      ) : null}
      <svg viewBox="0 0 32 32" fill="none" className="relative size-full" aria-hidden>
        <rect width="32" height="32" rx="8" className="fill-surface-3" />
        <circle cx="16" cy="16" r="10" className="stroke-brand/35" strokeWidth="1.5" />
        <circle cx="16" cy="16" r="5.5" className="stroke-brand/65" strokeWidth="1.5" />
        <path
          d="M16 16 23.5 8.5"
          className="stroke-brand-text"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
        <circle cx="16" cy="16" r="1.8" className="fill-brand-text" />
      </svg>
    </span>
  );
}

export function Wordmark({ className }: { className?: string }) {
  return (
    <span className={cn("text-[15px] font-semibold tracking-tight text-foreground", className)}>
      Hack<span className="text-brand-text">Radar</span>
    </span>
  );
}
