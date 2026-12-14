import {
  Check,
  ChevronDown,
  Globe,
  Loader,
  Minus,
  RefreshCw,
  TriangleAlert,
  WifiOff,
  X,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef, useState } from "react";

import { Pill, type Tone } from "@/components/atoms";
import { RadarMark } from "@/components/brand";
import type { Connection } from "@/hooks/use-search-stream";
import { formatClock } from "@/lib/format";
import {
  activeStage,
  type LogLine,
  type StepStatus,
  type TimelineSource,
  type TimelineStage,
  type TimelineState,
} from "@/lib/search-timeline";
import { cn } from "@/lib/utils";

function StepNode({
  status,
  ended,
  small = false,
}: {
  status: StepStatus;
  ended: boolean;
  small?: boolean;
}) {
  const size = small ? "size-4" : "size-6";
  const icon = small ? "size-2.5" : "size-3.5";
  if (status === "complete") {
    return (
      <motion.span
        initial={{ scale: 0.6, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ type: "spring", stiffness: 500, damping: 26 }}
        className={cn(
          "flex items-center justify-center rounded-full border border-success/30 bg-success-soft text-success",
          size,
        )}
      >
        <Check className={icon} strokeWidth={2.5} aria-hidden />
      </motion.span>
    );
  }
  if (status === "failed") {
    return (
      <span
        className={cn(
          "flex items-center justify-center rounded-full border border-danger/30 bg-danger-soft text-danger",
          size,
        )}
      >
        <X className={icon} strokeWidth={2.5} aria-hidden />
      </span>
    );
  }
  if (status === "running") {
    return (
      <span
        className={cn(
          "relative flex items-center justify-center rounded-full border border-brand/40 bg-brand-soft text-brand-text",
          size,
        )}
      >
        {small ? null : (
          <span
            className="absolute inset-0 rounded-full border border-brand/50 animate-radar"
            aria-hidden
          />
        )}
        <Loader className={cn(icon, "animate-spin [animation-duration:1.6s]")} aria-hidden />
      </span>
    );
  }
  return (
    <span
      className={cn(
        "flex items-center justify-center rounded-full border border-border-strong bg-background text-subtle",
        size,
      )}
    >
      {ended ? (
        <Minus className={icon} aria-hidden />
      ) : (
        <span className={cn("rounded-full bg-subtle/60", small ? "size-1" : "size-1.5")} />
      )}
    </span>
  );
}

function statusWord(status: StepStatus, ended: boolean): string {
  if (status === "running") return "Running";
  if (status === "complete") return "Done";
  if (status === "failed") return "Failed";
  return ended ? "Not reached" : "Waiting";
}

function SourceRow({ source, ended }: { source: TimelineSource; ended: boolean }) {
  return (
    <motion.li
      layout
      initial={{ opacity: 0, x: -6 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.25 }}
      className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-x-2.5 py-1.5"
    >
      <span className="mt-0.5">
        <StepNode status={source.status} ended={ended} small />
      </span>
      <div className="min-w-0">
        <p
          className={cn(
            "truncate text-[13px]",
            source.status === "pending" ? "text-subtle" : "text-foreground",
          )}
        >
          {source.name}
        </p>
        {source.error ? (
          <p className="data mt-0.5 text-[11px] leading-relaxed break-words text-danger/90">
            {source.error}
          </p>
        ) : null}
      </div>
      <span className="data text-[11px] text-subtle">
        {source.status === "complete" && source.found !== null
          ? `${source.found} result${source.found === 1 ? "" : "s"}`
          : statusWord(source.status, ended).toLowerCase()}
      </span>
    </motion.li>
  );
}

