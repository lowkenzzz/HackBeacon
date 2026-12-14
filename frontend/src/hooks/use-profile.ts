import { useQuery } from "@tanstack/react-query";

import { ApiError, api, queryKeys } from "@/lib/api";
import { useProfileId } from "@/lib/storage";

/** The guest profile and its portfolio, loaded from the backend by the ID kept in this browser. */
export function useProfile() {
  const profileId = useProfileId();
  const query = useQuery({
    queryKey: queryKeys.profile(profileId ?? "none"),
    queryFn: () => api.getProfile(profileId ?? ""),
    enabled: Boolean(profileId),
    staleTime: 30_000,
    retry: (count, error) => !(error instanceof ApiError && error.kind === "http") && count < 1,
  });
  return { profileId, ...query };
}

export function useBackendHealth() {
  return useQuery({
    queryKey: queryKeys.health,
    queryFn: api.health,
    refetchInterval: 20_000,
    retry: false,
    staleTime: 10_000,
  });
}

export function useBackendConfig() {
  return useQuery({
    queryKey: queryKeys.config,
    queryFn: api.config,
    staleTime: 60_000,
    retry: false,
  });
}
