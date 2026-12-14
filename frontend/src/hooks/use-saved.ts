import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo } from "react";
import { toast } from "sonner";

import { api, errorMessage, queryKeys } from "@/lib/api";
import type { HackEvent, SavedResponse } from "@/lib/types";

export function useSaved(profileId: string | null) {
  const queryClient = useQueryClient();
  const key = queryKeys.saved(profileId ?? "none");

  const query = useQuery({
    queryKey: key,
    queryFn: () => api.getSaved(profileId ?? ""),
    enabled: Boolean(profileId),
    retry: false,
  });

  const savedIds = useMemo(
    () => new Set((query.data?.events ?? []).map((e) => e.id)),
    [query.data],
  );

  const toggle = useMutation({
    mutationFn: async ({ event, save }: { event: HackEvent; save: boolean }) => {
      if (!profileId) throw new Error("No guest profile in this browser.");
      return save ? api.saveEvent(profileId, event.id) : api.unsaveEvent(profileId, event.id);
    },
    onMutate: async ({ event, save }) => {
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<SavedResponse>(key);
      if (previous) {
        const events = save
          ? previous.events.some((e) => e.id === event.id)
            ? previous.events
            : [...previous.events, event]
          : previous.events.filter((e) => e.id !== event.id);
        queryClient.setQueryData<SavedResponse>(key, { total: events.length, events });
      }
      return { previous };
    },
    onError: (error, { save }, context) => {
      if (context?.previous) queryClient.setQueryData(key, context.previous);
      toast.error(save ? "Could not save this event" : "Could not remove this event", {
        description: errorMessage(error),
      });
    },
    onSuccess: (_data, { event, save }) => {
      toast.success(save ? "Saved" : "Removed from saved", { description: event.name });
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: key });
      if (profileId) void queryClient.invalidateQueries({ queryKey: ["reminders", profileId] });
    },
  });

  return {
    query,
    savedIds,
    isSaved: (eventId: string) => savedIds.has(eventId),
    toggle: (event: HackEvent) => toggle.mutate({ event, save: !savedIds.has(event.id) }),
    pendingId: toggle.isPending ? (toggle.variables?.event.id ?? null) : null,
  };
}