function StageRow({ stage, last, ended }: { stage: TimelineStage; last: boolean; ended: boolean }) {
  const idle = stage.status === "pending";
  return (
    <li className="relative grid grid-cols-[24px_minmax(0,1fr)] gap-x-3.5 pb-6 last:pb-0">
      {last ? null : (
        <span
          className={cn(
            "absolute top-7 bottom-1 left-[11.5px] w-px",
            stage.status === "complete" ? "bg-success/25" : "bg-border-strong",
          )}
          aria-hidden
        />
      )}
      <StepNode status={stage.status} ended={ended} />
      <div className="min-w-0 pt-px">
        <div className="flex items-baseline justify-between gap-3">
          <h3 className={cn("text-sm font-medium", idle ? "text-subtle" : "text-foreground")}>
            {stage.title}
          </h3>
          <span
            className={cn(
              "data shrink-0 text-[11px]",
              stage.status === "running"
                ? "text-brand-text"
                : stage.status === "failed"
                  ? "text-danger"
                  : "text-subtle",
            )}
          >
            {statusWord(stage.status, ended).toLowerCase()}
          </span>
        </div>
        {stage.message ? (
          <p className="mt-1 text-[13px] leading-relaxed text-muted-foreground">{stage.message}</p>
        ) : null}
        {stage.counts.length ? (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {stage.counts.map((count) => (
              <span
                key={count.key}
                className="data inline-flex h-5 items-center gap-1 rounded border border-border bg-surface-2 px-1.5 text-[11px] text-muted-foreground"
              >
                <span className="text-foreground">{count.value}</span> {count.label}
              </span>
            ))}
          </div>
        ) : null}
        {stage.sources.length ? (
          <ul className="mt-2.5 rounded-lg border border-border bg-background/50 px-3 py-1.5">
            {stage.sources.map((source) => (
              <SourceRow key={source.name} source={source} ended={ended} />
            ))}
          </ul>
        ) : null}
        {stage.notes.map((note, i) => (
          <p key={`${note}-${i}`} className="mt-1.5 text-xs text-muted-foreground">
            {note}
          </p>
        ))}
        {stage.errors.map((error, i) => (
          <p
            key={`${error}-${i}`}
            className="data mt-1.5 flex gap-1.5 text-[11px] leading-relaxed break-words text-danger/90"
          >
            <TriangleAlert className="mt-0.5 size-3 shrink-0" aria-hidden />
            {error}
          </p>
        ))}
      </div>
    </li>
  );
}

const LOG_TONE: Record<string, string> = {
  source_error: "text-danger",
  stage_error: "text-danger",
  agent_error: "text-danger",
  error: "text-danger",
  complete: "text-success",
};

function LogPanel({ log, live }: { log: LogLine[]; live: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [log.length]);

  return (
    <div className="flex min-h-0 flex-col overflow-hidden rounded-lg border border-border bg-background/70">
      <div className="flex h-9 shrink-0 items-center justify-between border-b border-border px-3">
        <span className="eyebrow">Backend messages</span>
        <span className="data text-[11px] text-subtle">{log.length}</span>
      </div>
      <div
        ref={ref}
        className="data max-h-72 min-h-40 flex-1 overflow-y-auto px-3 py-2.5 text-[11.5px] leading-[1.7] lg:max-h-[30rem]"
        role="log"
        aria-live="polite"
      >
        {log.length === 0 ? (
          <p className="text-subtle">Waiting for the first message from the backend…</p>
        ) : (
          log.map((line, i) => (
            <motion.div
              key={`${line.id}-${i}`}
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2 }}
              className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-2.5"
            >
              <span className="text-subtle">{formatClock(line.createdAt) ?? "--:--:--"}</span>
              <span className={cn("break-words", LOG_TONE[line.type] ?? "text-muted-foreground")}>
                {line.message || line.type}
                {line.error ? <span className="text-danger/80"> — {line.error}</span> : null}
              </span>
            </motion.div>
          ))
        )}
        {live ? (
          <span
            className="mt-1 inline-block h-3 w-1.5 animate-pulse bg-brand/80 align-middle"
            aria-hidden
          />
        ) : null}
      </div>
    </div>
  );
}

function connectionPill(
  connection: Connection,
  outcome: TimelineState["outcome"],
): { tone: Tone; label: string; icon?: typeof Globe } {
  if (outcome === "complete") return { tone: "success", label: "Complete", icon: Check };
  if (outcome === "error") return { tone: "danger", label: "Failed", icon: X };
  if (outcome === "ended") return { tone: "neutral", label: "Stream ended" };
  switch (connection) {
    case "live":
      return { tone: "brand", label: "Live" };
    case "reconnecting":
      return { tone: "warning", label: "Reconnecting", icon: RefreshCw };
    case "lost":
      return { tone: "danger", label: "Connection lost", icon: WifiOff };
    case "closed":
      return { tone: "neutral", label: "Stream closed" };
    default:
      return { tone: "neutral", label: "Connecting" };
  }
}

