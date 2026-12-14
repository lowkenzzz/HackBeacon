// The single client for the HackRadar FastAPI backend. Every call runs in the browser:
// the backend lives on the student's own machine, which the hosting server cannot reach.
import type {
  HackEvent,
  HealthResponse,
  PortfolioCandidatesResponse,
  PortfolioConfirmResponse,
  PortfolioEntry,
  PortfolioEntryInput,
  Profile,
  ProfileInput,
  ProfileWithPortfolio,
  PublicConfig,
  RemindersResponse,
  SavedResponse,
  SearchJobCreated,
  SearchJobStatus,
  SearchResults,
} from "./types";

const DEFAULT_API_BASE = "http://127.0.0.1:8000";

function readBase(): string {
  const raw: unknown = import.meta.env["VITE_API_BASE_URL"];
  const value = typeof raw === "string" && raw.trim() ? raw.trim() : DEFAULT_API_BASE;
  return value.replace(/\/+$/, "");
}

export const API_BASE = readBase();
const V1 = "/api/v1";

export function apiUrl(path: string): string {
  return `${API_BASE}${path.startsWith("/") ? path : `/${path}`}`;
}

export class ApiError extends Error {
  readonly status: number;
  /** "network": the backend could not be reached at all. "http": it answered with an error. */
  readonly kind: "network" | "http";

  constructor(message: string, status: number, kind: "network" | "http") {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.kind = kind;
  }
}

export function isNetworkError(error: unknown): boolean {
  return error instanceof ApiError && error.kind === "network";
}

export function errorMessage(error: unknown): string {
  if (error instanceof Error && error.message) return error.message;
  return "Something went wrong.";
}

/** FastAPI sends `detail` as a string (HTTPException) or a list of validation issues. */
export function parseErrorDetail(body: unknown, status: number): string {
  if (body && typeof body === "object" && "detail" in body) {
    const detail = (body as { detail: unknown }).detail;
    if (typeof detail === "string" && detail) return detail;
    if (Array.isArray(detail)) {
      const parts = detail
        .map((item: unknown) => {
          if (!item || typeof item !== "object") return "";
          const issue = item as { loc?: unknown; msg?: unknown };
          const where = Array.isArray(issue.loc)
            ? issue.loc.filter((x) => x !== "body").join(".")
            : "";
          const msg = typeof issue.msg === "string" ? issue.msg : "";
          return where && msg ? `${where}: ${msg}` : msg;
        })
        .filter(Boolean);
      if (parts.length) return parts.join(" · ");
    }
  }
  return `The backend answered with an error (${status}).`;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(apiUrl(path), init);
  } catch {
    throw new ApiError(`Could not reach the HackRadar backend at ${API_BASE}.`, 0, "network");
  }
  if (!response.ok) {
    let body: unknown = null;
    try {
      body = await response.json();
    } catch {
      body = null;
    }
    throw new ApiError(parseErrorDetail(body, response.status), response.status, "http");
  }
  return (await response.json()) as T;
}

function json(method: string, body: unknown): RequestInit {
  return { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) };
}

const id = encodeURIComponent;

export const api = {
  health: () => request<HealthResponse>("/health"),
  config: () => request<PublicConfig>(`${V1}/config`),

  createProfile: (input: ProfileInput) => request<Profile>(`${V1}/profiles`, json("POST", input)),
  getProfile: (profileId: string) =>
    request<ProfileWithPortfolio>(`${V1}/profiles/${id(profileId)}`),
  updateProfile: (profileId: string, input: ProfileInput) =>
    request<Profile>(`${V1}/profiles/${id(profileId)}`, json("PUT", input)),

  uploadPortfolio: (profileId: string, file: File) => {
    const form = new FormData();
    form.append("file", file);
    return request<PortfolioCandidatesResponse>(
      `${V1}/profiles/${id(profileId)}/portfolio/upload`,
      {
        method: "POST",
        body: form,
      },
    );
  },
  portfolioFromUrl: (profileId: string, url: string) =>
    request<PortfolioCandidatesResponse>(
      `${V1}/profiles/${id(profileId)}/portfolio/url`,
      json("POST", { url }),
    ),
  confirmPortfolio: (profileId: string, entries: PortfolioEntryInput[]) =>
    request<PortfolioConfirmResponse>(
      `${V1}/profiles/${id(profileId)}/portfolio/entries`,
      json("POST", { entries }),
    ),
  getPortfolio: (profileId: string) =>
    request<{ entries: PortfolioEntry[] }>(`${V1}/profiles/${id(profileId)}/portfolio`),

  createSearchJob: (profileId: string, body: { window_days: number; interests: string[] }) =>
    request<SearchJobCreated>(`${V1}/profiles/${id(profileId)}/search-jobs`, json("POST", body)),
  getSearchJob: (jobId: string) => request<SearchJobStatus>(`${V1}/search-jobs/${id(jobId)}`),
  /** `resultsUrl` is the path the backend returned when the job was created. */
  getResults: (resultsUrl: string) => request<SearchResults>(resultsUrl),

  getEvent: (eventId: string) => request<HackEvent>(`${V1}/events/${id(eventId)}`),

  saveEvent: (profileId: string, eventId: string) =>
    request<{ saved: boolean; event_id: string }>(
      `${V1}/profiles/${id(profileId)}/saved/${id(eventId)}`,
      { method: "POST" },
    ),
  unsaveEvent: (profileId: string, eventId: string) =>
    request<{ saved: boolean; event_id: string }>(
      `${V1}/profiles/${id(profileId)}/saved/${id(eventId)}`,
      { method: "DELETE" },
    ),
  getSaved: (profileId: string) => request<SavedResponse>(`${V1}/profiles/${id(profileId)}/saved`),
  getReminders: (profileId: string, days = 14) =>
    request<RemindersResponse>(`${V1}/profiles/${id(profileId)}/reminders?days=${days}`),
};

// Files the backend generates. The browser downloads them straight from the backend.
export const downloads = {
  savedIcs: (profileId: string) => apiUrl(`${V1}/profiles/${id(profileId)}/saved/export.ics`),
  savedCsv: (profileId: string) => apiUrl(`${V1}/profiles/${id(profileId)}/saved/export.csv`),
  resultsJson: (jobId: string) => apiUrl(`${V1}/search-jobs/${id(jobId)}/export.json`),
  resultsCsv: (jobId: string) => apiUrl(`${V1}/search-jobs/${id(jobId)}/export.csv`),
};

export const queryKeys = {
  health: ["health"] as const,
  config: ["config"] as const,
  profile: (profileId: string) => ["profile", profileId] as const,
  results: (jobId: string) => ["results", jobId] as const,
  event: (eventId: string) => ["event", eventId] as const,
  saved: (profileId: string) => ["saved", profileId] as const,
  reminders: (profileId: string, days: number) => ["reminders", profileId, days] as const,
};
