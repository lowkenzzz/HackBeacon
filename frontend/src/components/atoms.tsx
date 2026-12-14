import { RefreshCw, ServerOff, TriangleAlert, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { API_BASE, errorMessage, isNetworkError } from "@/lib/api";
import { cn } from "@/lib/utils";

export type Tone = "neutral" | "brand" | "success" | "warning" | "danger" | "info";

const TONES: Record<Tone, string> = {
  neutral: "border-border-strong bg-surface-2 text-muted-foreground",
  brand: "border-brand/25 bg-brand-soft text-brand-text",
  success: "border-success/25 bg-success-soft text-success",
  warning: "border-warning/25 bg-warning-soft text-warning",
  danger: "border-danger/25 bg-danger-soft text-danger",
  info: "border-info/25 bg-info-soft text-info",
};

export function Pill({
  tone = "neutral",
  icon: Icon,
  children,
  className,
  title,
}: {
  tone?: Tone;
  icon?: LucideIcon;
  children: ReactNode;
  className?: string;
  title?: string;
}) {
  return (
    <span
      title={title}
      className={cn(
        "inline-flex h-6 max-w-full items-center gap-1.5 rounded-md border px-2 text-xs font-medium whitespace-nowrap",
        TONES[tone],
        className,
      )}
    >
      {Icon ? <Icon className="size-3 shrink-0" aria-hidden /> : null}
      <span className="truncate">{children}</span>
    </span>
  );
}

export function PageHeader({
  eyebrow,
  title,
  accent,
  description,
  actions,
}: {
  eyebrow: string;
  title: string;
  /** A word or two set in the serif italic, after the title. */
  accent?: string;
  description?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <header className="flex flex-col gap-5 pb-8 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        <p className="eyebrow">{eyebrow}</p>
        <h1 className="mt-2 text-[28px] leading-[1.15] font-semibold tracking-[-0.025em] text-balance sm:text-[34px]">
          {title}
          {accent ? (
            <span className="accent-serif text-brand-text text-[1.12em]"> {accent}</span>
          ) : null}
        </h1>
        {description ? (
          <p className="mt-3 max-w-2xl text-[15px] leading-relaxed text-muted-foreground">
            {description}
          </p>
        ) : null}
      </div>
      {actions ? <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div> : null}
    </header>
  );
}

export function EmptyState({
  icon: Icon,
  title,
  children,
  action,
  className,
}: {
  icon: LucideIcon;
  title: string;
  children?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-col items-center rounded-xl border border-dashed border-border-strong px-6 py-14 text-center",
        className,
      )}
    >
      <span className="flex size-10 items-center justify-center rounded-lg border border-border bg-surface-2 text-muted-foreground">
        <Icon className="size-[18px]" aria-hidden />
      </span>
      <h2 className="mt-4 text-[15px] font-medium">{title}</h2>
      {children ? (
        <div className="mt-1.5 max-w-md text-sm leading-relaxed text-muted-foreground">
          {children}
        </div>
      ) : null}
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  );
}

/** Shown wherever a request fails. A backend that cannot be reached gets its own explanation. */
export function ErrorState({
  error,
  onRetry,
  className,
}: {
  error: unknown;
  onRetry?: () => void;
  className?: string;
}) {
  const offline = isNetworkError(error);
  const Icon = offline ? ServerOff : TriangleAlert;
  return (
    <div
      role="alert"
      className={cn("panel flex flex-col gap-4 p-5 sm:flex-row sm:items-start", className)}
    >
      <span
        className={cn(
          "flex size-9 shrink-0 items-center justify-center rounded-lg border",
          offline
            ? "border-warning/25 bg-warning-soft text-warning"
            : "border-danger/25 bg-danger-soft text-danger",
        )}
      >
        <Icon className="size-4" aria-hidden />
      </span>
      <div className="min-w-0 flex-1">
        <h2 className="text-[15px] font-medium">
          {offline ? "The HackRadar backend is not reachable" : "The backend returned an error"}
        </h2>
        {offline ? (
          <div className="mt-1.5 space-y-2 text-sm leading-relaxed text-muted-foreground">
            <p>
              HackRadar tried <span className="data text-foreground">{API_BASE}</span> and got no
              answer. Nothing is shown in its place: every event here comes from that backend.
            </p>
            <p>
              Start it on this computer with{" "}
              <code className="data rounded bg-surface-2 px-1.5 py-0.5 text-xs text-foreground">
                uvicorn app.main:app --host 127.0.0.1 --port 8000
              </code>{" "}
              and make sure this page's address is listed in its{" "}
              <span className="data">CORS_ORIGINS</span>.
            </p>
          </div>
        ) : (
          <p className="mt-1.5 text-sm leading-relaxed break-words text-muted-foreground">
            {errorMessage(error)}
          </p>
        )}
      </div>
      {onRetry ? (
        <Button variant="outline" size="sm" onClick={onRetry} className="shrink-0">
          <RefreshCw /> Try again
        </Button>
      ) : null}
    </div>
  );
}

export function SkeletonCard({ className }: { className?: string }) {
  return (
    <div className={cn("panel space-y-4 p-5", className)} aria-hidden>
      <div className="flex items-center gap-4">
        <div className="skeleton-line size-12 rounded-full" />
        <div className="flex-1 space-y-2">
          <div className="skeleton-line h-4 w-2/3" />
          <div className="skeleton-line h-3 w-1/3" />
        </div>
      </div>
      <div className="skeleton-line h-3 w-full" />
      <div className="skeleton-line h-3 w-4/5" />
      <div className="grid grid-cols-3 gap-3 pt-2">
        <div className="skeleton-line h-8" />
        <div className="skeleton-line h-8" />
        <div className="skeleton-line h-8" />
      </div>
    </div>
  );
}

export function Field({
  label,
  hint,
  htmlFor,
  children,
  className,
}: {
  label: string;
  hint?: ReactNode;
  htmlFor?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("space-y-2", className)}>
      <label htmlFor={htmlFor} className="block text-[13px] font-medium text-foreground">
        {label}
      </label>
      {children}
      {hint ? <p className="text-xs leading-relaxed text-subtle">{hint}</p> : null}
    </div>
  );
}

export function SectionTitle({ children, aside }: { children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <h2 className="eyebrow">{children}</h2>
      {aside}
    </div>
  );
}