export function SearchTimeline({
  timeline,
  connection,
  lostReason,
}: {
  timeline: TimelineState;
  connection: Connection;
  lostReason: string | null;
}) {
  const running = timeline.outcome === "running";
  const ended = !running;
  const [open, setOpen] = useState(true);
  const collapsedOnce = useRef(false);

  // Fold the activity away once after a successful search so results lead; it stays one click away.
  useEffect(() => {
    if (timeline.outcome === "complete" && !collapsedOnce.current) {
      collapsedOnce.current = true;
      setOpen(false);
    }
    if (timeline.outcome === "running") {
      collapsedOnce.current = false;
      setOpen(true);
    }
  }, [timeline.outcome]);

  const active = activeStage(timeline);
  const lastLine = timeline.log[timeline.log.length - 1];
  const headline =
    timeline.finalMessage ??
    (running
      ? lastLine?.message || active?.message || "Connecting to the search stream…"
      : "The stream ended without a closing message from the backend.");
  const pill = connectionPill(connection, timeline.outcome);
  const live = running && connection === "live";

  return (
    <section className="panel overflow-hidden" aria-label="Live search activity">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="grid w-full grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3.5 px-5 py-4 text-left transition-colors hover:bg-surface-2/50"
      >
        <RadarMark live={live} className="size-8" />
        <div className="min-w-0">
          <p className="eyebrow">{running ? "Searching now" : "Search activity"}</p>
          <AnimatePresence mode="wait" initial={false}>
            <motion.p
              key={headline}
              initial={{ opacity: 0, y: 5 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -5 }}
              transition={{ duration: 0.18 }}
              className="mt-0.5 line-clamp-2 text-[15px] font-medium text-foreground sm:line-clamp-1"
              data-testid="timeline-headline"
            >
              {headline}
            </motion.p>
          </AnimatePresence>
        </div>
        <div className="flex items-center gap-2.5">
          <Pill
            tone={pill.tone}
            {...(pill.icon ? { icon: pill.icon } : {})}
            className="hidden sm:inline-flex"
          >
            {live ? (
              <span className="mr-0.5 inline-block size-1.5 animate-pulse rounded-full bg-brand" />
            ) : null}
            {pill.label}
          </Pill>
          <ChevronDown
            className={cn("size-4 text-subtle transition-transform", open && "rotate-180")}
            aria-hidden
          />
        </div>
      </button>

      <AnimatePresence initial={false}>
        {open ? (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.28, ease: [0.2, 0.7, 0.2, 1] }}
            className="overflow-hidden"
          >
            <div className="border-t border-border px-5 py-5">
              {timeline.finalError ? (
                <p className="data mb-5 flex gap-2 rounded-lg border border-danger/25 bg-danger-soft px-3 py-2.5 text-xs leading-relaxed break-words text-danger">
                  <TriangleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden />
                  {timeline.finalError}
                </p>
              ) : null}
              {connection === "reconnecting" && running ? (
                <p className="mb-5 flex items-center gap-2 rounded-lg border border-warning/25 bg-warning-soft px-3 py-2.5 text-xs text-warning">
                  <RefreshCw
                    className="size-3.5 shrink-0 animate-spin [animation-duration:2s]"
                    aria-hidden
                  />
                  The live connection dropped. Reconnecting and checking the search job on the
                  backend.
                </p>
              ) : null}
              {lostReason ? (
                <p className="mb-5 flex items-center gap-2 rounded-lg border border-danger/25 bg-danger-soft px-3 py-2.5 text-xs text-danger">
                  <WifiOff className="size-3.5 shrink-0" aria-hidden />
                  {lostReason}
                </p>
              ) : null}
              <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.85fr)]">
                <ol>
                  {timeline.stages.map((stage, i) => (
                    <StageRow
                      key={stage.key}
                      stage={stage}
                      last={i === timeline.stages.length - 1}
                      ended={ended}
                    />
                  ))}
                </ol>
                <LogPanel log={timeline.log} live={live} />
              </div>
              <p className="mt-5 text-xs leading-relaxed text-subtle">
                Every line above is a message sent by the backend. A step is marked done only when
                the backend reports it.
              </p>
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </section>
  );
}
