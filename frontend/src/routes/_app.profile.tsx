import { useMutation, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Check, Copy, Loader, LogOut, ShieldAlert } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { ErrorState, PageHeader, Pill, SectionTitle, SkeletonCard } from "@/components/atoms";
import {
  IdentityFields,
  InterestFields,
  PreferenceFields,
  StudyFields,
  cleanProfile,
} from "@/components/profile-fields";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { useBackendConfig, useBackendHealth, useProfile } from "@/hooks/use-profile";
import { API_BASE, api, errorMessage, queryKeys } from "@/lib/api";
import { clearLocalProfile } from "@/lib/storage";
import type { Profile, ProfileInput } from "@/lib/types";

export const Route = createFileRoute("/_app/profile")({
  head: () => ({
    meta: [
      { title: "Profile — HackRadar" },
      {
        name: "description",
        content: "Edit your HackRadar guest profile and check the backend connection.",
      },
      { property: "og:title", content: "Profile — HackRadar" },
      {
        property: "og:description",
        content: "Edit your HackRadar guest profile and check the backend connection.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: ProfilePage,
});

function toInput(profile: Profile): ProfileInput {
  return {
    name: profile.name,
    institution: profile.institution,
    degree: profile.degree,
    branch: profile.branch,
    year: profile.year,
    team_size: profile.team_size,
    interests: profile.interests,
    skills: profile.skills,
    preferred_mode: profile.preferred_mode,
    preferred_location: profile.preferred_location,
  };
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 py-2.5 text-sm">
      <span className="text-muted-foreground">{label}</span>
      <span className="min-w-0 text-right">{children}</span>
    </div>
  );
}

function ConnectionCard() {
  const health = useBackendHealth();
  const config = useBackendConfig();
  const features = config.data?.features ?? {};
  return (
    <section className="panel p-5">
      <SectionTitle>Backend connection</SectionTitle>
      <div className="mt-3 divide-y divide-border">
        <Row label="Address">
          <span className="data text-xs break-all">{API_BASE}</span>
        </Row>
        <Row label="Status">
          {health.isSuccess ? (
            <Pill tone="success">Connected</Pill>
          ) : health.isError ? (
            <Pill tone="danger">Not reachable</Pill>
          ) : (
            <Pill>Checking</Pill>
          )}
        </Row>
        {health.data ? (
          <Row label="Version">
            <span className="data text-xs">{health.data.version}</span>
          </Row>
        ) : null}
        {config.data ? (
          <>
            <Row label="Live search key">
              {config.data.tinyfish_key_configured ? (
                <Pill tone="success">Configured on backend</Pill>
              ) : (
                <Pill tone="warning">Not configured</Pill>
              )}
            </Row>
            <Row label="Timezone">
              <span className="data text-xs">{config.data.timezone}</span>
            </Row>
            {Object.entries(features).map(([key, on]) => (
              <Row key={key} label={key.replace(/_/g, " ")}>
                <span className="data text-xs text-muted-foreground">{on ? "on" : "off"}</span>
              </Row>
            ))}
          </>
        ) : null}
      </div>
      {config.data && !config.data.tinyfish_key_configured ? (
        <p className="mt-3 text-xs leading-relaxed text-subtle">
          The backend reports no TinyFish key, so live discovery cannot run. The key belongs in the
          backend's own .env file, never in this app.
        </p>
      ) : null}
    </section>
  );
}

function ProfilePage() {
  const { profileId, data, isPending, error, refetch } = useProfile();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [value, setValue] = useState<ProfileInput | null>(null);
  const [copied, setCopied] = useState(false);

  const loaded = data?.profile;
  useEffect(() => {
    if (loaded) setValue((current) => current ?? toInput(loaded));
  }, [loaded]);

  const save = useMutation({
    mutationFn: (input: ProfileInput) => api.updateProfile(profileId ?? "", cleanProfile(input)),
    onSuccess: (profile) => {
      setValue(toInput(profile));
      void queryClient.invalidateQueries({ queryKey: queryKeys.profile(profile.id) });
      toast.success("Profile saved", { description: "New searches will use these details." });
    },
    onError: (e) => toast.error("Could not save the profile", { description: errorMessage(e) }),
  });

  const patch = (p: Partial<ProfileInput>) => setValue((v) => (v ? { ...v, ...p } : v));
  const dirty = Boolean(
    loaded && value && JSON.stringify(toInput(loaded)) !== JSON.stringify(value),
  );

  const copyId = async () => {
    if (!profileId) return;
    try {
      await navigator.clipboard.writeText(profileId);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      toast.error("Could not copy the profile ID");
    }
  };

  return (
    <>
      <PageHeader
        eyebrow="Profile"
        title="Your guest"
        accent="profile"
        description="These details shape every search and match score. Changes apply to your next search."
      />

      {isPending ? (
        <SkeletonCard />
      ) : error ? (
        <ErrorState error={error} onRetry={() => void refetch()} />
      ) : value ? (
        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
          <form
            className="panel divide-y divide-border"
            onSubmit={(e) => {
              e.preventDefault();
              if (dirty && !save.isPending) save.mutate(value);
            }}
          >
            <div className="space-y-5 p-5 sm:p-6">
              <SectionTitle>About you</SectionTitle>
              <IdentityFields value={value} onChange={patch} />
            </div>
            <div className="space-y-5 p-5 sm:p-6">
              <SectionTitle>Studies</SectionTitle>
              <StudyFields value={value} onChange={patch} />
            </div>
            <div className="space-y-5 p-5 sm:p-6">
              <SectionTitle>Interests and skills</SectionTitle>
              <InterestFields value={value} onChange={patch} />
            </div>
            <div className="space-y-5 p-5 sm:p-6">
              <SectionTitle>Preferences</SectionTitle>
              <PreferenceFields value={value} onChange={patch} />
            </div>
            <div className="flex items-center justify-end gap-3 p-4 sm:px-6">
              {dirty ? <span className="mr-auto text-xs text-warning">Unsaved changes</span> : null}
              <Button
                type="button"
                variant="ghost"
                disabled={!dirty || save.isPending}
                onClick={() => loaded && setValue(toInput(loaded))}
              >
                Discard
              </Button>
              <Button type="submit" disabled={!dirty || save.isPending}>
                {save.isPending ? <Loader className="animate-spin" /> : <Check />} Save profile
              </Button>
            </div>
          </form>

          <div className="space-y-6">
            <ConnectionCard />
            <section className="panel p-5">
              <SectionTitle>This browser</SectionTitle>
              <p className="mt-3 flex gap-2 text-xs leading-relaxed text-muted-foreground">
                <ShieldAlert className="mt-0.5 size-3.5 shrink-0 text-warning" aria-hidden />A guest
                profile is not a secure account. This browser keeps only the profile ID below;
                anyone with it could open the profile.
              </p>
              <button
                type="button"
                onClick={() => void copyId()}
                className="data mt-3 flex w-full items-center justify-between gap-3 rounded-md border border-border bg-background/50 px-3 py-2 text-left text-[11px] text-muted-foreground transition-colors hover:border-border-strong hover:text-foreground"
                aria-label="Copy profile ID"
              >
                <span className="truncate">{profileId}</span>
                {copied ? (
                  <Check className="size-3.5 shrink-0 text-success" aria-hidden />
                ) : (
                  <Copy className="size-3.5 shrink-0" aria-hidden />
                )}
              </button>
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button variant="outline" size="sm" className="mt-4 w-full">
                    <LogOut /> Forget this profile on this browser
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Forget this guest profile?</AlertDialogTitle>
                    <AlertDialogDescription>
                      This browser will forget the profile ID and your last search. The profile
                      stays on the backend, but without the ID you cannot open it again from here.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Keep profile</AlertDialogCancel>
                    <AlertDialogAction
                      onClick={() => {
                        clearLocalProfile();
                        queryClient.clear();
                        void navigate({ to: "/onboarding" });
                      }}
                    >
                      Forget profile
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            </section>
          </div>
        </div>
      ) : null}
    </>
  );
}
