import { Outlet, createFileRoute, useHydrated, useNavigate } from "@tanstack/react-router";
import { UserRoundX } from "lucide-react";
import { useEffect } from "react";

import { AppShell } from "@/components/app-shell";
import { EmptyState, ErrorState } from "@/components/atoms";
import { RadarMark } from "@/components/brand";
import { Button } from "@/components/ui/button";
import { useProfile } from "@/hooks/use-profile";
import { useReminderNotifications } from "@/hooks/use-reminder-notifications";
import { ApiError } from "@/lib/api";
import { clearLocalProfile } from "@/lib/storage";

// Every screen behind the guest profile. Data is loaded in the browser only: the backend runs on
// the student's machine, so the hosting server cannot fetch it during server rendering.
export const Route = createFileRoute("/_app")({
  component: AppLayout,
});

function Splash() {
  return (
    <div
      className="flex min-h-dvh items-center justify-center bg-background"
      role="status"
      aria-label="Loading HackRadar"
    >
      <RadarMark live className="size-9" />
    </div>
  );
}

function AppLayout() {
  const hydrated = useHydrated();
  const navigate = useNavigate();
  const { profileId, error, isPending, refetch } = useProfile();
  useReminderNotifications(profileId);

  useEffect(() => {
    if (hydrated && !profileId) void navigate({ to: "/onboarding", replace: true });
  }, [hydrated, profileId, navigate]);

  if (!hydrated || !profileId) return <Splash />;

  const missing = error instanceof ApiError && error.status === 404;

  return (
    <AppShell>
      {missing ? (
        <EmptyState
          icon={UserRoundX}
          title="This guest profile is no longer on the backend"
          action={
            <Button
              onClick={() => {
                clearLocalProfile();
                void navigate({ to: "/onboarding" });
              }}
            >
              Create a new guest profile
            </Button>
          }
        >
          The profile ID kept in this browser was not found. The backend database may have been
          reset.
        </EmptyState>
      ) : error && isPending === false ? (
        <ErrorState error={error} onRetry={() => void refetch()} />
      ) : (
        <Outlet />
      )}
    </AppShell>
  );
}
