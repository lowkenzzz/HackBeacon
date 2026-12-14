# Frontend handoff contract

Base URL during local development: `http://127.0.0.1:8000`

OpenAPI source of truth: `/openapi.json` (also included as `openapi.json`).

## Recommended sequence

1. `POST /api/v1/profiles` — create guest student profile; store returned `id` in localStorage.
2. `POST /api/v1/profiles/{profile_id}/portfolio/upload` — multipart field `file`, accepts PDF/DOCX/TXT.
3. Or `POST /api/v1/profiles/{profile_id}/portfolio/url` — JSON `{ "url": "https://..." }` for a public GitHub/portfolio page.
4. Show returned `candidates` for review. Send selected entries to `POST /api/v1/profiles/{profile_id}/portfolio/entries` as `{ "entries": [...] }`.
5. `POST /api/v1/profiles/{profile_id}/search-jobs` — JSON `{ "window_days": 60, "interests": ["AI", "React"] }`. Response includes `job_id`, `progress_url`, `results_url`.
6. Connect `new EventSource(API_BASE + progress_url)` and handle `onmessage`. Each message is JSON:

```json
{
  "id": 11,
  "type": "source",
  "message": "Searching Devfolio",
  "data": { "stage": "search", "source": "Devfolio", "status": "running" },
  "created_at": "2026-12-14T06:00:00+00:00"
}
```

7. On `type === "complete"` or `type === "error"`, close EventSource and GET `results_url`.
8. Save an event: `POST /api/v1/profiles/{profile_id}/saved/{event_id}`. Remove: `DELETE` same URL.
9. Saved events: `GET /api/v1/profiles/{profile_id}/saved`.
10. Calendar: navigate to `GET /api/v1/profiles/{profile_id}/saved/export.ics` to download ICS. Google Calendar URLs are included on event detail responses if dates are known.
11. Reminders: `GET /api/v1/profiles/{profile_id}/reminders?days=14`.

## Event fields of interest

`id`, `name`, `organiser`, `description`, `start_date`, `end_date`, `registration_deadline`, `mode`, `venue`, `eligibility_text`, `eligibility_label`, `eligibility_reason`, `registration_url`, `event_url`, `sources`, `retrieved_at`, `verified_at`, `status`, `score`, `score_breakdown`, `reasons`.

The frontend must not display a missing date, prize, fee or team-size requirement as if it were known. `status=unverified` is not the same as `open`. Keep eligibility labels visible and include `eligibility_reason`.

## Useful endpoints

- `GET /api/v1/profiles/{id}`
- `PUT /api/v1/profiles/{id}`
- `GET /api/v1/profiles/{id}/portfolio`
- `GET /api/v1/search-jobs/{job_id}`
- `GET /api/v1/search-jobs/{job_id}/results`
- `GET /api/v1/events/{event_id}`
- `GET /api/v1/search-jobs/{job_id}/export.json`
- `GET /api/v1/search-jobs/{job_id}/export.csv`
- `GET /api/v1/profiles/{id}/saved/export.csv`

## UX truthfulness

The backend implements in-app reminder data and ICS calendar alarms. It does not implement push notifications that work after the browser is closed. Do not promise closed-browser notifications. Search progress must be driven by real SSE messages; don't add a fake timer or pretend stages are complete.
