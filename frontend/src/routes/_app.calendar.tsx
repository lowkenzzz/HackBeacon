import { Link, createFileRoute } from "@tanstack/react-router";
import {
  addDays,
  addMonths,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isSameDay,
  isSameMonth,
  startOfMonth,
  startOfWeek,
} from "date-fns";
import { CalendarDays, CalendarOff, ChevronLeft, ChevronRight, Radar } from "lucide-react";
import { useMemo, useState } from "react";

import { EmptyState, ErrorState, PageHeader, SectionTitle, SkeletonCard } from "@/components/atoms";
import { Button } from "@/components/ui/button";
import { useProfile } from "@/hooks/use-profile";
import { useSaved } from "@/hooks/use-saved";
import { downloads } from "@/lib/api";
import { parseDay } from "@/lib/format";
import type { HackEvent } from "@/lib/types";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_app/calendar")({
  head: () => ({
    meta: [
      { title: "Calendar — HackRadar" },
      {
        name: "description",
        content:
          "Saved hackathon dates and registration deadlines on a month view, with a calendar file download.",
      },
      { property: "og:title", content: "Calendar — HackRadar" },
      {
        property: "og:description",
        content:
          "Saved hackathon dates and registration deadlines on a month view, with a calendar file download.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: CalendarPage,
});

interface Mark {
  key: string;
  date: Date;
  kind: "deadline" | "event";
  event: HackEvent;
}

const MAX_SPAN_DAYS = 31;

/** Places saved events on days using only dates the backend stated. */
function buildMarks(events: HackEvent[]): { marks: Mark[]; undated: HackEvent[] } {
  const marks: Mark[] = [];
  const undated: HackEvent[] = [];
  for (const event of events) {
    const deadline = parseDay(event.registration_deadline);
    const start = parseDay(event.start_date);
    const end = parseDay(event.end_date);
    if (!deadline && !start) {
      undated.push(event);
      continue;
    }
    if (deadline)
      marks.push({ key: `${event.id}-deadline`, date: deadline, kind: "deadline", event });
    if (start) {
      const last = end && end >= start ? end : start;
      const capped = last > addDays(start, MAX_SPAN_DAYS) ? addDays(start, MAX_SPAN_DAYS) : last;
      for (const day of eachDayOfInterval({ start, end: capped })) {
        marks.push({
          key: `${event.id}-event-${format(day, "yyyy-MM-dd")}`,
          date: day,
          kind: "event",
          event,
        });
      }
    }
  }
  return { marks, undated };
}

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function CalendarPage() {
  const { profileId } = useProfile();
  const saved = useSaved(profileId);
  const events = saved.query.data?.events ?? [];
  const [month, setMonth] = useState<Date | null>(null);
  const [today] = useState(() => new Date());

  const savedData = saved.query.data;
  const { marks, undated } = useMemo(() => buildMarks(savedData?.events ?? []), [savedData]);
  const cursor = month ?? startOfMonth(today);
  const days = eachDayOfInterval({
    start: startOfWeek(startOfMonth(cursor), { weekStartsOn: 1 }),
    end: endOfWeek(endOfMonth(cursor), { weekStartsOn: 1 }),
  });
  const monthMarks = marks
    .filter((m) => isSameMonth(m.date, cursor))
    .sort((a, b) => a.date.getTime() - b.date.getTime());
  // In the month list an event shows once per kind, on its first day in this month.
  const agenda = monthMarks.filter(
    (m, i) => monthMarks.findIndex((x) => x.event.id === m.event.id && x.kind === m.kind) === i,
  );

  return (
    <>
      <PageHeader
        eyebrow="Calendar"
        title="Dates and"
        accent="deadlines"
        description="Your saved events on a month view. The calendar file comes from the backend and carries deadline alarms that work in your calendar app even when HackRadar is closed."
        actions={
          profileId && events.length ? (
            <Button asChild>
              <a href={downloads.savedIcs(profileId)}>
                <CalendarDays /> Download calendar (.ics)
              </a>
            </Button>
          ) : null
        }
      />

      {saved.query.isPending ? (
        <SkeletonCard />
      ) : saved.query.error ? (
        <ErrorState error={saved.query.error} onRetry={() => void saved.query.refetch()} />
      ) : events.length === 0 ? (
        <EmptyState
          icon={CalendarOff}
          title="No saved events to place on the calendar"
          action={
            <Button asChild>
              <Link to="/discover">
                <Radar /> Go to Discover
              </Link>
            </Button>
          }
        >
          Save events from your search results and their dates and deadlines will appear here.
        </EmptyState>
      ) : (
        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
          <section className="panel overflow-hidden" aria-label="Month view">
            <div className="flex items-center justify-between border-b border-border px-4 py-3 sm:px-5">
              <h2 className="text-[15px] font-medium tracking-tight" aria-live="polite">
                {format(cursor, "MMMM")}{" "}
                <span className="data text-muted-foreground">{format(cursor, "yyyy")}</span>
              </h2>
              <div className="flex items-center gap-1">
                <Button variant="ghost" size="sm" onClick={() => setMonth(startOfMonth(today))}>
                  Today
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-8"
                  onClick={() => setMonth(addMonths(cursor, -1))}
                  aria-label="Previous month"
                >
                  <ChevronLeft />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-8"
                  onClick={() => setMonth(addMonths(cursor, 1))}
                  aria-label="Next month"
                >
                  <ChevronRight />
                </Button>
              </div>
            </div>
            <div className="grid grid-cols-7 border-b border-border">
              {WEEKDAYS.map((day) => (
                <div key={day} className="eyebrow px-2 py-2 text-center sm:text-left">
                  {day}
                </div>
              ))}
            </div>
            <div className="grid grid-cols-7">
              {days.map((day, i) => {
                const inMonth = isSameMonth(day, cursor);
                const isToday = isSameDay(day, today);
                const dayMarks = marks.filter((m) => isSameDay(m.date, day));
                return (
                  <div
                    key={day.toISOString()}
                    className={cn(
                      "min-h-16 border-b border-border p-1.5 sm:min-h-24 sm:p-2",
                      i % 7 !== 6 && "border-r",
                      i >= days.length - 7 && "border-b-0",
                      !inMonth && "bg-background/40",
                    )}
                  >
                    <span
                      className={cn(
                        "data inline-flex size-6 items-center justify-center rounded-md text-xs",
                        isToday
                          ? "bg-brand font-medium text-primary-foreground"
                          : inMonth
                            ? "text-muted-foreground"
                            : "text-subtle/60",
                      )}
                    >
                      {format(day, "d")}
                    </span>
                    <div className="mt-1 flex flex-wrap gap-1 sm:flex-col sm:flex-nowrap">
                      {dayMarks.slice(0, 3).map((mark) => (
                        <Link
                          key={mark.key}
                          to="/events/$eventId"
                          params={{ eventId: mark.event.id }}
                          title={`${mark.kind === "deadline" ? "Registration deadline" : "Event day"}: ${mark.event.name}`}
                          className={cn(
                            "block rounded-sm transition-opacity hover:opacity-80",
                            "size-1.5 rounded-full sm:size-auto sm:truncate sm:rounded sm:border sm:px-1.5 sm:py-0.5 sm:text-[11px] sm:leading-4",
                            mark.kind === "deadline"
                              ? "bg-warning sm:border-warning/25 sm:bg-warning-soft sm:text-warning"
                              : "bg-brand sm:border-brand/25 sm:bg-brand-soft sm:text-brand-text",
                          )}
                        >
                          <span className="sr-only sm:not-sr-only">{mark.event.name}</span>
                        </Link>
                      ))}
                      {dayMarks.length > 3 ? (
                        <span className="data hidden text-[10px] text-subtle sm:block">
                          +{dayMarks.length - 3} more
                        </span>
                      ) : null}
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="flex flex-wrap items-center gap-4 border-t border-border px-4 py-2.5 text-xs text-muted-foreground sm:px-5">
              <span className="flex items-center gap-1.5">
                <span className="size-2 rounded-full bg-warning" aria-hidden /> Registration
                deadline
              </span>
              <span className="flex items-center gap-1.5">
                <span className="size-2 rounded-full bg-brand" aria-hidden /> Event day
              </span>
            </div>
          </section>

          <div className="space-y-6">
            <section className="panel overflow-hidden">
              <div className="border-b border-border px-5 py-3.5">
                <SectionTitle>{format(cursor, "MMMM")}</SectionTitle>
              </div>
              {agenda.length ? (
                <ul className="divide-y divide-border">
                  {agenda.map((mark) => (
                    <li key={mark.key}>
                      <Link
                        to="/events/$eventId"
                        params={{ eventId: mark.event.id }}
                        className="grid grid-cols-[44px_minmax(0,1fr)] items-center gap-3 px-5 py-3 transition-colors hover:bg-surface-2/60"
                      >
                        <span className="data text-center">
                          <span className="block text-lg leading-none text-foreground">
                            {format(mark.date, "d")}
                          </span>
                          <span className="mt-1 block text-[10px] text-subtle uppercase">
                            {format(mark.date, "EEE")}
                          </span>
                        </span>
                        <span className="min-w-0">
                          <span className="block truncate text-[13px] font-medium">
                            {mark.event.name}
                          </span>
                          <span
                            className={cn(
                              "text-xs",
                              mark.kind === "deadline" ? "text-warning" : "text-brand-text",
                            )}
                          >
                            {mark.kind === "deadline" ? "Registration deadline" : "Event starts"}
                          </span>
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="px-5 py-8 text-center text-sm text-subtle">
                  No saved dates in this month.
                </p>
              )}
            </section>

            {undated.length ? (
              <section className="panel overflow-hidden">
                <div className="border-b border-border px-5 py-3.5">
                  <SectionTitle>Dates not stated</SectionTitle>
                  <p className="mt-1 text-xs text-subtle">
                    These saved events have no date or deadline from their source, so they are not
                    placed on a day.
                  </p>
                </div>
                <ul className="divide-y divide-border">
                  {undated.map((event) => (
                    <li key={event.id}>
                      <Link
                        to="/events/$eventId"
                        params={{ eventId: event.id }}
                        className="block truncate px-5 py-3 text-[13px] transition-colors hover:bg-surface-2/60"
                      >
                        {event.name}
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}
          </div>
        </div>
      )}
    </>
  );
}
