import { useQuery } from "@tanstack/react-query";
import { Link, createFileRoute } from "@tanstack/react-router";
import { ArrowUpRight, BellOff, BellRing, CalendarDays, Info } from "lucide-react";
import { motion } from "motion/react";
import { useState } from "react";
import { toast } from "sonner";

import { EmptyState, ErrorState, PageHeader, SectionTitle, SkeletonCard } from "@/components/atoms";
import { Segmented } from "@/components/profile-fields";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { useProfile } from "@/hooks/use-profile";
import { api, downloads, queryKeys } from "@/lib/api";
import { formatDay, safeHttpUrl } from "@/lib/format";
import { setNotifyWhileOpen, useNotifyWhileOpen } from "@/lib/storage";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_app/reminders")({
  head: () => ({
    meta: [
      { title: "Reminders — HackRadar" },
      {
        name: "description",
        content: "Upcoming registration deadlines for your saved hackathons.",
      },
      { property: "og:title", content: "Reminders — HackRadar" },
      {
        property: "og:description",
        content: "Upcoming registration deadlines for your saved hackathons.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: RemindersPage,
});

const RANGES = [
  { value: 7, label: "7 days" },
  { value: 14, label: "14 days" },
  { value: 30, label: "30 days" },
];

function NotificationCard({ webPush }: { webPush: boolean | null }) {
  const enabled = useNotifyWhileOpen();
  const supported = typeof Notification !== "undefined";
  const on = enabled && supported && Notification.permission === "granted";

  const toggle = async (next: boolean) => {
    if (!next) {
      setNotifyWhileOpen(false);
      return;
    }
    if (!supported) {
      toast.error("This browser does not support notifications");
      return;
    }
    const permission =
      Notification.permission === "granted" ? "granted" : await Notification.requestPermission();
    if (permission === "granted") {
      setNotifyWhileOpen(true);
      toast.success("Notifications on while HackRadar is open");
    } else {
      setNotifyWhileOpen(false);
      toast.error("Notifications are blocked", {
        description: "Allow them for this site in your browser settings, then try again.",
      });
    }
  };

  return (
    <section className="panel p-5">
      <div className="flex items-start justify-between gap-4">
        <div>
          <SectionTitle>Browser notifications</SectionTitle>
          <p className="mt-2 text-sm font-medium">Notify me while HackRadar is open</p>
        </div>
        <Switch
          checked={on}
          onCheckedChange={(v) => void toggle(v)}
          aria-label="Notify me while HackRadar is open"
        />
      </div>
      <p className="mt-2 text-[13px] leading-relaxed text-muted-foreground">
        When this is on, HackRadar shows a browser notification for each upcoming deadline once a
        day, only while this tab is open.
      </p>
      <p className="mt-3 flex gap-2 rounded-lg border border-border bg-background/50 p-3 text-xs leading-relaxed text-muted-foreground">
        <Info className="mt-0.5 size-3.5 shrink-0 text-info" aria-hidden />
        <span>
          Nothing is sent when the browser is closed
          {webPush === false ? ": the backend reports push notifications as off" : ""}. For alarms
          that reach you anyway, import the calendar file into your calendar app.
        </span>
      </p>
    </section>
  );
}

function RemindersPage() {
  const { profileId } = useProfile();
  const [days, setDays] = useState(14);
  const { data, isPending, error, refetch } = useQuery({
    queryKey: queryKeys.reminders(profileId ?? "none", days),
    queryFn: () => api.getReminders(profileId ?? "", days),
    enabled: Boolean(profileId),
    retry: false,
  });
  const reminders = data?.reminders ?? [];

  return (
    <>
      <PageHeader
        eyebrow="Reminders"
        title="Deadlines coming"
        accent="up"
        description="Registration deadlines for your saved events, counted by the backend."
        actions={<Segmented options={RANGES} value={days} onChange={setDays} label="Look ahead" />}
      />

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div>
          {isPending ? (
            <SkeletonCard />
          ) : error ? (
            <ErrorState error={error} onRetry={() => void refetch()} />
          ) : reminders.length === 0 ? (
            <EmptyState icon={BellOff} title={`No deadlines in the next ${days} days`}>
              Only saved events with a stated registration deadline appear here. Events whose
              deadline is not stated cannot be reminded.
            </EmptyState>
          ) : (
            <ul className="panel divide-y divide-border overflow-hidden">
              {reminders.map((reminder, index) => {
                const url = safeHttpUrl(reminder.registration_url);
                const urgent = reminder.days_remaining <= 3;
                return (
                  <motion.li
                    key={reminder.event_id}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: Math.min(index, 8) * 0.04, duration: 0.25 }}
                    className="grid grid-cols-[64px_minmax(0,1fr)] items-center gap-4 px-4 py-4 sm:grid-cols-[72px_minmax(0,1fr)_auto] sm:px-5"
                  >
                    <div
                      className={cn(
                        "data flex h-14 flex-col items-center justify-center rounded-lg border",
                        urgent
                          ? "border-warning/30 bg-warning-soft text-warning"
                          : "border-border bg-surface-2 text-foreground",
                      )}
                    >
                      <span className="text-xl leading-none font-medium">
                        {reminder.days_remaining}
                      </span>
                      <span className="mt-1 text-[10px] tracking-wide uppercase opacity-80">
                        {reminder.days_remaining === 1 ? "day" : "days"}
                      </span>
                    </div>
                    <div className="min-w-0">
                      <Link
                        to="/events/$eventId"
                        params={{ eventId: reminder.event_id }}
                        className="block truncate text-sm font-medium hover:underline hover:underline-offset-4"
                      >
                        {reminder.event_name}
                      </Link>
                      <p className="mt-0.5 text-[13px] text-muted-foreground">{reminder.message}</p>
                      <p className="data mt-1 text-[11px] text-subtle">
                        deadline {formatDay(reminder.deadline)}
                      </p>
                    </div>
                    {url ? (
                      <Button
                        asChild
                        variant="outline"
                        size="sm"
                        className="col-span-2 sm:col-span-1"
                      >
                        <a href={url} target="_blank" rel="noopener noreferrer">
                          Open registration page <ArrowUpRight />
                        </a>
                      </Button>
                    ) : null}
                  </motion.li>
                );
              })}
            </ul>
          )}
          {data ? (
            <p className="data mt-3 text-[11px] text-subtle">timezone {data.timezone}</p>
          ) : null}
        </div>

        <div className="space-y-6">
          <NotificationCard webPush={data ? data.web_push_enabled : null} />
          <section className="panel p-5">
            <SectionTitle>Calendar alarms</SectionTitle>
            <p className="mt-2 text-[13px] leading-relaxed text-muted-foreground">
              {data?.note ??
                "Import the calendar file to use your calendar app's alarms when HackRadar is closed."}
            </p>
            {profileId ? (
              <Button asChild variant="outline" className="mt-4 w-full">
                <a href={downloads.savedIcs(profileId)}>
                  <CalendarDays /> Download calendar (.ics)
                </a>
              </Button>
            ) : null}
            <p className="mt-3 flex items-center gap-1.5 text-xs text-subtle">
              <BellRing className="size-3" aria-hidden /> The file includes every saved event with a
              stated date.
            </p>
          </section>
        </div>
      </div>
    </>
  );
}
