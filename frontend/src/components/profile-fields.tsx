import { Minus, Plus } from "lucide-react";

import { Field } from "@/components/atoms";
import { TagInput } from "@/components/tag-input";
import { Input } from "@/components/ui/input";
import type { PreferredMode, ProfileInput } from "@/lib/types";
import { cn } from "@/lib/utils";

// Defaults mirror the backend's ProfileCreate schema.
export const DEFAULT_PROFILE: ProfileInput = {
  name: "",
  institution: "VIT Vellore",
  degree: "B.Tech",
  branch: "Computer Science",
  year: 2,
  team_size: 1,
  interests: [],
  skills: [],
  preferred_mode: "any",
  preferred_location: "India",
};

export const INTEREST_SUGGESTIONS = [
  "AI",
  "Machine Learning",
  "Web Development",
  "Cybersecurity",
  "Web3",
  "IoT",
  "Robotics",
  "Fintech",
  "Design",
  "Cloud",
  "Open Source",
];
const SKILL_SUGGESTIONS = [
  "Python",
  "React",
  "TypeScript",
  "FastAPI",
  "Node.js",
  "Java",
  "C++",
  "Flutter",
  "SQL",
  "TensorFlow",
];

const MODES: { value: PreferredMode; label: string }[] = [
  { value: "any", label: "Any" },
  { value: "online", label: "Online" },
  { value: "offline", label: "Offline" },
  { value: "hybrid", label: "Hybrid" },
];

export const inputClass =
  "h-10 border-input bg-background/40 text-sm focus-visible:border-brand/60 placeholder:text-subtle";

type Patch = (patch: Partial<ProfileInput>) => void;
interface GroupProps {
  value: ProfileInput;
  onChange: Patch;
}

export function Segmented<T extends string | number>({
  options,
  value,
  onChange,
  label,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  label: string;
}) {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className="inline-flex max-w-full flex-wrap gap-1 rounded-lg border border-border bg-background/40 p-1"
    >
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={String(option.value)}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(option.value)}
            className={cn(
              "h-8 min-w-9 rounded-md px-3 text-[13px] font-medium transition-colors",
              active
                ? "bg-surface-3 text-foreground shadow-[inset_0_1px_0_0_oklch(1_0_0/6%)] ring-1 ring-border-strong"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

function Stepper({
  value,
  min,
  max,
  onChange,
  label,
}: {
  value: number;
  min: number;
  max: number;
  onChange: (v: number) => void;
  label: string;
}) {
  const button =
    "flex size-10 items-center justify-center text-muted-foreground transition-colors hover:bg-surface-2 hover:text-foreground disabled:opacity-40 disabled:hover:bg-transparent";
  return (
    <div
      className="inline-flex items-center overflow-hidden rounded-md border border-input bg-background/40"
      role="group"
      aria-label={label}
    >
      <button
        type="button"
        className={button}
        onClick={() => onChange(Math.max(min, value - 1))}
        disabled={value <= min}
        aria-label={`Decrease ${label}`}
      >
        <Minus className="size-3.5" aria-hidden />
      </button>
      <span
        className="data w-12 border-x border-border text-center text-sm leading-10"
        aria-live="polite"
      >
        {value}
      </span>
      <button
        type="button"
        className={button}
        onClick={() => onChange(Math.min(max, value + 1))}
        disabled={value >= max}
        aria-label={`Increase ${label}`}
      >
        <Plus className="size-3.5" aria-hidden />
      </button>
    </div>
  );
}

export function IdentityFields({ value, onChange }: GroupProps) {
  return (
    <div className="grid gap-5">
      <Field label="Your name" htmlFor="pf-name">
        <Input
          id="pf-name"
          className={inputClass}
          value={value.name}
          maxLength={120}
          autoComplete="name"
          placeholder="e.g. Ananya Rao"
          onChange={(e) => onChange({ name: e.target.value })}
        />
      </Field>
      <Field
        label="Institution"
        htmlFor="pf-institution"
        hint="Used to check events restricted to one college."
      >
        <Input
          id="pf-institution"
          className={inputClass}
          value={value.institution}
          maxLength={160}
          onChange={(e) => onChange({ institution: e.target.value })}
        />
      </Field>
    </div>
  );
}

const YEARS = [1, 2, 3, 4].map((y) => ({ value: y, label: String(y) }));

export function StudyFields({ value, onChange }: GroupProps) {
  return (
    <div className="grid gap-5 sm:grid-cols-2">
      <Field label="Degree" htmlFor="pf-degree">
        <Input
          id="pf-degree"
          className={inputClass}
          value={value.degree}
          maxLength={80}
          onChange={(e) => onChange({ degree: e.target.value })}
        />
      </Field>
      <Field label="Branch" htmlFor="pf-branch">
        <Input
          id="pf-branch"
          className={inputClass}
          value={value.branch}
          maxLength={120}
          onChange={(e) => onChange({ branch: e.target.value })}
        />
      </Field>
      <Field
        label="Year of study"
        className="sm:col-span-2"
        hint="Some events are open only to particular years."
      >
        <Segmented
          options={YEARS}
          value={value.year}
          onChange={(year) => onChange({ year })}
          label="Year of study"
        />
      </Field>
    </div>
  );
}

export function InterestFields({ value, onChange }: GroupProps) {
  return (
    <div className="grid gap-6">
      <Field
        label="Interests"
        htmlFor="pf-interests"
        hint="Press Enter or comma to add. These steer the search and the match score."
      >
        <TagInput
          id="pf-interests"
          value={value.interests}
          onChange={(interests) => onChange({ interests })}
          placeholder="Add an interest"
          suggestions={INTEREST_SUGGESTIONS}
        />
      </Field>
      <Field label="Skills" htmlFor="pf-skills">
        <TagInput
          id="pf-skills"
          value={value.skills}
          onChange={(skills) => onChange({ skills })}
          placeholder="Add a skill"
          suggestions={SKILL_SUGGESTIONS}
        />
      </Field>
    </div>
  );
}

export function PreferenceFields({ value, onChange }: GroupProps) {
  return (
    <div className="grid gap-5 sm:grid-cols-2">
      <Field label="Team size" hint="Including you. Between 1 and 20.">
        <Stepper
          value={value.team_size}
          min={1}
          max={20}
          onChange={(team_size) => onChange({ team_size })}
          label="team size"
        />
      </Field>
      <Field label="Preferred location" htmlFor="pf-location">
        <Input
          id="pf-location"
          className={inputClass}
          value={value.preferred_location}
          maxLength={120}
          onChange={(e) => onChange({ preferred_location: e.target.value })}
        />
      </Field>
      <Field label="Preferred mode" className="sm:col-span-2">
        <Segmented
          options={MODES}
          value={value.preferred_mode}
          onChange={(preferred_mode) => onChange({ preferred_mode })}
          label="Preferred mode"
        />
      </Field>
    </div>
  );
}

/** Trims text fields and falls back to the backend's own defaults for anything left blank. */
export function cleanProfile(value: ProfileInput): ProfileInput {
  const text = (v: string, fallback: string) => v.trim() || fallback;
  return {
    ...value,
    name: text(value.name, "Student"),
    institution: text(value.institution, DEFAULT_PROFILE.institution),
    degree: text(value.degree, DEFAULT_PROFILE.degree),
    branch: text(value.branch, DEFAULT_PROFILE.branch),
    preferred_location: text(value.preferred_location, DEFAULT_PROFILE.preferred_location),
  };
}
