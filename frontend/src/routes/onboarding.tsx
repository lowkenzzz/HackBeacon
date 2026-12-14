import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { ArrowLeft, ArrowRight, Check, Loader, ShieldAlert } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";

import { ErrorState } from "@/components/atoms";
import { RadarMark, Wordmark } from "@/components/brand";
import {
  DEFAULT_PROFILE,
  IdentityFields,
  InterestFields,
  PreferenceFields,
  StudyFields,
  cleanProfile,
} from "@/components/profile-fields";
import { Button } from "@/components/ui/button";
import { api, queryKeys } from "@/lib/api";
import { setProfileId, useProfileId } from "@/lib/storage";
import type { ProfileInput } from "@/lib/types";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/onboarding")({
  head: () => ({
    meta: [
      { title: "Set up your guest profile — HackRadar" },
      {
        name: "description",
        content: "Create a HackRadar guest profile in four short steps. No password needed.",
      },
      { property: "og:title", content: "Set up your guest profile — HackRadar" },
      {
        property: "og:description",
        content: "Create a HackRadar guest profile in four short steps. No password needed.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Onboarding,
});

const STEPS = [
  { key: "you", title: "About you", lead: "Who is searching?" },
  { key: "studies", title: "Your studies", lead: "What are you studying?" },
  { key: "focus", title: "Interests and skills", lead: "What do you want to build?" },
  { key: "prefs", title: "Preferences", lead: "How do you like to take part?" },
] as const;

function PassRow({
  label,
  children,
  filled,
}: {
  label: string;
  children: React.ReactNode;
  filled: boolean;
}) {
  return (
    <div className="grid grid-cols-[88px_minmax(0,1fr)] gap-3 py-2.5">
      <dt className="eyebrow pt-0.5">{label}</dt>
      <dd
        className={cn(
          "min-w-0 text-[13px] break-words",
          filled ? "text-foreground" : "text-subtle",
        )}
      >
        {children}
      </dd>
    </div>
  );
}

/** A live summary of what will be sent to the backend. */
function ProfilePass({ value }: { value: ProfileInput }) {
  const tags = (items: string[]) =>
    items.length ? (
      <span className="flex flex-wrap gap-1">
        {items.map((item) => (
          <span
            key={item}
            className="rounded border border-border bg-surface-2 px-1.5 py-px text-xs text-muted-foreground"
          >
            {item}
          </span>
        ))}
      </span>
    ) : (
      "None added yet"
    );
  return (
    <div className="panel relative overflow-hidden shadow-raised">
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-px bg-linear-to-r from-transparent via-brand/60 to-transparent"
        aria-hidden
      />
      <div className="flex items-center justify-between border-b border-border px-5 py-3.5">
        <span className="eyebrow">Guest profile</span>
        <span className="data text-[11px] text-subtle">not yet created</span>
      </div>
      <div className="px-5 pt-5 pb-2">
        <p className="text-xl font-semibold tracking-tight">{value.name.trim() || "Your name"}</p>
        <p className="mt-0.5 text-sm text-muted-foreground">
          {value.institution.trim() || "Institution"}
        </p>
      </div>
      <dl className="divide-y divide-border px-5 pb-3">
        <PassRow label="Studies" filled>
          {value.degree || "Degree"} · {value.branch || "Branch"} · Year {value.year}
        </PassRow>
        <PassRow label="Interests" filled={value.interests.length > 0}>
          {tags(value.interests)}
        </PassRow>
        <PassRow label="Skills" filled={value.skills.length > 0}>
          {tags(value.skills)}
        </PassRow>
        <PassRow label="Team" filled>
          {value.team_size} {value.team_size === 1 ? "person" : "people"}
        </PassRow>
        <PassRow label="Mode" filled>
          <span className="capitalize">{value.preferred_mode}</span> ·{" "}
          {value.preferred_location || "Location"}
        </PassRow>
      </dl>
    </div>
  );
}

function Onboarding() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const existingId = useProfileId();
  const [step, setStep] = useState(0);
  const [direction, setDirection] = useState(1);
  const [value, setValue] = useState<ProfileInput>(DEFAULT_PROFILE);
  const patch = (p: Partial<ProfileInput>) => setValue((v) => ({ ...v, ...p }));

  const create = useMutation({
    mutationFn: () => api.createProfile(cleanProfile(value)),
    onSuccess: (profile) => {
      queryClient.setQueryData(queryKeys.profile(profile.id), { profile, portfolio: [] });
      setProfileId(profile.id);
      void navigate({ to: "/portfolio" });
    },
  });

  const current = STEPS[step] ?? STEPS[0];
  const last = step === STEPS.length - 1;
  const canContinue = step !== 0 || value.name.trim().length > 0;

  const go = (next: number) => {
    setDirection(next > step ? 1 : -1);
    setStep(next);
  };

  const onSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!canContinue || create.isPending) return;
    if (last) create.mutate();
    else go(step + 1);
  };

  return (
    <div className="relative flex min-h-dvh flex-col bg-background">
      <div
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(50%_40%_at_80%_0%,oklch(0.66_0.18_285/9%),transparent)]"
        aria-hidden
      />
      <header className="relative mx-auto flex h-16 w-full max-w-6xl items-center justify-between px-5 sm:px-8">
        <Link to="/" className="flex items-center gap-2.5 rounded-md">
          <RadarMark />
          <Wordmark />
        </Link>
        {existingId ? (
          <Button asChild variant="ghost" size="sm">
            <Link to="/discover">Back to my profile</Link>
          </Button>
        ) : null}
      </header>

      <main className="relative mx-auto grid w-full max-w-6xl flex-1 items-start gap-12 px-5 pt-6 pb-16 sm:px-8 lg:grid-cols-[minmax(0,1fr)_380px] lg:gap-20 lg:pt-14">
        <form onSubmit={onSubmit} className="min-w-0" noValidate>
          <ol className="flex items-center gap-2" aria-label="Progress">
            {STEPS.map((s, i) => {
              const done = i < step;
              const active = i === step;
              return (
                <li key={s.key} className="flex flex-1 flex-col gap-2">
                  <button
                    type="button"
                    onClick={() => (i < step ? go(i) : undefined)}
                    disabled={i > step}
                    aria-current={active ? "step" : undefined}
                    aria-label={`Step ${i + 1}: ${s.title}`}
                    className="group block w-full rounded-full py-1 disabled:cursor-default"
                  >
                    <span className="block h-[3px] overflow-hidden rounded-full bg-surface-3">
                      <motion.span
                        className="block h-full rounded-full bg-brand"
                        initial={false}
                        animate={{ width: done || active ? "100%" : "0%" }}
                        transition={{ duration: 0.35, ease: [0.2, 0.7, 0.2, 1] }}
                      />
                    </span>
                  </button>
                  <span
                    className={cn(
                      "hidden text-xs sm:block",
                      active ? "text-foreground" : "text-subtle",
                    )}
                  >
                    <span className="data mr-1.5">{String(i + 1).padStart(2, "0")}</span>
                    {s.title}
                  </span>
                </li>
              );
            })}
          </ol>

          <div className="mt-10 sm:mt-12">
            <p className="eyebrow">
              Step {step + 1} of {STEPS.length}
            </p>
            <h1 className="mt-2 text-[30px] leading-tight font-semibold tracking-[-0.025em] sm:text-[38px]">
              {current.lead}
            </h1>
          </div>

          <div className="mt-8 min-h-[300px]">
            <AnimatePresence mode="wait" custom={direction} initial={false}>
              <motion.div
                key={current.key}
                custom={direction}
                initial={{ opacity: 0, x: 16 * direction }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -16 * direction }}
                transition={{ duration: 0.2, ease: "easeOut" }}
                className="max-w-xl"
              >
                {step === 0 ? <IdentityFields value={value} onChange={patch} /> : null}
                {step === 1 ? <StudyFields value={value} onChange={patch} /> : null}
                {step === 2 ? <InterestFields value={value} onChange={patch} /> : null}
                {step === 3 ? <PreferenceFields value={value} onChange={patch} /> : null}
              </motion.div>
            </AnimatePresence>
          </div>

          {create.error ? <ErrorState error={create.error} className="mt-6 max-w-xl" /> : null}

          <div className="mt-8 flex max-w-xl items-center gap-3">
            {step > 0 ? (
              <Button type="button" variant="outline" className="h-10" onClick={() => go(step - 1)}>
                <ArrowLeft /> Back
              </Button>
            ) : null}
            <Button type="submit" className="h-10 px-5" disabled={!canContinue || create.isPending}>
              {last ? (
                create.isPending ? (
                  <>
                    <Loader className="animate-spin" /> Creating profile
                  </>
                ) : (
                  <>
                    <Check /> Create guest profile
                  </>
                )
              ) : (
                <>
                  Continue <ArrowRight />
                </>
              )}
            </Button>
            {step === 0 && !canContinue ? (
              <span className="text-xs text-subtle">Add your name to continue.</span>
            ) : null}
          </div>

          <p className="mt-10 flex max-w-xl gap-2.5 rounded-lg border border-border bg-card/60 p-3.5 text-xs leading-relaxed text-muted-foreground">
            <ShieldAlert className="mt-0.5 size-3.5 shrink-0 text-warning" aria-hidden />
            <span>
              This is a local guest profile, not a secure account. There is no password: HackRadar
              keeps only a profile ID in this browser, and anyone with that ID could open the
              profile. Leave out anything sensitive.
            </span>
          </p>
        </form>

        <aside className="hidden lg:sticky lg:top-14 lg:block" aria-label="Profile preview">
          <ProfilePass value={value} />
          <p className="mt-4 px-1 text-xs leading-relaxed text-subtle">
            Exactly these details are sent to the HackRadar backend when you finish. You can change
            them later.
          </p>
        </aside>
      </main>
    </div>
  );
}
