import { Link, createFileRoute, useHydrated, useNavigate } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";
import { useEffect } from "react";

import { RadarMark, Wordmark } from "@/components/brand";
import { Button } from "@/components/ui/button";
import { useProfileId } from "@/lib/storage";

// The home route ships no og:image, so serve-time hosting can inject the project's social preview.
export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "HackRadar — hackathons that fit you" },
      {
        name: "description",
        content:
          "HackRadar searches live hackathon sources and ranks events against your skills, portfolio and eligibility.",
      },
      { property: "og:title", content: "HackRadar — hackathons that fit you" },
      {
        property: "og:description",
        content:
          "HackRadar searches live hackathon sources and ranks events against your skills, portfolio and eligibility.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

function Index() {
  const hydrated = useHydrated();
  const profileId = useProfileId();
  const navigate = useNavigate();

  // A returning student goes straight to discovery.
  useEffect(() => {
    if (hydrated && profileId) void navigate({ to: "/discover", replace: true });
  }, [hydrated, profileId, navigate]);

  return (
    <div className="dot-grid relative flex min-h-dvh flex-col bg-background">
      <div
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_50%_at_50%_0%,oklch(0.66_0.18_285/12%),transparent)]"
        aria-hidden
      />
      <header className="relative mx-auto flex h-16 w-full max-w-5xl items-center gap-2.5 px-6">
        <RadarMark />
        <Wordmark />
      </header>
      <main className="relative mx-auto flex w-full max-w-5xl flex-1 flex-col justify-center px-6 pb-24">
        <p className="eyebrow">Hackathon discovery for students</p>
        <h1 className="mt-4 max-w-3xl text-[40px] leading-[1.05] font-semibold tracking-[-0.035em] text-balance sm:text-[64px]">
          Find the hackathons that{" "}
          <span className="accent-serif text-brand-text">actually fit</span> you.
        </h1>
        <p className="mt-6 max-w-xl text-base leading-relaxed text-muted-foreground sm:text-lg">
          Tell HackRadar what you study and what you have built. It searches live sources, checks
          eligibility and explains every match, with nothing made up.
        </p>
        <div className="mt-9 flex flex-wrap items-center gap-3">
          <Button asChild size="lg" className="h-11 px-6">
            <Link to="/onboarding">
              Create a guest profile <ArrowRight />
            </Link>
          </Button>
          <span className="text-sm text-subtle">No password. About a minute.</span>
        </div>
      </main>
    </div>
  );
}
