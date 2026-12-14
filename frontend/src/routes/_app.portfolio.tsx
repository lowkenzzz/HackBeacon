import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, createFileRoute } from "@tanstack/react-router";
import {
  ArrowRight,
  Award,
  Briefcase,
  Check,
  FileUp,
  FolderGit2,
  Link2,
  Loader,
  Pencil,
  PenLine,
  Plus,
  Trash2,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useRef, useState } from "react";
import { toast } from "sonner";

import { EmptyState, ErrorState, Field, PageHeader, Pill, SectionTitle } from "@/components/atoms";
import { Segmented, inputClass } from "@/components/profile-fields";
import { TagInput } from "@/components/tag-input";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { api, errorMessage } from "@/lib/api";
import { useProfileId } from "@/lib/storage";
import type { PortfolioCandidatesResponse, PortfolioEntryInput, PortfolioKind } from "@/lib/types";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_app/portfolio")({
  head: () => ({
    meta: [
      { title: "My portfolio — HackRadar" },
      {
        name: "description",
        content:
          "Add projects, skills and achievements so HackRadar can match hackathons to your work.",
      },
      { property: "og:title", content: "My portfolio — HackRadar" },
      {
        property: "og:description",
        content:
          "Add projects, skills and achievements so HackRadar can match hackathons to your work.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: PortfolioPage,
});

const KINDS: { value: PortfolioKind; label: string; icon: LucideIcon }[] = [
  { value: "project", label: "Project", icon: FolderGit2 },
  { value: "skill", label: "Skill", icon: Wrench },
  { value: "achievement", label: "Achievement", icon: Award },
  { value: "experience", label: "Experience", icon: Briefcase },
];

function kindView(kind: string) {
  return (
    KINDS.find((k) => k.value === kind) ?? {
      value: "project" as const,
      label: kind,
      icon: FolderGit2,
    }
  );
}

interface Candidate {
  key: string;
  selected: boolean;
  entry: PortfolioEntryInput;
}

type Method = "upload" | "url" | "manual";
const METHODS: { value: Method; label: string }[] = [
  { value: "upload", label: "Upload resume" },
  { value: "url", label: "Public link" },
  { value: "manual", label: "Add manually" },
];

const BLANK: PortfolioEntryInput = {
  kind: "project",
  title: "",
  description: "",
  technologies: [],
  confirmed: true,
};

function EntryEditor({
  value,
  onChange,
}: {
  value: PortfolioEntryInput;
  onChange: (next: PortfolioEntryInput) => void;
}) {
  return (
    <div className="grid gap-4">
      <Field label="Type">
        <Segmented
          options={KINDS.map((k) => ({ value: k.value, label: k.label }))}
          value={value.kind}
          onChange={(kind) => onChange({ ...value, kind })}
          label="Entry type"
        />
      </Field>
      <Field label="Title">
        <Input
          className={inputClass}
          value={value.title}
          maxLength={180}
          placeholder="e.g. Smart Campus Assistant"
          onChange={(e) => onChange({ ...value, title: e.target.value })}
          aria-label="Title"
        />
      </Field>
      <Field label="Description">
        <Textarea
          className="min-h-20 border-input bg-background/40 text-sm placeholder:text-subtle focus-visible:border-brand/60"
          value={value.description}
          placeholder="What it does and what you did."
          onChange={(e) => onChange({ ...value, description: e.target.value })}
          aria-label="Description"
        />
      </Field>
      <Field label="Technologies">
        <TagInput
          value={value.technologies}
          onChange={(technologies) => onChange({ ...value, technologies })}
          placeholder="Add a technology"
          ariaLabel="Technologies"
        />
      </Field>
    </div>
  );
}

function CandidateRow({
  candidate,
  onChange,
  onRemove,
}: {
  candidate: Candidate;
  onChange: (next: Candidate) => void;
  onRemove: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const kind = kindView(candidate.entry.kind);
  return (
    <motion.li
      layout
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, height: 0 }}
      className="px-4 py-3.5 sm:px-5"
    >
      <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-x-3">
        <Checkbox
          checked={candidate.selected}
          onCheckedChange={(checked) => onChange({ ...candidate, selected: checked === true })}
          className="mt-0.5"
          aria-label={`Use ${candidate.entry.title}`}
        />
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <Pill icon={kind.icon}>{kind.label}</Pill>
            <p className="min-w-0 text-sm font-medium break-words">
              {candidate.entry.title || "Untitled entry"}
            </p>
          </div>
          {candidate.entry.description ? (
            <p className="mt-1.5 text-[13px] leading-relaxed text-muted-foreground">
              {candidate.entry.description}
            </p>
          ) : null}
          {candidate.entry.technologies.length ? (
            <p className="data mt-2 text-[11px] leading-relaxed text-subtle">
              {candidate.entry.technologies.join(" · ")}
            </p>
          ) : null}
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setEditing((v) => !v)}
            aria-expanded={editing}
            aria-label={`Edit ${candidate.entry.title}`}
            className="flex size-7 items-center justify-center rounded-md text-subtle hover:bg-surface-2 hover:text-foreground"
          >
            <Pencil className="size-3.5" aria-hidden />
          </button>
          <button
            type="button"
            onClick={onRemove}
            aria-label={`Discard ${candidate.entry.title}`}
            className="flex size-7 items-center justify-center rounded-md text-subtle hover:bg-danger-soft hover:text-danger"
          >
            <Trash2 className="size-3.5" aria-hidden />
          </button>
        </div>
      </div>
      {editing ? (
        <div className="mt-4 rounded-lg border border-border bg-background/40 p-4">
          <EntryEditor
            value={candidate.entry}
            onChange={(entry) => onChange({ ...candidate, entry })}
          />
        </div>
      ) : null}
    </motion.li>
  );
}

