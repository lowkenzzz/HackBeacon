// Display helpers. Rule: a value the backend did not state is shown as "Not stated", never guessed.
import type { HackEvent } from "./types";

export const NOT_STATED = "Not stated";

const EMPTY_WORDS = new Set(["", "not stated", "unknown", "n/a", "none", "null"]);

export function isStated(value: string | null | undefined): value is string {
  return typeof value === "string" && !EMPTY_WORDS.has(value.trim().toLowerCase());
}

export function stated(value: string | null | undefined): string {
  return isStated(value) ? value.trim() : NOT_STATED;
}

/** Backend dates are strings, usually ISO. Returns null when the first 10 chars are not a date. */
export function parseDay(value: string | null | undefined): Date | null {
  if (!value) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(year, month - 1, day);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) {
    return null;
  }
  return date;
}

const DAY_FORMAT = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short",
  year: "numeric",
});
const DAY_SHORT = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short" });

/** A stated date in readable form; the backend's own wording when it is not ISO; else "Not stated". */
export function formatDay(value: string | null | undefined): string {
  if (!isStated(value)) return NOT_STATED;
  const date = parseDay(value);
  return date ? DAY_FORMAT.format(date) : value.trim();
}

export function formatDateRange(
  start: string | null | undefined,
  end: string | null | undefined,
): string {
  if (!isStated(start)) return NOT_STATED;
  const from = parseDay(start);
  const to = isStated(end) ? parseDay(end) : null;
  if (!from) return isStated(end) ? `${start.trim()} – ${end.trim()}` : start.trim();
  if (!to || to.getTime() === from.getTime()) return DAY_FORMAT.format(from);
  if (from.getFullYear() === to.getFullYear())
    return `${DAY_SHORT.format(from)} – ${DAY_FORMAT.format(to)}`;
  return `${DAY_FORMAT.format(from)} – ${DAY_FORMAT.format(to)}`;
}

/** Whole days from today to the date. Negative when past; null when the date is unknown. */
export function daysUntil(
  value: string | null | undefined,
  today: Date = new Date(),
): number | null {
  const date = parseDay(value);
  if (!date) return null;
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  return Math.round((date.getTime() - start.getTime()) / 86_400_000);
}

export function describeDaysLeft(days: number): string {
  if (days < 0) return `${Math.abs(days)}d ago`;
  if (days === 0) return "today";
  if (days === 1) return "tomorrow";
  return `in ${days}d`;
}

/** The backend writes UTC timestamps, sometimes without a zone suffix. */
export function parseTimestamp(value: string | null | undefined): Date | null {
  if (!value) return null;
  const hasZone = /(Z|[+-]\d{2}:?\d{2})$/.test(value);
  const date = new Date(hasZone ? value : `${value}Z`);
  return Number.isNaN(date.getTime()) ? null : date;
}

const STAMP = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});
const CLOCK = new Intl.DateTimeFormat("en-IN", {
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hour12: false,
});

export function formatTimestamp(value: string | null | undefined): string | null {
  const date = parseTimestamp(value);
  return date ? STAMP.format(date) : null;
}

export function formatClock(value: string | null | undefined): string | null {
  const date = parseTimestamp(value);
  return date ? CLOCK.format(date) : null;
}

export type StatusTone = "open" | "unverified" | "closed" | "cancelled" | "other";

export interface StatusView {
  tone: StatusTone;
  label: string;
  hint: string;
}

/** `unverified` must never read as open: it gets its own label and tone. */
export function statusView(status: string | null | undefined): StatusView {
  const value = (status ?? "").trim().toLowerCase();
  switch (value) {
    case "open":
      return { tone: "open", label: "Open", hint: "The source page showed registration as open." };
    case "unverified":
      return {
        tone: "unverified",
        label: "Unverified",
        hint: "Registration status could not be confirmed. Check the original page before relying on it.",
      };
    case "closed":
      return {
        tone: "closed",
        label: "Closed",
        hint: "Registration is closed or the date has passed.",
      };
    case "cancelled":
      return {
        tone: "cancelled",
        label: "Cancelled",
        hint: "The source reports this event as cancelled.",
      };
    default:
      return {
        tone: "other",
        label: value ? value.charAt(0).toUpperCase() + value.slice(1) : "Status not stated",
        hint: "The backend returned a status HackRadar does not recognise.",
      };
  }
}

export type EligibilityTone = "eligible" | "likely" | "unclear" | "not";

export function eligibilityTone(label: string | null | undefined): EligibilityTone {
  switch ((label ?? "").trim().toLowerCase()) {
    case "eligible":
      return "eligible";
    case "likely eligible":
      return "likely";
    case "not eligible":
      return "not";
    default:
      return "unclear";
  }
}

/** Same rule the backend uses for its `recommended` list; used only to mark cards under "All events". */
export function isRecommendable(event: Pick<HackEvent, "status" | "eligibility_label">): boolean {
  const status = event.status.trim().toLowerCase();
  return (
    status !== "closed" &&
    status !== "cancelled" &&
    eligibilityTone(event.eligibility_label) !== "not"
  );
}

export function modeLabel(mode: string | null | undefined): string {
  const value = (mode ?? "").trim().toLowerCase();
  if (!value || value === "unknown") return NOT_STATED;
  return value.charAt(0).toUpperCase() + value.slice(1);
}

export function locationLabel(event: Pick<HackEvent, "venue" | "region">): string {
  const parts = [event.venue, event.region].filter(isStated);
  return parts.length ? parts.join(" · ") : NOT_STATED;
}

/** Only http(s) links from the backend are ever rendered as links. */
export function safeHttpUrl(value: string | null | undefined): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:" ? url.toString() : null;
  } catch {
    return null;
  }
}

// Maximum points per score part, from the backend's documented weights. Display only.
export const SCORE_PARTS: Record<string, { label: string; max: number }> = {
  interest_skills: { label: "Interest and skills", max: 30 },
  portfolio_relevance: { label: "Portfolio relevance", max: 25 },
  eligibility: { label: "Eligibility", max: 20 },
  practical_feasibility: { label: "Practical feasibility", max: 15 },
  preparation_time: { label: "Preparation time", max: 10 },
};

export function humanizeKey(key: string): string {
  const text = key.replace(/[_-]+/g, " ").trim();
  return text.charAt(0).toUpperCase() + text.slice(1);
}
