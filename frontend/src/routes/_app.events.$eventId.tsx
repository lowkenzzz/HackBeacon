import { useQuery } from "@tanstack/react-query";
import { Link, createFileRoute } from "@tanstack/react-router";
import {
  ArrowLeft,
  ArrowUpRight,
  Bookmark,
  BookmarkCheck,
  CalendarPlus,
  ExternalLink,
  SearchX,
} from "lucide-react";

import { EmptyState, ErrorState, PageHeader, SectionTitle, SkeletonCard } from "@/components/atoms";
import { EligibilityBadge, StatusBadge } from "@/components/event/badges";
import { primaryLink } from "@/components/event/event-card";
import { ScoreBreakdown } from "@/components/event/score-breakdown";
import { ScoreRing } from "@/components/event/score-ring";
import { Button } from "@/components/ui/button";
import { useProfile } from "@/hooks/use-profile";
import { useSaved } from "@/hooks/use-saved";
import { ApiError, api, queryKeys } from "@/lib/api";
import {
  NOT_STATED,
  daysUntil,
  describeDaysLeft,
  formatDateRange,
  formatDay,
  formatTimestamp,
  isRecommendable,
  isStated,
  modeLabel,
  safeHttpUrl,
  stated,
  statusView,
} from "@/lib/format";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_app/events/$eventId")({
  head: () => ({
    meta: [
      { title: "Event details — HackRadar" },
      {
        name: "description",
        content:
          "Dates, eligibility, score breakdown and sources for one event found by HackRadar.",
      },
      { property: "og:title", content: "Event details — HackRadar" },
      {
        property: "og:description",
        content:
          "Dates, eligibility, score breakdown and sources for one event found by HackRadar.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: EventDetailPage,
});

function Fact({ label, value, extra }: { label: string; value: string; extra?: string | null }) {
  const missing = value === NOT_STATED;
  return (
    <div className="grid grid-cols-[120px_minmax(0,1fr)] gap-4 py-3 text-sm sm:grid-cols-[160px_minmax(0,1fr)]">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className={cn("min-w-0 break-words", missing ? "text-subtle italic" : "text-foreground")}>
        {value}
        {extra ? <span className="data ml-2 text-xs text-brand-text">{extra}</span> : null}
      </dd>
    </div>
  );
}

function EventDetailPage() {
  const { eventId } = Route.useParams();
  const { profileId } = useProfile();
  const saved = useSaved(profileId);
  const {
    data: event,
    isPending,
    error,
    refetch,
  } = useQuery({
    queryKey: queryKeys.event(eventId),
    queryFn: () => api.getEvent(eventId),
    retry: false,
  });

  const back = (
    <Link
      to="/discover"
      className="mb-6 inline-flex items-center gap-1.5 rounded-sm text-[13px] text-muted-foreground transition-colors hover:text-foreground"
    >
      <ArrowLeft className="size-3.5" aria-hidden /> Back to results
    </Link>
  );

  if (isPending) {
    return (
      <>
        {back}
        <SkeletonCard />
      </>
    );
  }
  if (error) {
    return (
      <>
        {back}
        {error instanceof ApiError && error.status === 404 ? (
          <EmptyState icon={SearchX} title="This event is not on the backend">
            It may belong to an earlier search that was cleared. Run a new search from Discover.
          </EmptyState>
        ) : (
          <ErrorState error={error} onRetry={() => void refetch()} />
        )}
      </>
    );
  }

  const link = primaryLink(event);
  const eventPage = safeHttpUrl(event.event_url);
  const calendarUrl = safeHttpUrl(event.google_calendar_url);
  const isSaved = saved.isSaved(event.id);
  const recommendable = isRecommendable(event);
  const status = statusView(event.status);
  const deadlineDays = daysUntil(event.registration_deadline);
  const sources = event.sources.filter((s) => safeHttpUrl(s.url));
  const SaveIcon = isSaved ? BookmarkCheck : Bookmark;

  return (
    <>
      {back}
      <PageHeader
        eyebrow={`${stated(event.event_type)} · ${stated(event.organiser)}`}
        title={event.name}
        actions={
          <>
            <Button
              variant="outline"
              onClick={() => saved.toggle(event)}
              disabled={saved.pendingId === event.id}
              aria-pressed={isSaved}
            >
              <SaveIcon /> {isSaved ? "Saved" : "Save"}
            </Button>
            {link ? (
              <Button asChild variant={link.primary ? "default" : "outline"}>
                <a href={link.href} target="_blank" rel="noopener noreferrer">
                  {link.label} <ArrowUpRight />
                </a>
              </Button>
            ) : null}
          </>
        }
      />

      {!recommendable ? (
        <p className="mb-6 rounded-lg border border-border-strong bg-surface-2 px-4 py-3 text-sm text-muted-foreground">
          HackRadar does not recommend this event for your profile: it is{" "}
          {status.tone === "closed" || status.tone === "cancelled"
            ? status.label.toLowerCase()
            : "marked not eligible"}
          .
        </p>
      ) : null}

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-6">
          <section className="panel p-5 sm:p-6">
            <SectionTitle aside={<StatusBadge status={event.status} />}>Eligibility</SectionTitle>
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <EligibilityBadge label={event.eligibility_label} />
            </div>
            <p className="mt-3 text-[15px] leading-relaxed">
              {event.eligibility_reason || "No eligibility reason was returned."}
            </p>
            <div className="mt-4 rounded-lg border border-border bg-background/50 p-4">
              <p className="eyebrow">What the source says</p>
              <p
                className={cn(
                  "mt-2 text-sm leading-relaxed whitespace-pre-line",
                  isStated(event.eligibility_text) ? "text-muted-foreground" : "text-subtle italic",
                )}
              >
                {stated(event.eligibility_text)}
              </p>
            </div>
            <p className="mt-3 text-xs leading-relaxed text-subtle">{status.hint}</p>
          </section>

          <section className="panel p-5 sm:p-6">
            <SectionTitle>Details</SectionTitle>
            <dl className="mt-2 divide-y divide-border">
              <Fact
                label="Registration deadline"
                value={formatDay(event.registration_deadline)}
                extra={
                  deadlineDays !== null && deadlineDays >= 0 ? describeDaysLeft(deadlineDays) : null
                }
              />
              <Fact label="Event dates" value={formatDateRange(event.start_date, event.end_date)} />
              <Fact label="Mode" value={modeLabel(event.mode)} />
              <Fact label="Venue" value={stated(event.venue)} />
              <Fact label="Region" value={stated(event.region)} />
              <Fact label="Team rules" value={stated(event.team_size)} />
              <Fact label="Fee" value={stated(event.fee)} />
              <Fact label="Prize pool" value={stated(event.prize_pool)} />
              <Fact
                label="Themes"
                value={event.themes.length ? event.themes.join(", ") : NOT_STATED}
              />
            </dl>
          </section>

          <section className="panel p-5 sm:p-6">
            <SectionTitle>Description from the source</SectionTitle>
            <p
              className={cn(
                "mt-3 text-sm leading-[1.75] break-words whitespace-pre-line",
                event.description ? "text-muted-foreground" : "text-subtle italic",
              )}
            >
              {event.description || NOT_STATED}
            </p>
          </section>
        </div>

        <div className="space-y-6 lg:sticky lg:top-8">
          <section className="panel p-5">
            <SectionTitle>Match score</SectionTitle>
            <div className="mt-4 flex items-center gap-4">
              <ScoreRing score={event.score} size={76} />
              <p className="text-[13px] leading-relaxed text-muted-foreground">
                Out of 100, calculated by the backend from your profile and confirmed portfolio.
              </p>
            </div>
            <div className="mt-5 border-t border-border pt-5">
              <ScoreBreakdown breakdown={event.score_breakdown} />
            </div>
            {event.reasons.length ? (
              <ul className="mt-5 space-y-1.5 border-t border-border pt-4">
                {event.reasons.map((reason) => (
                  <li key={reason} className="data flex gap-2 text-xs text-muted-foreground">
                    <span className="text-brand-text">›</span>
                    {reason}
                  </li>
                ))}
              </ul>
            ) : null}
          </section>

          <section className="panel p-5">
            <SectionTitle>Links</SectionTitle>
            <div className="mt-3 flex flex-col gap-2">
              {eventPage ? (
                <Button asChild variant="outline" className="justify-between">
                  <a href={eventPage} target="_blank" rel="noopener noreferrer">
                    Event page <ExternalLink />
                  </a>
                </Button>
              ) : null}
              {calendarUrl ? (
                <Button asChild variant="outline" className="justify-between">
                  <a href={calendarUrl} target="_blank" rel="noopener noreferrer">
                    Add to Google Calendar <CalendarPlus />
                  </a>
                </Button>
              ) : (
                <p className="text-xs leading-relaxed text-subtle">
                  No calendar link: the backend returns one only when the event's start date is
                  known.
                </p>
              )}
            </div>
            <p className="eyebrow mt-5">Sources</p>
            {sources.length ? (
              <ul className="mt-2 space-y-1.5">
                {sources.map((source) => (
                  <li key={`${source.name}-${source.url}`}>
                    <a
                      href={safeHttpUrl(source.url) ?? undefined}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="group flex items-center justify-between gap-3 rounded-md border border-border px-3 py-2 text-[13px] transition-colors hover:border-border-strong hover:bg-surface-2"
                    >
                      <span className="min-w-0">
                        <span className="block truncate">
                          {isStated(source.name) ? source.name : "Source"}
                        </span>
                        <span className="data block truncate text-[11px] text-subtle">
                          {source.url}
                        </span>
                      </span>
                      <ArrowUpRight
                        className="size-3.5 shrink-0 text-subtle group-hover:text-foreground"
                        aria-hidden
                      />
                    </a>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-xs text-subtle">No source links were returned.</p>
            )}
            <dl className="data mt-5 space-y-1.5 border-t border-border pt-4 text-[11px] text-subtle">
              <div className="flex justify-between gap-3">
                <dt>retrieved</dt>
                <dd className="text-muted-foreground">
                  {formatTimestamp(event.retrieved_at) ?? "not stated"}
                </dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt>verified</dt>
                <dd className="text-muted-foreground">
                  {formatTimestamp(event.verified_at) ?? "not verified"}
                </dd>
              </div>
            </dl>
          </section>
        </div>
      </div>
    </>
  );
}
