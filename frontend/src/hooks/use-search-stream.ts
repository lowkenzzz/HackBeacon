// Live search progress over the backend's SSE stream (native EventSource).
// The timeline is driven only by messages the backend sends.
import { useEffect, useReducer, useRef, useState } from "react";

import { ApiError, api, apiUrl } from "@/lib/api";
import { applyMessage, initialTimeline, type TimelineState } from "@/lib/search-timeline";
import type { ProgressMessage } from "@/lib/types";

export type Connection = "connecting" | "live" | "reconnecting" | "closed" | "lost";

type Action = { kind: "reset" } | { kind: "message"; message: ProgressMessage };

function reducer(state: TimelineState, action: Action): TimelineState {
  return action.kind === "reset" ? initialTimeline() : applyMessage(state, action.message);
}

const TERMINAL_TYPES = new Set(["complete", "error", "stream_end"]);

export interface SearchStream {
  timeline: TimelineState;
  connection: Connection;
  /** True once the stream has ended and results can be fetched. */
  finished: boolean;
  /** Set when the stream was lost and the job status endpoint could not confirm an outcome. */
  lostReason: string | null;
  /** True when the backend says this search job does not exist (for example after a database reset). */
  missing: boolean;
}

export function useSearchStream(job: { jobId: string; progressUrl: string } | null): SearchStream {
  const [timeline, dispatch] = useReducer(reducer, undefined, initialTimeline);
  const [connection, setConnection] = useState<Connection>("connecting");
  const [finished, setFinished] = useState(false);
  const [lostReason, setLostReason] = useState<string | null>(null);
  const [missing, setMissing] = useState(false);
  const lastIdRef = useRef(0);

  const jobId = job?.jobId ?? null;
  const progressUrl = job?.progressUrl ?? null;

  useEffect(() => {
    if (!jobId || !progressUrl) return;

    dispatch({ kind: "reset" });
    setConnection("connecting");
    setFinished(false);
    setLostReason(null);
    setMissing(false);
    lastIdRef.current = 0;

    let source: EventSource | null = null;
    let disposed = false;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;
    let failures = 0;

    const finish = () => {
      source?.close();
      source = null;
      if (disposed) return;
      setConnection("closed");
      setFinished(true);
    };

    const open = () => {
      if (disposed) return;
      const after = lastIdRef.current;
      const url = apiUrl(progressUrl) + (after > 0 ? `?after=${after}` : "");
      const es = new EventSource(url);
      source = es;

      es.onopen = () => {
        failures = 0;
        if (!disposed) setConnection("live");
      };

      es.onmessage = (event: MessageEvent<string>) => {
        let message: ProgressMessage;
        try {
          message = JSON.parse(event.data) as ProgressMessage;
        } catch {
          return; // not a progress message
        }
        if (!message || typeof message.type !== "string") return;
        if (typeof message.id === "number")
          lastIdRef.current = Math.max(lastIdRef.current, message.id);
        dispatch({ kind: "message", message });
        if (TERMINAL_TYPES.has(message.type)) finish();
      };

      es.onerror = () => {
        // Take over from the browser's own retry so we can check the job and resume after the last id.
        es.close();
        if (source === es) source = null;
        if (disposed) return;
        failures += 1;
        setConnection("reconnecting");
        void checkJobThenRetry();
      };
    };

    const checkJobThenRetry = async () => {
      try {
        const status = await api.getSearchJob(jobId);
        if (disposed) return;
        if (status.status === "completed" || status.status === "failed") {
          // The job is over. Reconnect once more so the backend replays any messages we missed,
          // then it sends stream_end.
          if (failures > 3) {
            finish();
            return;
          }
        }
      } catch (error) {
        if (disposed) return;
        if (error instanceof ApiError && error.status === 404) {
          setConnection("lost");
          setLostReason("This search no longer exists on the backend.");
          setMissing(true);
          return;
        }
        if (failures >= 5) {
          setConnection("lost");
          setLostReason("The backend stopped answering. The search may still be running there.");
          return;
        }
      }
      retryTimer = setTimeout(open, Math.min(1000 * failures, 4000));
    };

    open();

    return () => {
      disposed = true;
      if (retryTimer) clearTimeout(retryTimer);
      source?.close();
    };
  }, [jobId, progressUrl]);

  return { timeline, connection, finished, lostReason, missing };
}
