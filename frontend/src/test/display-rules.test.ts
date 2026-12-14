import { describe, expect, it } from "vitest";

import { primaryLink } from "@/components/event/event-card";
import { parseErrorDetail } from "@/lib/api";
import {
  NOT_STATED,
  daysUntil,
  formatDateRange,
  formatDay,
  isRecommendable,
  locationLabel,
  modeLabel,
  safeHttpUrl,
  stated,
  statusView,
} from "@/lib/format";
import { filterAndSort } from "@/lib/results-filter";
import type { HackEvent } from "@/lib/types";

function event(patch: Partial<HackEvent>): HackEvent {
  return {
    id: "e1",
    job_id: "j1",
    name: "Test Hack",
    organiser: "Not stated",
    event_type: "Hackathon",
    description: "",
    start_date: null,
    end_date: null,
    registration_deadline: null,
    mode: "unknown",
    venue: "Not stated",
    region: "Not stated",
    eligibility_text: "Not stated",
    eligibility_label: "Unclear",
    eligibility_reason: "",
    team_size: "Not stated",
    fee: "Not stated",
    prize_pool: "Not stated",
    themes: [],
    event_url: "https://example.org/event",
    registration_url: null,
    sources: [],
    retrieved_at: null,
    verified_at: null,
    status: "unverified",
    score: 50,
    score_breakdown: {},
    reasons: [],
    ...patch,
  };
}

describe("status display", () => {
  it("never labels an unverified event as open", () => {
    const view = statusView("unverified");
    expect(view.label).toBe("Unverified");
    expect(view.tone).not.toBe("open");
    expect(statusView("open").tone).toBe("open");
  });

  it("offers Register only for an open event with a registration link", () => {
    const registration_url = "https://example.org/register";
    expect(primaryLink(event({ status: "open", registration_url }))).toMatchObject({
      label: "Register",
      primary: true,
    });
    expect(primaryLink(event({ status: "unverified", registration_url }))).toMatchObject({
      label: "Open registration page",
      primary: false,
    });
    expect(primaryLink(event({ status: "open" }))).toMatchObject({
      label: "View event page",
      href: "https://example.org/event",
    });
    expect(primaryLink(event({ status: "closed", registration_url }))).toMatchObject({
      label: "View event page",
    });
    expect(primaryLink(event({ status: "cancelled", registration_url }))).toMatchObject({
      label: "View event page",
    });
  });

  it("does not treat closed, cancelled or not-eligible events as recommendable", () => {
    expect(isRecommendable(event({ status: "closed" }))).toBe(false);
    expect(isRecommendable(event({ status: "cancelled" }))).toBe(false);
    expect(isRecommendable(event({ status: "open", eligibility_label: "Not eligible" }))).toBe(
      false,
    );
    expect(isRecommendable(event({ status: "unverified", eligibility_label: "Unclear" }))).toBe(
      true,
    );
  });
});

describe("missing values", () => {
  it("shows Not stated for anything the backend did not state", () => {
    expect(stated(null)).toBe(NOT_STATED);
    expect(stated("")).toBe(NOT_STATED);
    expect(stated("Not stated")).toBe(NOT_STATED);
    expect(formatDay(null)).toBe(NOT_STATED);
    expect(formatDateRange(null, "2026-12-20")).toBe(NOT_STATED);
    expect(modeLabel("unknown")).toBe(NOT_STATED);
    expect(locationLabel({ venue: "Not stated", region: "Not stated" })).toBe(NOT_STATED);
    expect(daysUntil(null)).toBeNull();
  });

  it("keeps stated values and the backend's own wording for a date it cannot parse", () => {
    expect(stated(" ₹50,000 ")).toBe("₹50,000");
    expect(formatDay("2026-12-20")).toContain("2026");
    expect(formatDay("mid January")).toBe("mid January");
    expect(locationLabel({ venue: "Anna Auditorium", region: "Not stated" })).toBe(
      "Anna Auditorium",
    );
    expect(daysUntil("2026-12-20", new Date(2026, 11, 14))).toBe(6);
  });

  it("only links http and https addresses", () => {
    expect(safeHttpUrl("javascript:alert(1)")).toBeNull();
    expect(safeHttpUrl("not a url")).toBeNull();
    expect(safeHttpUrl("https://devfolio.co/x")).toBe("https://devfolio.co/x");
  });
});

describe("results filter", () => {
  const events = [
    event({ id: "a", name: "A", score: 90, registration_deadline: null }),
    event({ id: "b", name: "B", score: 70, registration_deadline: "2027-01-20", status: "open" }),
    event({
      id: "c",
      name: "C",
      score: 60,
      registration_deadline: "2027-01-05",
      eligibility_label: "Eligible",
    }),
  ];

  it("keeps the backend's score order by default", () => {
    expect(filterAndSort(events, {}).map((e) => e.id)).toEqual(["a", "b", "c"]);
  });

  it("sorts by soonest stated deadline and puts unstated deadlines last", () => {
    expect(filterAndSort(events, { sort: "deadline" }).map((e) => e.id)).toEqual(["c", "b", "a"]);
  });

  it("filters by status and eligibility", () => {
    expect(filterAndSort(events, { status: "open" }).map((e) => e.id)).toEqual(["b"]);
    expect(filterAndSort(events, { status: "unverified" }).map((e) => e.id)).toEqual(["a", "c"]);
    expect(filterAndSort(events, { elig: "eligible" }).map((e) => e.id)).toEqual(["c"]);
  });
});

describe("backend error messages", () => {
  it("reads FastAPI string and validation details", () => {
    expect(parseErrorDetail({ detail: "Student profile not found" }, 404)).toBe(
      "Student profile not found",
    );
    expect(
      parseErrorDetail(
        {
          detail: [
            { loc: ["body", "window_days"], msg: "Input should be less than or equal to 120" },
          ],
        },
        422,
      ),
    ).toBe("window_days: Input should be less than or equal to 120");
    expect(parseErrorDetail(null, 500)).toContain("500");
  });
});
