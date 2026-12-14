// Types written from the kit's openapi.json and the backend's actual JSON responses.
// The backend is the source of truth: do not add fields it does not return.

export type PreferredMode = "online" | "offline" | "hybrid" | "any";
export type PortfolioKind = "project" | "skill" | "achievement" | "experience";

export interface ProfileInput {
  name: string;
  institution: string;
  degree: string;
  branch: string;
  year: number;
  team_size: number;
  interests: string[];
  skills: string[];
  preferred_mode: PreferredMode;
  preferred_location: string;
}

export interface Profile extends ProfileInput {
  id: string;
  created_at: string | null;
}

export interface PortfolioEntryInput {
  kind: PortfolioKind;
  title: string;
  description: string;
  technologies: string[];
  confirmed: boolean;
}

export interface PortfolioEntry extends PortfolioEntryInput {
  id: string;
}

export interface ProfileWithPortfolio {
  profile: Profile;
  portfolio: PortfolioEntry[];
}

export interface PortfolioCandidatesResponse {
  filename?: string;
  url?: string;
  characters_extracted: number;
  candidates: PortfolioEntryInput[];
  message: string;
}

export interface PortfolioConfirmResponse {
  saved_count: number;
  entries: PortfolioEntry[];
}

export interface HealthResponse {
  status: string;
  service: string;
  tinyfish_configured: boolean;
  version: string;
}

export interface PublicConfig {
  app_name: string;
  timezone: string;
  default_window_days: number;
  tinyfish_key_configured: boolean;
  features: Record<string, boolean>;
}

export interface SearchJobCreated {
  job_id: string;
  status: string;
  progress_url: string;
  results_url: string;
}

export interface SearchJobStatus {
  job_id: string;
  profile_id: string;
  status: string; // queued | running | completed | failed
  window_days: number;
  error: string | null;
  created_at: string | null;
  completed_at: string | null;
}

export interface EventSource_ {
  name: string;
  url: string;
}

export interface HackEvent {
  id: string;
  job_id: string;
  name: string;
  organiser: string;
  event_type: string;
  description: string;
  start_date: string | null;
  end_date: string | null;
  registration_deadline: string | null;
  mode: string;
  venue: string;
  region: string;
  eligibility_text: string;
  eligibility_label: string;
  eligibility_reason: string;
  team_size: string;
  fee: string;
  prize_pool: string;
  themes: string[];
  event_url: string;
  registration_url: string | null;
  sources: EventSource_[];
  retrieved_at: string | null;
  verified_at: string | null;
  status: string;
  score: number;
  score_breakdown: Record<string, number>;
  reasons: string[];
  google_calendar_url?: string;
}

export interface SourceFailure {
  source: string;
  error: string;
}

export interface SearchResults {
  job_id: string;
  status: string;
  total: number;
  recommended: HackEvent[];
  all_events: HackEvent[];
  source_failures: SourceFailure[];
}

export interface SavedResponse {
  total: number;
  events: HackEvent[];
}

export interface Reminder {
  event_id: string;
  event_name: string;
  deadline: string;
  days_remaining: number;
  registration_url: string | null;
  message: string;
}

export interface RemindersResponse {
  timezone: string;
  reminders: Reminder[];
  web_push_enabled: boolean;
  note: string;
}

// One message on the search progress stream. The terminal `stream_end` marker carries only `type`.
export interface ProgressMessage {
  id?: number;
  type: string;
  message?: string;
  data?: Record<string, unknown>;
  created_at?: string | null;
}
