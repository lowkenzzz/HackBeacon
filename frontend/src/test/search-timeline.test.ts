import { describe, expect, it } from "vitest";

import { activeStage, applyMessage, initialTimeline, replayMessages } from "@/lib/search-timeline";
import type { ProgressMessage } from "@/lib/types";

const stage = (state: ReturnType<typeof initialTimeline>, key: string) => {
  const found = state.stages.find((s) => s.key === key);
  if (!found) throw new Error(`stage ${key} missing`);
  return found;
};

// Messages in the shapes the backend's discovery service emits.
const SEARCH_START: ProgressMessage = {
  id: 2,
  type: "stage",
  message: "Building targeted searches for six event sources",
  data: { stage: "search", status: "running", sources: ["Devfolio", "Unstop"] },
};

describe("search timeline", () => {
  it("starts with every stage waiting and nothing complete", () => {
    const state = initialTimeline();
    expect(state.stages.every((s) => s.status === "pending")).toBe(true);
    expect(state.outcome).toBe("running");
  });

  it("marks a stage complete only when a backend message says so", () => {
    let state = applyMessage(initialTimeline(), {
      id: 1,
      type: "stage",
      message: "Understanding your profile and portfolio",
      data: { stage: "profile", status: "complete" },
    });
    expect(stage(state, "profile").status).toBe("complete");
    // Later stages have not been reported, so they must still be waiting.
    expect(stage(state, "fetch").status).toBe("pending");
    expect(stage(state, "rank").status).toBe("pending");

    state = applyMessage(state, {
      id: 2,
      type: "stage",
      message: "Removing duplicate listings",
      data: { stage: "deduplicate", status: "running" },
    });
    expect(stage(state, "deduplicate").status).toBe("running");
    expect(activeStage(state)?.key).toBe("deduplicate");
    // A running stage does not complete the ones before it.
    expect(stage(state, "extract").status).toBe("pending");
  });

  it("tracks each source and keeps the search running until every listed source reports", () => {
    let state = applyMessage(initialTimeline(), SEARCH_START);
    expect(stage(state, "search").sources.map((s) => s.status)).toEqual(["pending", "pending"]);

    state = applyMessage(state, {
      id: 3,
      type: "source",
      message: "Devfolio returned 4 search result(s)",
      data: { stage: "search", source: "Devfolio", status: "complete", found: 4 },
    });
    expect(stage(state, "search").status).toBe("running");
    expect(stage(state, "search").sources[0]).toMatchObject({ status: "complete", found: 4 });

    state = applyMessage(state, {
      id: 4,
      type: "source_error",
      message: "Unstop could not be searched",
      data: { stage: "search", source: "Unstop", status: "failed", error: "HTTP 401" },
    });
    expect(stage(state, "search").sources[1]).toMatchObject({
      status: "failed",
      error: "HTTP 401",
    });
    expect(stage(state, "search").status).toBe("complete");
  });

  it("marks the search failed when every source failed", () => {
    const state = replayMessages([
      SEARCH_START,
      {
        id: 3,
        type: "source_error",
        message: "x",
        data: { stage: "search", source: "Devfolio", status: "failed", error: "e" },
      },
      {
        id: 4,
        type: "source_error",
        message: "y",
        data: { stage: "search", source: "Unstop", status: "failed", error: "e" },
      },
    ]);
    expect(stage(state, "search").status).toBe("failed");
  });

  it("shows only counts the backend supplied and adds up pages read per batch", () => {
    const state = replayMessages([
      {
        id: 1,
        type: "stage",
        message: "Found 7 unique candidate page(s)",
        data: { stage: "fetch", status: "running", candidates: 7 },
      },
      {
        id: 2,
        type: "stage",
        message: "Read 4 page(s) in this batch",
        data: { stage: "fetch", status: "complete", fetched: 4 },
      },
      {
        id: 3,
        type: "stage",
        message: "Read 3 page(s) in this batch",
        data: { stage: "fetch", status: "complete", fetched: 3 },
      },
    ]);
    const counts = Object.fromEntries(stage(state, "fetch").counts.map((c) => [c.key, c.value]));
    expect(counts).toEqual({ candidates: 7, fetched: 7 });
    expect(stage(state, "extract").counts).toEqual([]);
  });

  it("ignores a message replayed after a reconnect", () => {
    const first = applyMessage(initialTimeline(), SEARCH_START);
    const again = applyMessage(first, SEARCH_START);
    expect(again).toBe(first);
    expect(again.log).toHaveLength(1);
  });

  it("finishes running stages on complete and records the backend summary", () => {
    const state = replayMessages([
      { id: 1, type: "stage", message: "Ranking", data: { stage: "rank", status: "running" } },
      {
        id: 2,
        type: "complete",
        message: "Search complete: 3 open or unverified recommendation(s) from 12 search result(s)",
        data: {
          stage: "complete",
          status: "complete",
          events: 3,
          distinct_events: 5,
          source_failures: [{ source: "Luma", error: "timeout" }],
        },
      },
    ]);
    expect(state.outcome).toBe("complete");
    expect(stage(state, "rank").status).toBe("complete");
    // A stage the backend never mentioned stays unreported even after completion.
    expect(stage(state, "verify").status).toBe("pending");
    expect(state.summary).toEqual({
      events: 3,
      distinctEvents: 5,
      sourceFailures: [{ source: "Luma", error: "timeout" }],
    });
  });

  it("marks the running stage failed when the backend reports an error", () => {
    const state = replayMessages([
      {
        id: 1,
        type: "stage",
        message: "Understanding your profile and portfolio",
        data: { stage: "profile", status: "complete" },
      },
      {
        id: 2,
        type: "stage",
        message: "Building searches",
        data: { stage: "search", status: "running" },
      },
      {
        id: 3,
        type: "error",
        message: "Search could not be completed",
        data: { stage: "error", status: "failed", error: "TINYFISH_API_KEY is missing." },
      },
    ]);
    expect(state.outcome).toBe("error");
    expect(state.finalError).toBe("TINYFISH_API_KEY is missing.");
    expect(stage(state, "profile").status).toBe("complete");
    expect(stage(state, "search").status).toBe("failed");
    expect(stage(state, "fetch").status).toBe("pending");
  });

  it("treats stream_end as a marker that completes nothing", () => {
    const running = applyMessage(initialTimeline(), {
      id: 1,
      type: "stage",
      message: "Ranking",
      data: { stage: "rank", status: "running" },
    });
    const ended = applyMessage(running, { type: "stream_end" });
    expect(ended.outcome).toBe("ended");
    expect(stage(ended, "rank").status).toBe("running");
  });

  it("shows a stage key it has not seen before instead of dropping it", () => {
    const state = applyMessage(initialTimeline(), {
      id: 1,
      type: "stage",
      message: "Translating pages",
      data: { stage: "translate", status: "running" },
    });
    expect(stage(state, "translate").title).toBe("Translate");
  });
});
