// Filtering and sorting of search results on the Discover screen. Display only: scores and the
// recommended list come from the backend and are never recomputed here.
import { daysUntil, eligibilityTone, statusView } from "./format";
import type { HackEvent } from "./types";

export interface DiscoverSearch {
  view?: "all";
  elig?: string;
  mode?: string;
  status?: string;
  sort?: "deadline";
  q?: string;
}

export function filterAndSort(events: HackEvent[], search: DiscoverSearch): HackEvent[] {
  const q = search.q?.trim().toLowerCase();
  const filtered = events.filter((event) => {
    if (search.elig && eligibilityTone(event.eligibility_label) !== search.elig) return false;
    if (search.mode && (event.mode || "unknown").toLowerCase() !== search.mode) return false;
    if (search.status && statusView(event.status).tone !== search.status) return false;
    if (q) {
      const haystack = [
        event.name,
        event.organiser,
        event.event_type,
        event.region,
        ...event.themes,
      ]
        .join(" ")
        .toLowerCase();
      if (!haystack.includes(q)) return false;
    }
    return true;
  });
  if (search.sort === "deadline") {
    // Soonest stated deadline first; events without a stated deadline go last, in the backend's order.
    return filtered
      .map((event, index) => ({ event, index, days: daysUntil(event.registration_deadline) }))
      .sort((a, b) => {
        if (a.days === null && b.days === null) return a.index - b.index;
        if (a.days === null) return 1;
        if (b.days === null) return -1;
        return a.days - b.days || a.index - b.index;
      })
      .map((x) => x.event);
  }
  return filtered; // the backend already orders by score
}