function PortfolioPage() {
  const profileId = useProfileId() ?? "";
  const queryClient = useQueryClient();
  const fileRef = useRef<HTMLInputElement>(null);
  const counter = useRef(0);
  const [method, setMethod] = useState<Method>("upload");
  const [dragging, setDragging] = useState(false);
  const [url, setUrl] = useState("");
  const [manual, setManual] = useState<PortfolioEntryInput>(BLANK);
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [extractNote, setExtractNote] = useState<string | null>(null);

  const portfolioKey = ["portfolio", profileId] as const;
  const portfolio = useQuery({
    queryKey: portfolioKey,
    queryFn: () => api.getPortfolio(profileId),
    enabled: Boolean(profileId),
    retry: false,
  });

  const nextKey = () => {
    counter.current += 1;
    return `c${counter.current}`;
  };

  const onExtracted = (response: PortfolioCandidatesResponse, from: string) => {
    setCandidates((current) => [
      ...current,
      ...response.candidates.map((entry) => ({
        key: nextKey(),
        selected: false,
        entry: { ...entry, confirmed: true },
      })),
    ]);
    setExtractNote(
      response.candidates.length
        ? `${response.candidates.length} candidate ${response.candidates.length === 1 ? "entry" : "entries"} extracted from ${from} (${response.characters_extracted.toLocaleString()} characters read). ${response.message}`
        : `No entries could be extracted from ${from} (${response.characters_extracted.toLocaleString()} characters read). You can add entries manually.`,
    );
  };

  const upload = useMutation({
    mutationFn: (file: File) => api.uploadPortfolio(profileId, file),
    onSuccess: (response, file) => onExtracted(response, response.filename ?? file.name),
  });
  const fromUrl = useMutation({
    mutationFn: (value: string) => api.portfolioFromUrl(profileId, value),
    onSuccess: (response) => {
      onExtracted(response, response.url ?? "the link");
      setUrl("");
    },
  });
  const confirm = useMutation({
    mutationFn: (entries: PortfolioEntryInput[]) => api.confirmPortfolio(profileId, entries),
    onSuccess: (response) => {
      setCandidates((current) => current.filter((c) => !c.selected));
      setExtractNote(null);
      void queryClient.invalidateQueries({ queryKey: portfolioKey });
      void queryClient.invalidateQueries({ queryKey: ["profile", profileId] });
      toast.success(
        `${response.saved_count} ${response.saved_count === 1 ? "entry" : "entries"} added to your portfolio`,
      );
    },
    onError: (e) => toast.error("Could not save the entries", { description: errorMessage(e) }),
  });

  const selected = candidates.filter((c) => c.selected);
  const invalid = selected.some((c) => !c.entry.title.trim());
  const entries = portfolio.data?.entries ?? [];

  const pickFile = (file: File | undefined) => {
    if (file && !upload.isPending) upload.mutate(file);
  };

  const addManual = () => {
    if (!manual.title.trim()) return;
    setCandidates((current) => [
      ...current,
      { key: nextKey(), selected: true, entry: { ...manual, title: manual.title.trim() } },
    ]);
    setManual(BLANK);
  };

  const busyError = method === "upload" ? upload.error : method === "url" ? fromUrl.error : null;

  return (
    <>
      <PageHeader
        eyebrow="My portfolio"
        title="Show what you have"
        accent="built"
        description="Projects, skills and achievements you confirm here count towards each event's match score. Nothing is used until you confirm it."
        actions={
          <Button asChild variant="outline">
            <Link to="/discover">
              Go to Discover <ArrowRight />
            </Link>
          </Button>
        }
      />

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.8fr)]">
        <div className="space-y-6">
          <section className="panel p-5 sm:p-6">
            <Segmented
              options={METHODS}
              value={method}
              onChange={setMethod}
              label="How to add entries"
            />

            <div className="mt-5">
              {method === "upload" ? (
                <div>
                  <input
                    ref={fileRef}
                    type="file"
                    accept=".pdf,.docx,.txt,application/pdf,text/plain,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                    className="sr-only"
                    aria-label="Resume file"
                    onChange={(e) => {
                      pickFile(e.target.files?.[0]);
                      e.target.value = "";
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => fileRef.current?.click()}
                    onDragOver={(e) => {
                      e.preventDefault();
                      setDragging(true);
                    }}
                    onDragLeave={() => setDragging(false)}
                    onDrop={(e) => {
                      e.preventDefault();
                      setDragging(false);
                      pickFile(e.dataTransfer.files[0]);
                    }}
                    disabled={upload.isPending}
                    className={cn(
                      "flex w-full flex-col items-center rounded-xl border border-dashed px-6 py-10 text-center transition-colors",
                      dragging
                        ? "border-brand bg-brand-soft"
                        : "border-border-strong hover:border-brand/50 hover:bg-surface-2/50",
                    )}
                  >
                    <span className="flex size-10 items-center justify-center rounded-lg border border-border bg-surface-2 text-brand-text">
                      {upload.isPending ? (
                        <Loader className="size-[18px] animate-spin" aria-hidden />
                      ) : (
                        <FileUp className="size-[18px]" aria-hidden />
                      )}
                    </span>
                    <span className="mt-4 text-sm font-medium">
                      {upload.isPending
                        ? "Reading your resume on the backend…"
                        : "Drop a resume here, or choose a file"}
                    </span>
                    <span className="mt-1 text-xs text-subtle">
                      PDF, DOCX or TXT. The file is sent to the backend and is not kept in this
                      browser.
                    </span>
                  </button>
                </div>
              ) : null}

              {method === "url" ? (
                <form
                  className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto]"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (url.trim() && !fromUrl.isPending) fromUrl.mutate(url.trim());
                  }}
                >
                  <div className="relative">
                    <Link2
                      className="pointer-events-none absolute top-3 left-3 size-4 text-subtle"
                      aria-hidden
                    />
                    <Input
                      type="url"
                      inputMode="url"
                      required
                      className={cn(inputClass, "pl-9")}
                      value={url}
                      onChange={(e) => setUrl(e.target.value)}
                      placeholder="https://github.com/your-username"
                      aria-label="Public GitHub or portfolio link"
                    />
                  </div>
                  <Button
                    type="submit"
                    className="h-10"
                    disabled={!url.trim() || fromUrl.isPending}
                  >
                    {fromUrl.isPending ? <Loader className="animate-spin" /> : null} Fetch page
                  </Button>
                  <p className="text-xs text-subtle sm:col-span-2">
                    Only public pages work. The backend reads the page through its search provider,
                    so this needs the backend's live search key.
                  </p>
                </form>
              ) : null}

              {method === "manual" ? (
                <div>
                  <EntryEditor value={manual} onChange={setManual} />
                  <Button
                    type="button"
                    variant="secondary"
                    className="mt-5"
                    onClick={addManual}
                    disabled={!manual.title.trim()}
                  >
                    <Plus /> Add to review list
                  </Button>
                </div>
              ) : null}
            </div>

            {busyError ? <ErrorState error={busyError} className="mt-5" /> : null}
          </section>

          <section className="panel overflow-hidden">
            <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3 border-b border-border px-4 py-3.5 sm:px-5">
              <div className="min-w-0">
                <SectionTitle>Review before confirming</SectionTitle>
                <p className="mt-1 text-xs text-subtle">
                  Extracted by matching text and keywords. Check each one; edit anything that reads
                  wrong.
                </p>
              </div>
              {candidates.length ? (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    const all = candidates.every((c) => c.selected);
                    setCandidates((current) => current.map((c) => ({ ...c, selected: !all })));
                  }}
                >
                  {candidates.every((c) => c.selected) ? "Clear selection" : "Select all"}
                </Button>
              ) : null}
            </div>
            {extractNote ? (
              <p className="border-b border-border bg-surface-2/40 px-4 py-2.5 text-xs leading-relaxed text-muted-foreground sm:px-5">
                {extractNote}
              </p>
            ) : null}
            {candidates.length ? (
              <>
                <ul className="divide-y divide-border">
                  <AnimatePresence initial={false}>
                    {candidates.map((candidate) => (
                      <CandidateRow
                        key={candidate.key}
                        candidate={candidate}
                        onChange={(next) =>
                          setCandidates((current) =>
                            current.map((c) => (c.key === next.key ? next : c)),
                          )
                        }
                        onRemove={() =>
                          setCandidates((current) => current.filter((c) => c.key !== candidate.key))
                        }
                      />
                    ))}
                  </AnimatePresence>
                </ul>
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border bg-surface-2/40 px-4 py-3 sm:px-5">
                  <span className="text-xs text-muted-foreground">
                    <span className="data text-foreground">{selected.length}</span> of{" "}
                    {candidates.length} selected
                    {invalid ? (
                      <span className="ml-2 text-warning">Every selected entry needs a title.</span>
                    ) : null}
                  </span>
                  <Button
                    disabled={!selected.length || invalid || confirm.isPending}
                    onClick={() =>
                      confirm.mutate(
                        selected.map((c) => ({
                          ...c.entry,
                          title: c.entry.title.trim(),
                          confirmed: true,
                        })),
                      )
                    }
                  >
                    {confirm.isPending ? <Loader className="animate-spin" /> : <Check />} Confirm
                    selected
                  </Button>
                </div>
              </>
            ) : (
              <p className="px-5 py-10 text-center text-sm text-subtle">
                Nothing to review yet. Upload a resume, fetch a public link or add an entry by hand.
              </p>
            )}
          </section>
        </div>

        <section className="panel overflow-hidden lg:sticky lg:top-8">
          <div className="flex items-center justify-between border-b border-border px-5 py-3.5">
            <SectionTitle>Confirmed portfolio</SectionTitle>
            <span className="data text-xs text-subtle">
              {portfolio.data ? entries.length : "–"}
            </span>
          </div>
          {portfolio.isPending ? (
            <div className="space-y-3 p-5" aria-hidden>
              <div className="skeleton-line h-4 w-2/3" />
              <div className="skeleton-line h-3 w-full" />
              <div className="skeleton-line h-4 w-1/2" />
            </div>
          ) : portfolio.error ? (
            <div className="p-4">
              <ErrorState
                error={portfolio.error}
                onRetry={() => void portfolio.refetch()}
                className="border-0 bg-transparent p-1 shadow-none"
              />
            </div>
          ) : entries.length ? (
            <ul className="divide-y divide-border">
              {entries.map((entry) => {
                const kind = kindView(entry.kind);
                return (
                  <li key={entry.id} className="px-5 py-3.5">
                    <div className="flex items-start gap-2.5">
                      <kind.icon className="mt-0.5 size-3.5 shrink-0 text-brand-text" aria-hidden />
                      <div className="min-w-0">
                        <p className="text-sm font-medium break-words">{entry.title}</p>
                        <p className="eyebrow mt-0.5">{kind.label}</p>
                        {entry.description ? (
                          <p className="mt-1.5 text-[13px] leading-relaxed text-muted-foreground">
                            {entry.description}
                          </p>
                        ) : null}
                        {entry.technologies.length ? (
                          <p className="data mt-1.5 text-[11px] leading-relaxed text-subtle">
                            {entry.technologies.join(" · ")}
                          </p>
                        ) : null}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : (
            <EmptyState
              icon={PenLine}
              title="No confirmed entries yet"
              className="m-4 border-0 py-10"
            >
              You can search without a portfolio, but portfolio relevance will score low until you
              confirm some entries.
            </EmptyState>
          )}
        </section>
      </div>
    </>
  );
}
