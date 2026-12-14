import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, createFileRoute } from "@tanstack/react-router";
import {
  Download,
  FolderGit2,
  Loader,
  Radar,
  Search,
  SearchX,
  SlidersHorizontal,
  TriangleAlert,
  X,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useMemo, useState } from "react";

import { EmptyState, ErrorState, Field, PageHeader, SkeletonCard } from "@/components/atoms";
import { EventCard } from "@/components/event/event-card";
import { INTEREST_SUGGESTIONS } from "@/components/profile-fields";
import { SearchTimeline } from "@/components/search/search-timeline";
import { TagInput } from "@/components/tag-input";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Slider } from "@/components/ui/slider";
import { useBackendConfig, useProfile } from "@/hooks/use-profile";
import { useSaved } from "@/hooks/use-saved";
import { useSearchStream } from "@/hooks/use-search-stream";
import { api, downloads, queryKeys } from "@/lib/api";
import { filterAndSort, type DiscoverSearch } from "@/lib/results-filter";
import { parseStoredJob, setLastJob, useLastJobRaw } from "@/lib/storage";
import type { SearchResults } from "@/lib/types";
import { cn } from "@/lib/utils";

const text = (value: unknown): string | undefined =>
  typeof value === "string" && value ? value.slice(0, 80) : undefined;

