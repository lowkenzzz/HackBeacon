// Turns the backend's search progress messages into timeline state.
// Rule: nothing here advances on its own. A stage, source or count changes only because a
// message from the backend said so. There are no timers, percentages or assumed steps.
import type { ProgressMessage, SourceFailure } from "./types";

export type StepStatus = "pending" | "running" | "complete" | "failed";

export interface StageCount {
  key: string;
  label: string;
  value: number;
}

export interface TimelineSource {
  name: string;
  status: StepStatus;
  message: string | null;
  found: number | null;
  error: string | null;
}

export interface TimelineStage {
  key: string;
  title: string;
  status: StepStatus;
  /** Latest backend message for this stage. */
  message: string | null;
  counts: StageCount[];
  errors: string[];
  notes: string[];
  sources: TimelineSource[];
}

export interface LogLine {
  id: number;
  type: string;
  message: string;
  stage: string | null;
  source: string | null;
  status: string | null;
  error: string | null;
  createdAt: string | null;
}

export type Outcome = "running" | "complete" | "error" | "ended";

export interface TimelineState {
  stages: TimelineStage[];
  log: LogLine[];
  lastId: number;
  outcome: Outcome;
  /** The backend's closing message, on `complete` or `error`. */
  finalMessage: string | null;
  finalError: string | null;
  summary: {
    events: number | null;
    distinctEvents: number | null;
    sourceFailures: SourceFailure[];
  } | null;
}

// Display order and titles for the stage keys the backend emits. A key not listed here is
// still shown, appended in arrival order under a title made from the key.
const KNOWN_STAGES: ReadonlyArray<{ key: string; title: string }> = [
  { key: "profile", title: "Profile and portfolio" },
  { key: "search", title: "Source searches" },
  { key: "fetch", title: "Reading event pages" },
  { key: "extract", title: "Extracting details" },
  { key: "verify", title: "Verifying registration links" },
  { key: "deduplicate", title: "Removing duplicates" },
  { key: "rank", title: "Ranking for your profile" },
];

const COUNT_LABELS: Record<string, string> = {
  candidates: "candidate pages",
  fetched: "pages read",
  links: "links to verify",
  verified: "links verified",
  extracted: "events extracted",
  count: "distinct events",
  agent_calls: "agent calls",
};

function blankStage(key: string, title: string): TimelineStage {
  return {
    key,
    title,
    status: "pending",
    message: null,
    counts: [],
    errors: [],
    notes: [],
    sources: [],
  };
}

export function initialTimeline(): TimelineState {
  return {
    stages: KNOWN_STAGES.map((s) => blankStage(s.key, s.title)),
    log: [],
    lastId: 0,
    outcome: "running",
    finalMessage: null,
    finalError: null,
    summary: null,
  };
}

function str(value: unknown): string | null {
  return typeof value === "string" && value ? value : null;
}

