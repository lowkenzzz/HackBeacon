import { Link, createFileRoute } from "@tanstack/react-router";
import { Bookmark, CalendarDays, Download, Radar } from "lucide-react";
import { AnimatePresence } from "motion/react";

import { EmptyState, ErrorState, PageHeader, SkeletonCard } from "@/components/atoms";
import { EventCard } from "@/components/event/event-card";
import { Button } from "@/components/ui/button";
import { useProfile } from "@/hooks/use-profile";
import { useSaved } from "@/hooks/use-saved";
import { downloads } from "@/lib/api";

export const Route = createFileRoute("/_app/saved")({
  head: () => ({
    meta: [
      { title: "Saved events — HackRadar" },
      {
        name: "description",
        content: "The hackathons you saved, with calendar and spreadsheet downloads.",
      },
      { property: "og:title", content: "Saved events — HackRadar" },
      {
        property: "og:description",
        content: "The hackathons you saved, with calendar and spreadsheet downloads.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: SavedPage,
});

function SavedPage() {
  const { profileId } = useProfile();
  const saved = useSaved(profileId);
  const events = saved.query.data?.events ?? [];

  return (
    <>
      <PageHeader
        eyebrow="Saved events"
        title="Your"
        accent="shortlist"
        description="Events you saved from search results. Download them as a calendar file to get deadline alarms in your own calendar app."
        actions={
          profileId && events.length ? (
            <>
              <Button asChild variant="outline">
                <a href={downloads.savedCsv(profileId)}>
                  <Download /> CSV
                </a>
              </Button>
              <Button asChild>
                <a href={downloads.savedIcs(profileId)}>
                  <CalendarDays /> Download calendar (.ics)
                </a>
              </Button>
            </>
          ) : null
        }
      />

      {saved.query.isPending ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <SkeletonCard />
          <SkeletonCard />
        </div>
      ) : saved.query.error ? (
        <ErrorState error={saved.query.error} onRetry={() => void saved.query.refetch()} />
      ) : events.length === 0 ? (
        <EmptyState
          icon={Bookmark}
          title="Nothing saved yet"
          action={
            <Button asChild>
              <Link to="/discover">
                <Radar /> Go to Discover
              </Link>
            </Button>
          }
        >
          Save an event from your search results and it will appear here, in your calendar and in
          reminders.
        </EmptyState>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <AnimatePresence mode="popLayout" initial={false}>
            {events.map((event, index) => (
              <EventCard
                key={event.id}
                event={event}
                index={index}
                saved={saved.isSaved(event.id)}
                saving={saved.pendingId === event.id}
                onToggleSave={saved.toggle}
              />
            ))}
          </AnimatePresence>
        </div>
      )}
    </>
  );
}