export const Route = createFileRoute("/_app/discover")({
  validateSearch: (search: Record<string, unknown>): DiscoverSearch => {
    const out: DiscoverSearch = {};
    if (search["view"] === "all") out.view = "all";
    if (search["sort"] === "deadline") out.sort = "deadline";
    const elig = text(search["elig"]);
    const mode = text(search["mode"]);
    const status = text(search["status"]);
    const q = text(search["q"]);
    if (elig) out.elig = elig;
    if (mode) out.mode = mode;
    if (status) out.status = status;
    if (q) out.q = q;
    return out;
  },
  head: () => ({
    meta: [
      { title: "Discover — HackRadar" },
      {
        name: "description",
        content:
          "Run a live hackathon search and see events ranked for your profile, with every match explained.",
      },
      { property: "og:title", content: "Discover — HackRadar" },
      {
        property: "og:description",
        content:
          "Run a live hackathon search and see events ranked for your profile, with every match explained.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: DiscoverPage,
});

const WINDOW_PRESETS = [14, 30, 60, 90, 120];
const MIN_WINDOW = 1;
const MAX_WINDOW = 120;

function Composer({
  onStart,
  starting,
  error,
  onCancel,
}: {
  onStart: (body: { window_days: number; interests: string[] }) => void;
  starting: boolean;
  error: unknown;
  onCancel?: () => void;
}) {
  const { data } = useProfile();
  const config = useBackendConfig();
  const profile = data?.profile;
  const portfolioCount = data?.portfolio.length ?? 0;
  const [windowDays, setWindowDays] = useState<number | null>(null);
  const [interests, setInterests] = useState<string[] | null>(null);

  const days = windowDays ?? config.data?.default_window_days ?? 60;
  const tags = interests ?? profile?.interests ?? [];
  const keyMissing = config.data ? !config.data.tinyfish_key_configured : false;

  return (
    <section className="panel relative overflow-hidden" aria-label="Search preferences">
      <div
        className="dot-grid pointer-events-none absolute inset-0 [mask-image:radial-gradient(70%_90%_at_100%_0%,black,transparent)]"
        aria-hidden
      />
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-px bg-linear-to-r from-transparent via-brand/50 to-transparent"
        aria-hidden
      />
      <div className="relative grid gap-8 p-5 sm:p-7 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-10">
        <div>
          <div className="flex items-baseline justify-between">
            <span className="text-[13px] font-medium">Search window</span>
            <span className="text-xs text-subtle">events in the next</span>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span
              className="data text-[44px] leading-none font-medium tracking-tight"
              data-testid="window-days"
            >
              {days}
            </span>
            <span className="text-sm text-muted-foreground">days</span>
          </div>
          <Slider
            className="mt-5"
            min={MIN_WINDOW}
            max={MAX_WINDOW}
            step={1}
            value={[days]}
            onValueChange={(v) => setWindowDays(v[0] ?? days)}
            aria-label="Search window in days"
          />
          <div className="mt-4 flex flex-wrap gap-1.5">
            {WINDOW_PRESETS.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setWindowDays(preset)}
                className={cn(
                  "data h-7 rounded-md border px-2.5 text-xs transition-colors",
                  preset === days
                    ? "border-brand/40 bg-brand-soft text-brand-text"
                    : "border-border text-muted-foreground hover:border-border-strong hover:text-foreground",
                )}
              >
                {preset}d
              </button>
            ))}
          </div>
        </div>

        <div>
          <Field
            label="Interests for this search"
            htmlFor="search-interests"
            hint="Starts from your profile. Changes here apply to this search only."
          >
            <TagInput
              id="search-interests"
              value={tags}
              onChange={setInterests}
              placeholder="Add an interest"
              suggestions={INTEREST_SUGGESTIONS.slice(0, 7)}
            />
          </Field>
        </div>
      </div>

      <div className="relative flex flex-col gap-4 border-t border-border bg-surface-2/40 px-5 py-4 sm:flex-row sm:items-center sm:px-7">
        <p className="min-w-0 flex-1 text-xs leading-relaxed text-muted-foreground">
          {profile ? (
            <>
              Matching for <span className="text-foreground">{profile.name}</span>,{" "}
              {profile.institution}, year {profile.year}, team of {profile.team_size},{" "}
              {profile.preferred_mode === "any" ? "any mode" : profile.preferred_mode},{" "}
              {profile.preferred_location}.{" "}
              <Link to="/profile" className="text-brand-text underline-offset-4 hover:underline">
                Edit profile
              </Link>
              {portfolioCount === 0 ? (
                <>
                  {" · "}
                  <Link
                    to="/portfolio"
                    className="inline-flex items-center gap-1 text-brand-text underline-offset-4 hover:underline"
                  >
                    <FolderGit2 className="size-3" aria-hidden /> Add portfolio entries
                  </Link>
                </>
              ) : (
                <>
                  {" "}
                  · {portfolioCount} portfolio {portfolioCount === 1 ? "entry" : "entries"}{" "}
                  confirmed.
                </>
              )}
            </>
          ) : (
            "Loading your profile…"
          )}
        </p>
        <div className="flex shrink-0 items-center gap-2">
          {onCancel ? (
            <Button variant="ghost" onClick={onCancel}>
              Cancel
            </Button>
          ) : null}
          <Button
            className="h-10 px-5"
            disabled={starting}
            onClick={() => onStart({ window_days: days, interests: tags })}
          >
            {starting ? <Loader className="animate-spin" /> : <Radar />} Start live search
          </Button>
        </div>
      </div>

      {keyMissing ? (
        <p className="relative flex gap-2 border-t border-warning/20 bg-warning-soft px-5 py-3 text-xs leading-relaxed text-warning sm:px-7">
          <TriangleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden />
          The backend reports that its live search key is not configured, so a search will stop with
          an error. Add the key to the backend's .env file and restart it.
        </p>
      ) : null}
      {error ? <ErrorState error={error} className="relative m-4 sm:m-5" /> : null}
    </section>
  );
}

const ANY = "any";

function FilterSelect({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string | undefined;
  onChange: (value: string | undefined) => void;
  options: { value: string; label: string }[];
}) {
  return (
    <Select value={value ?? ANY} onValueChange={(v) => onChange(v === ANY ? undefined : v)}>
      <SelectTrigger
        aria-label={label}
        className={cn(
          "h-8 w-auto gap-2 border-border bg-transparent text-xs",
          value ? "border-brand/40 text-brand-text" : "text-muted-foreground",
        )}
      >
        <span className="text-subtle">{label}</span>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={ANY}>Any</SelectItem>
        {options.map((option) => (
          <SelectItem key={option.value} value={option.value}>
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

const ELIGIBILITY_OPTIONS = [
  { value: "eligible", label: "Eligible" },
  { value: "likely", label: "Likely eligible" },
  { value: "unclear", label: "Unclear" },
  { value: "not", label: "Not eligible" },
];
const MODE_OPTIONS = [
  { value: "online", label: "Online" },
  { value: "offline", label: "Offline" },
  { value: "hybrid", label: "Hybrid" },
  { value: "unknown", label: "Not stated" },
];
const STATUS_OPTIONS = [
  { value: "open", label: "Open" },
  { value: "unverified", label: "Unverified" },
  { value: "closed", label: "Closed" },
  { value: "cancelled", label: "Cancelled" },
];

function Results({ results, jobId }: { results: SearchResults; jobId: string }) {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const { profileId } = useProfile();
  const saved = useSaved(profileId);
  const [showFailures, setShowFailures] = useState(false);

  const update = (patch: Partial<Record<keyof DiscoverSearch, string | undefined>>) =>
    void navigate({
      to: ".",
      replace: true,
      resetScroll: false,
      search: (prev) => {
        const merged: Record<string, string | undefined> = { ...prev, ...patch };
        const next: Record<string, string> = {};
        for (const [key, value] of Object.entries(merged)) if (value) next[key] = value;
        return next as DiscoverSearch;
      },
    });

  const view = search.view === "all" ? "all" : "recommended";
  const pool = view === "all" ? results.all_events : results.recommended;
  const shown = useMemo(() => filterAndSort(pool, search), [pool, search]);
  const filtersOn = Boolean(search.elig || search.mode || search.status || search.q);
  const failures = results.source_failures;

  const tabs = [
    { key: "recommended" as const, label: "Recommended", count: results.recommended.length },
    { key: "all" as const, label: "All events", count: results.all_events.length },
  ];

  return (
    <section aria-label="Search results" className="mt-10">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border">
        <div role="tablist" aria-label="Result set" className="flex gap-6">
          {tabs.map((tab) => {
            const active = view === tab.key;
            return (
              <button
                key={tab.key}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() => update({ view: tab.key === "all" ? "all" : undefined })}
                className={cn(
                  "relative flex items-center gap-2 pb-3 text-sm font-medium transition-colors",
                  active ? "text-foreground" : "text-muted-foreground hover:text-foreground",
                )}
              >
                {tab.label}
                <span className="data rounded border border-border bg-surface-2 px-1.5 text-[11px] leading-[18px] text-muted-foreground">
                  {tab.count}
                </span>
                {active ? (
                  <motion.span
                    layoutId="results-tab"
                    className="absolute inset-x-0 -bottom-px h-px bg-brand"
                  />
                ) : null}
              </button>
            );
          })}
        </div>
        <div className="flex items-center gap-1 pb-2">
          <span className="eyebrow mr-1 hidden sm:inline">Export</span>
          <Button asChild variant="ghost" size="sm">
            <a href={downloads.resultsJson(jobId)} target="_blank" rel="noopener noreferrer">
              <Download /> JSON
            </a>
          </Button>
          <Button asChild variant="ghost" size="sm">
            <a href={downloads.resultsCsv(jobId)}>
              <Download /> CSV
            </a>
          </Button>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <div className="relative min-w-40 flex-1 sm:max-w-64">
          <Search
            className="pointer-events-none absolute top-2 left-2.5 size-4 text-subtle"
            aria-hidden
          />
          <Input
            value={search.q ?? ""}
            onChange={(e) => update({ q: e.target.value || undefined })}
            placeholder="Filter by name or theme"
            aria-label="Filter results by name or theme"
            className="h-8 border-border bg-transparent pl-8 text-xs placeholder:text-subtle md:text-xs"
          />
        </div>
        <SlidersHorizontal className="ml-1 hidden size-3.5 text-subtle sm:block" aria-hidden />
        <FilterSelect
          label="Eligibility"
          value={search.elig}
          onChange={(elig) => update({ elig })}
          options={ELIGIBILITY_OPTIONS}
        />
        <FilterSelect
          label="Mode"
          value={search.mode}
          onChange={(mode) => update({ mode })}
          options={MODE_OPTIONS}
        />
        <FilterSelect
          label="Status"
          value={search.status}
          onChange={(status) => update({ status })}
          options={STATUS_OPTIONS}
        />
        {filtersOn ? (
          <Button
            variant="ghost"
            size="sm"
            onClick={() =>
              update({ elig: undefined, mode: undefined, status: undefined, q: undefined })
            }
          >
            <X /> Clear
          </Button>
        ) : null}
        <div className="ml-auto">
          <Select
            value={search.sort ?? "score"}
            onValueChange={(v) => update({ sort: v === "deadline" ? "deadline" : undefined })}
          >
            <SelectTrigger
              aria-label="Sort results"
              className="h-8 w-auto gap-2 border-border bg-transparent text-xs"
            >
              <span className="text-subtle">Sort</span>
              <SelectValue />
            </SelectTrigger>
            <SelectContent align="end">
              <SelectItem value="score">Best match</SelectItem>
              <SelectItem value="deadline">Deadline soonest</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {failures.length ? (
        <div className="mt-4 rounded-lg border border-warning/25 bg-warning-soft">
          <button
            type="button"
            onClick={() => setShowFailures((v) => !v)}
            aria-expanded={showFailures}
            className="flex w-full items-center gap-2 px-3.5 py-2.5 text-left text-xs text-warning"
          >
            <TriangleAlert className="size-3.5 shrink-0" aria-hidden />
            <span className="flex-1">
              {failures.length} {failures.length === 1 ? "source" : "sources"} could not be searched
              or read, so these results may be incomplete.
            </span>
            <span className="underline-offset-4 hover:underline">
              {showFailures ? "Hide" : "Show"}
            </span>
          </button>
          {showFailures ? (
            <ul className="space-y-1.5 border-t border-warning/20 px-3.5 py-3">
              {failures.map((failure, i) => (
                <li
                  key={`${failure.source}-${i}`}
                  className="data text-[11px] leading-relaxed break-words text-muted-foreground"
                >
                  <span className="text-foreground">{failure.source}</span> — {failure.error}
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}

      {results.total > 0 && results.total < 15 ? (
        <p className="mt-4 text-xs leading-relaxed text-subtle">
          This live search returned {results.total} distinct{" "}
          {results.total === 1 ? "event" : "events"}. The list shows only what the sources published
          and the backend could read; nothing is added to fill it.
        </p>
      ) : null}

      <div className="mt-5">
        {results.total === 0 ? (
          <EmptyState
            icon={SearchX}
            title={
              results.status === "failed"
                ? "The search did not finish"
                : "The search found no events"
            }
          >
            {results.status === "failed"
              ? "The backend reported a failure, so there are no results for this search. The activity above shows what happened."
              : "The backend completed the search but returned no events for this window. Try a longer window or different interests."}
          </EmptyState>
        ) : shown.length === 0 ? (
          <EmptyState
            icon={SearchX}
            title={
              filtersOn
                ? "No events match these filters"
                : view === "recommended"
                  ? "No recommended events"
                  : "No events"
            }
          >
            {filtersOn
              ? "Clear a filter to see more."
              : "Every event found was closed, cancelled or marked not eligible for your profile. They are listed under All events."}
          </EmptyState>
        ) : (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <AnimatePresence mode="popLayout" initial={false}>
              {shown.map((event, index) => (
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
      </div>
    </section>
  );
}

function DiscoverPage() {
  const { profileId } = useProfile();
  const queryClient = useQueryClient();
  const jobRaw = useLastJobRaw();
  const job = useMemo(() => parseStoredJob(jobRaw), [jobRaw]);
  const [composing, setComposing] = useState(false);
  const stream = useSearchStream(job);

  const start = useMutation({
    mutationFn: (body: { window_days: number; interests: string[] }) =>
      api.createSearchJob(profileId ?? "", body),
    onSuccess: (created) => {
      queryClient.removeQueries({ queryKey: queryKeys.results(created.job_id) });
      setLastJob({
        jobId: created.job_id,
        progressUrl: created.progress_url,
        resultsUrl: created.results_url,
      });
      setComposing(false);
    },
  });

  const results = useQuery({
    queryKey: queryKeys.results(job?.jobId ?? "none"),
    queryFn: () => api.getResults(job?.resultsUrl ?? ""),
    enabled: Boolean(job) && stream.finished,
    retry: false,
  });

  // A stored job the backend no longer knows (database reset) is dropped so the composer returns.
  const jobMissing = stream.missing;
  useEffect(() => {
    if (jobMissing) setLastJob(null);
  }, [jobMissing]);

  const showComposer = !job || composing;

  return (
    <>
      <PageHeader
        eyebrow="Discover"
        title="Hackathons that"
        accent="fit you"
        description="A live search across hackathon sources, ranked against your profile and portfolio. Every step and every score is reported by the backend as it happens."
        actions={
          job && !composing ? (
            <Button
              variant="outline"
              onClick={() => setComposing(true)}
              disabled={stream.timeline.outcome === "running" && stream.connection !== "lost"}
            >
              <Radar /> New search
            </Button>
          ) : null
        }
      />

      <AnimatePresence initial={false}>
        {showComposer ? (
          <motion.div
            key="composer"
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.2 }}
            className={job ? "mb-6" : ""}
          >
            <Composer
              onStart={(body) => start.mutate(body)}
              starting={start.isPending}
              error={start.error}
              {...(job ? { onCancel: () => setComposing(false) } : {})}
            />
          </motion.div>
        ) : null}
      </AnimatePresence>

      {job ? (
        <>
          <SearchTimeline
            timeline={stream.timeline}
            connection={stream.connection}
            lostReason={stream.lostReason}
          />
          {stream.finished ? (
            results.isPending ? (
              <div className="mt-10 grid grid-cols-1 gap-4 lg:grid-cols-2">
                <SkeletonCard />
                <SkeletonCard />
              </div>
            ) : results.error ? (
              <ErrorState
                error={results.error}
                onRetry={() => void results.refetch()}
                className="mt-8"
              />
            ) : (
              <Results results={results.data} jobId={job.jobId} />
            )
          ) : null}
        </>
      ) : (
        <div className="mt-8 grid gap-4 sm:grid-cols-3">
          {[
            {
              n: "01",
              t: "Searches live sources",
              d: "The backend queries hackathon listings and college pages when you start. Nothing is preloaded.",
            },
            {
              n: "02",
              t: "Shows its work",
              d: "You watch each source and step as the backend reports it, including the ones that fail.",
            },
            {
              n: "03",
              t: "Explains every match",
              d: "Each event carries its score breakdown and the reason behind its eligibility label.",
            },
          ].map((item) => (
            <div key={item.n} className="rounded-xl border border-border p-5">
              <span className="data text-xs text-brand-text">{item.n}</span>
              <h2 className="mt-3 text-sm font-medium">{item.t}</h2>
              <p className="mt-1.5 text-[13px] leading-relaxed text-muted-foreground">{item.d}</p>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
