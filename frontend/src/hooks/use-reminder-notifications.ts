// Browser notifications for upcoming deadlines, only while HackRadar is open and only after the
// student switched them on. Nothing here runs when the tab is closed.
import { useQuery } from "@tanstack/react-query";
import { useEffect } from "react";

import { api, queryKeys } from "@/lib/api";
import { useNotifyWhileOpen } from "@/lib/storage";

export function useReminderNotifications(profileId: string | null) {
  const enabled = useNotifyWhileOpen();
  const { data } = useQuery({
    queryKey: queryKeys.reminders(profileId ?? "none", 14),
    queryFn: () => api.getReminders(profileId ?? "", 14),
    enabled: Boolean(profileId),
    retry: false,
  });

  useEffect(() => {
    if (
      !enabled ||
      !data ||
      typeof Notification === "undefined" ||
      Notification.permission !== "granted"
    )
      return;
    const today = new Date().toISOString().slice(0, 10);
    for (const reminder of data.reminders) {
      const key = `hackradar.notified.${reminder.event_id}.${today}`;
      try {
        if (window.sessionStorage.getItem(key)) continue;
        window.sessionStorage.setItem(key, "1");
      } catch {
        continue;
      }
      const when =
        reminder.days_remaining === 0
          ? "today"
          : `in ${reminder.days_remaining} day${reminder.days_remaining === 1 ? "" : "s"}`;
      new Notification(reminder.event_name, {
        body: `Registration deadline ${when}.`,
        tag: `hackradar-${reminder.event_id}`,
      });
    }
  }, [enabled, data]);
}
