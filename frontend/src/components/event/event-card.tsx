import { Link } from "@tanstack/react-router";
import {
  ArrowUpRight,
  Bookmark,
  BookmarkCheck,
  CalendarClock,
  CalendarRange,
  ChevronDown,
  Coins,
  Globe,
  MapPin,
  Trophy,
  Users,
  type LucideIcon,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";

import { EligibilityBadge, StatusBadge } from "@/components/event/badges";
import { ScoreRing } from "@/components/event/score-ring";
import { Button } from "@/components/ui/button";
import {
  NOT_STATED,
  daysUntil,
  describeDaysLeft,
  formatDateRange,
  formatDay,
  formatTimestamp,
  isRecommendable,
  isStated,
  locationLabel,
  modeLabel,
  safeHttpUrl,
  stated,
  statusView,
} from "@/lib/format";
import type { HackEvent } from "@/lib/types";
import { cn } from "@/lib/utils";

function Meta({
  icon: Icon,
  label,
  value,
  extra,
}: {
  icon: LucideIcon;
  label: string;
  value: string;
  extra?: string | null;
}) {
  const missing = value === NOT_STATED;
  return (
    <div className="min-w-0">
      <dt className="flex items-center gap-1.5 text-[11px] tracking-wide text-subtle uppercase">
        <Icon className="size-3 shrink-0" aria-hidden />
        {label}
      </dt>
      <dd
        className={cn(
          "mt-1 truncate text-[13px]",
          missing ? "text-subtle italic" : "text-foreground",
        )}
        title={value}
      >
        {value}
        {extra ? <span className="data ml-1.5 text-[11px] text-brand-text">{extra}</span> : null}
      </dd>
    </div>
  );
}

/** Where the main button goes. Register is offered only for a registration link on a non-closed event. */
export function primaryLink(
  event: HackEvent,
): { href: string; label: string; primary: boolean } | null {
  const tone = statusView(event.status).tone;
  const registration = safeHttpUrl(event.registration_url);
  const page = safeHttpUrl(event.event_url);
  if (tone === "closed" || tone === "cancelled") {
    return page ? { href: page, label: "View event page", primary: false } : null;
  }
  if (registration) {
    return tone === "open"
      ? { href: registration, label: "Register", primary: true }
      : { href: registration, label: "Open registration page", primary: false };
  }
  return page ? { href: page, label: "View event page", primary: false } : null;
}

export function EventCard({
  event,
  saved,
  saving,
  onToggleSave,
  index = 0,
}: {
  event: HackEvent;
  saved: boolean;
  saving: boolean;
  onToggleSave: (event: HackEvent) => void;
  index?: number;
}) {
  const [showWhy, setShowWhy] = useState(false);
  const recommendable = isRecommendable(event);
  const link = primaryLink(event);
  const deadlineDays = daysUntil(event.registration_deadline);
  const verified = formatTimestamp(event.verified_at);
  const retrieved = formatTimestamp(event.retrieved_at);
  const sources = event.sources.filter((s) => safeHttpUrl(s.url));
  const BookmarkIcon = saved ? BookmarkCheck : Bookmark;

  return (
    <motion.article
      layout="position"
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, delay: Math.min(index, 8) * 0.04, ease: [0.2, 0.7, 0.2, 1] }}
      className={cn(
        "panel group relative flex flex-col transition-[border-color,box-shadow,transform] duration-200",
        "hover:-translate-y-0.5 hover:border-border-strong hover:shadow-raised",
        !recommendable && "opacity-75",
      )}
      data-testid="event-card"
    >
      <div className="flex items-start gap-4 p-5 pb-4">
        <ScoreRing score={event.score} />
        <div className="min-w-0 flex-1">
          <h3 className="text-[15px] leading-snug font-medium tracking-[-0.01em] text-foreground">
            <Link
              to="/events/$eventId"
              params={{ eventId: event.id }}
              className="line-clamp-2 rounded-sm outline-hidden after:absolute after:inset-0 after:rounded-xl focus-visible:after:ring-1 focus-visible:after:ring-ring"
            >
              {event.name}
            </Link>
          </h3>
          <p className="mt-1 truncate text-[13px] text-muted-foreground">
            {stated(event.organiser)}
            <span className="mx-1.5 text-subtle">·</span>
            {stated(event.event_type)}
          </p>
        </div>
        <button
          type="button"
          onClick={() => onToggleSave(event)}
          disabled={saving}
          aria-pressed={saved}
          aria-label={saved ? `Remove ${event.name} from saved` : `Save ${event.name}`}
          className={cn(
            "relative z-10 flex size-8 shrink-0 items-center justify-center rounded-md border transition-colors disabled:opacity-60",
            saved
              ? "border-brand/30 bg-brand-soft text-brand-text"
              : "border-border text-subtle hover:border-border-strong hover:bg-surface-2 hover:text-foreground",
          )}
        >
          <BookmarkIcon className="size-4" aria-hidden />
        </button>
      </div>

      <div className="space-y-2.5 px-5">
        <div className="flex flex-wrap items-center gap-1.5">
          <EligibilityBadge label={event.eligibility_label} />
          <StatusBadge status={event.status} />
          {!recommendable ? <span className="text-xs text-subtle">Not recommended</span> : null}
          <span className="data ml-auto text-[11px] text-subtle">
            {verified
              ? `verified ${verified}`
              : retrieved
                ? `retrieved ${retrieved} · not verified`
                : "not verified"}
          </span>
        </div>
        <p className="line-clamp-2 text-[13px] leading-relaxed text-muted-foreground">
          {event.eligibility_reason || "No eligibility reason was returned."}
        </p>
      </div>

      <dl className="mx-5 mt-4 grid grid-cols-2 gap-x-4 gap-y-3.5 border-t border-border pt-4 sm:grid-cols-3">
        <Meta
          icon={CalendarClock}
          label="Deadline"
          value={formatDay(event.registration_deadline)}
          extra={deadlineDays !== null && deadlineDays >= 0 ? describeDaysLeft(deadlineDays) : null}
        />
        <Meta
          icon={CalendarRange}
          label="Event dates"
          value={formatDateRange(event.start_date, event.end_date)}
        />
        <Meta icon={Globe} label="Mode" value={modeLabel(event.mode)} />
        <Meta icon={MapPin} label="Location" value={locationLabel(event)} />
        <Meta icon={Trophy} label="Prize" value={stated(event.prize_pool)} />
        <Meta icon={Coins} label="Fee" value={stated(event.fee)} />
        <Meta icon={Users} label="Team size" value={stated(event.team_size)} />
      </dl>

      {event.reasons.length ? (
        <div className="relative z-10 mx-5 mt-4">
          <button
            type="button"
            onClick={() => setShowWhy((v) => !v)}
            aria-expanded={showWhy}
            className="flex items-center gap-1.5 rounded-sm text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
          >
            <ChevronDown
              className={cn("size-3.5 transition-transform", showWhy && "rotate-180")}
              aria-hidden
            />
            Why {event.score}/100
          </button>
          <AnimatePresence initial={false}>
            {showWhy ? (
              <motion.ul
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: "auto", opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={{ duration: 0.2 }}
                className="overflow-hidden"
              >
                {event.reasons.map((reason) => (
                  <li
                    key={reason}
                    className="data flex gap-2 pt-1.5 text-xs text-muted-foreground first:pt-2.5"
                  >
                    <span className="text-brand-text">›</span>
                    {reason}
                  </li>
                ))}
              </motion.ul>
            ) : null}
          </AnimatePresence>
        </div>
      ) : null}

      <div className="mt-auto flex flex-wrap items-center gap-x-3 gap-y-3 px-5 pt-5 pb-5">
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
          {sources.map((source) => (
            <a
              key={`${source.name}-${source.url}`}
              href={safeHttpUrl(source.url) ?? undefined}
              target="_blank"
              rel="noopener noreferrer"
              className="data relative z-10 inline-flex h-5 max-w-[11rem] items-center rounded border border-border px-1.5 text-[11px] text-subtle transition-colors hover:border-border-strong hover:text-foreground"
            >
              <span className="truncate">{isStated(source.name) ? source.name : "source"}</span>
            </a>
          ))}
        </div>
        <div className="relative z-10 flex shrink-0 items-center gap-2">
          <Button asChild variant="ghost" size="sm">
            <Link to="/events/$eventId" params={{ eventId: event.id }}>
              Details
            </Link>
          </Button>
          {link ? (
            <Button asChild variant={link.primary ? "default" : "outline"} size="sm">
              <a href={link.href} target="_blank" rel="noopener noreferrer">
                {link.label}
                <ArrowUpRight />
              </a>
            </Button>
          ) : null}
        </div>
      </div>
    </motion.article>
  );
}
