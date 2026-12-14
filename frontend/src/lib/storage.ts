// Browser storage for HackRadar. Only the guest profile ID, a pointer to the last search job
// and harmless display preferences live here: never resume text, never keys.
import { useSyncExternalStore } from "react";

const KEYS = {
  profileId: "hackradar.profileId",
  lastJob: "hackradar.lastJob",
  sidebarCollapsed: "hackradar.sidebarCollapsed",
  notify: "hackradar.notifyWhileOpen",
} as const;

export interface StoredJob {
  jobId: string;
  progressUrl: string;
  resultsUrl: string;
}

const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  const onStorage = () => listener();
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

function read(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string | null) {
  try {
    if (value === null) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, value);
  } catch {
    // Storage can be unavailable (private mode); the app still works for this session.
  }
  emit();
}

function useStored(key: string): string | null {
  return useSyncExternalStore(
    subscribe,
    () => read(key),
    () => null,
  );
}

export function useProfileId(): string | null {
  return useStored(KEYS.profileId);
}
export function setProfileId(value: string | null) {
  write(KEYS.profileId, value);
}

export function parseStoredJob(raw: string | null): StoredJob | null {
  if (!raw) return null;
  try {
    const value: unknown = JSON.parse(raw);
    if (!value || typeof value !== "object") return null;
    const v = value as Record<string, unknown>;
    const jobId = v["jobId"];
    const progressUrl = v["progressUrl"];
    const resultsUrl = v["resultsUrl"];
    if (
      typeof jobId === "string" &&
      typeof progressUrl === "string" &&
      typeof resultsUrl === "string"
    ) {
      return { jobId, progressUrl, resultsUrl };
    }
  } catch {
    return null;
  }
  return null;
}

/** Returns the raw string so the snapshot stays referentially stable; parse with parseStoredJob. */
export function useLastJobRaw(): string | null {
  return useStored(KEYS.lastJob);
}
export function setLastJob(job: StoredJob | null) {
  write(KEYS.lastJob, job ? JSON.stringify(job) : null);
}

export function useSidebarCollapsed(): boolean {
  return useStored(KEYS.sidebarCollapsed) === "1";
}
export function setSidebarCollapsed(collapsed: boolean) {
  write(KEYS.sidebarCollapsed, collapsed ? "1" : null);
}

export function useNotifyWhileOpen(): boolean {
  return useStored(KEYS.notify) === "1";
}
export function setNotifyWhileOpen(enabled: boolean) {
  write(KEYS.notify, enabled ? "1" : null);
}

export function clearLocalProfile() {
  write(KEYS.lastJob, null);
  write(KEYS.notify, null);
  write(KEYS.profileId, null);
}