function num(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function toStatus(value: string | null): StepStatus | null {
  switch (value) {
    case "running":
      return "running";
    case "complete":
    case "completed":
      return "complete";
    case "failed":
    case "error":
      return "failed";
    default:
      return null;
  }
}

function titleFromKey(key: string): string {
  const text = key.replace(/[_-]+/g, " ");
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function parseFailures(value: unknown): SourceFailure[] {
  if (!Array.isArray(value)) return [];
  const out: SourceFailure[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object") continue;
    const record = item as Record<string, unknown>;
    const source = str(record["source"]);
    if (source) out.push({ source, error: str(record["error"]) ?? "No error text was supplied." });
  }
  return out;
}

function mergeCounts(
  existing: StageCount[],
  data: Record<string, unknown>,
  accumulate: Set<string>,
): StageCount[] {
  const next = [...existing];
  for (const [key, label] of Object.entries(COUNT_LABELS)) {
    const value = num(data[key]);
    if (value === null) continue;
    const index = next.findIndex((c) => c.key === key);
    const previous = index >= 0 ? next[index] : undefined;
    // The backend reports pages read per batch, so those add up; every other count is a total.
    const merged = previous && accumulate.has(key) ? previous.value + value : value;
    const entry = { key, label, value: merged };
    if (index >= 0) next[index] = entry;
    else next.push(entry);
  }
  return next;
}

const ACCUMULATING = new Set(["fetched"]);

/** The search stage finishes when every source the backend listed has reported back. */
function searchStatusFromSources(stage: TimelineStage): StepStatus {
  if (stage.sources.length === 0) return stage.status;
  const open = stage.sources.some((s) => s.status === "pending" || s.status === "running");
  if (open) return stage.status === "pending" ? "running" : stage.status;
  return stage.sources.every((s) => s.status === "failed") ? "failed" : "complete";
}

export function applyMessage(state: TimelineState, message: ProgressMessage): TimelineState {
  if (message.type === "stream_end") {
    // Terminal marker only: it carries no stage information and completes nothing.
    return state.outcome === "running" ? { ...state, outcome: "ended" } : state;
  }

  const id = typeof message.id === "number" ? message.id : null;
  if (id !== null && id <= state.lastId) return state; // replayed after a reconnect

  const data = message.data ?? {};
  const stageKey = str(data["stage"]);
  const sourceName = str(data["source"]);
  const statusText = str(data["status"]);
  const status = toStatus(statusText);
  const error = str(data["error"]);
  const text = message.message ?? "";

  const log: LogLine[] = [
    ...state.log,
    {
      id: id ?? state.lastId,
      type: message.type,
      message: text,
      stage: stageKey,
      source: sourceName,
      status: statusText,
      error,
      createdAt: message.created_at ?? null,
    },
  ];
  let stages = state.stages;
  const base = { ...state, log, lastId: id ?? state.lastId };

  if (message.type === "complete") {
    // The backend reported the whole job complete, so stages it left running are finished.
    stages = stages.map((s) =>
      s.status === "running" ? { ...s, status: "complete" as const } : s,
    );
    return {
      ...base,
      stages,
      outcome: "complete",
      finalMessage: text || null,
      summary: {
        events: num(data["events"]),
        distinctEvents: num(data["distinct_events"]),
        sourceFailures: parseFailures(data["source_failures"]),
      },
    };
  }

  if (message.type === "error") {
    // The job stopped: whatever was running did not finish.
    stages = stages.map((s) =>
      s.status === "running"
        ? {
            ...s,
            status: "failed" as const,
            sources: s.sources.map((src) =>
              src.status === "running"
                ? {
                    ...src,
                    status: "failed" as const,
                    error: "Search stopped before this finished.",
                  }
                : src,
            ),
          }
        : s,
    );
    return { ...base, stages, outcome: "error", finalMessage: text || null, finalError: error };
  }

  if (!stageKey) return base;

  if (!stages.some((s) => s.key === stageKey)) {
    stages = [...stages, blankStage(stageKey, titleFromKey(stageKey))];
  }

  stages = stages.map((stage) => {
    if (stage.key !== stageKey) return stage;
    const next: TimelineStage = { ...stage };

    if (message.type === "source" || message.type === "source_error") {
      if (sourceName) {
        const sourceStatus: StepStatus =
          message.type === "source_error" ? "failed" : (status ?? "running");
        const entry: TimelineSource = {
          name: sourceName,
          status: sourceStatus,
          message: text || null,
          found: num(data["found"]),
          error: message.type === "source_error" ? (error ?? "No error text was supplied.") : null,
        };
        const index = next.sources.findIndex((s) => s.name === sourceName);
        next.sources =
          index >= 0
            ? next.sources.map((s, i) => (i === index ? entry : s))
            : [...next.sources, entry];
      }
      next.status = searchStatusFromSources(next);
      return next;
    }

    if (message.type === "agent" || message.type === "agent_error") {
      next.notes = [...next.notes, error ? `${text} (${error})` : text];
      next.counts = mergeCounts(next.counts, data, ACCUMULATING);
      if (next.status === "pending") next.status = "running";
      return next;
    }

    // `stage` and `stage_error`
    next.message = text || next.message;
    next.counts = mergeCounts(next.counts, data, ACCUMULATING);
    if (message.type === "stage_error") {
      next.errors = [...next.errors, error ? `${text}: ${error}` : text];
      next.status = "failed";
    } else if (status) {
      next.status = status;
    }
    const listed = data["sources"];
    if (Array.isArray(listed)) {
      const names = listed.filter((x): x is string => typeof x === "string");
      const known = new Set(next.sources.map((s) => s.name));
      next.sources = [
        ...next.sources,
        ...names
          .filter((name) => !known.has(name))
          .map((name): TimelineSource => ({
            name,
            status: "pending",
            message: null,
            found: null,
            error: null,
          })),
      ];
    }
    return next;
  });

  return { ...base, stages };
}

export function replayMessages(messages: ProgressMessage[]): TimelineState {
  return messages.reduce(applyMessage, initialTimeline());
}

/** The stage the backend most recently reported as running, if any. */
export function activeStage(state: TimelineState): TimelineStage | null {
  for (let i = state.stages.length - 1; i >= 0; i--) {
    const stage = state.stages[i];
    if (stage && stage.status === "running") return stage;
  }
  return null;
}
