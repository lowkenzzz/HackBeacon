# HackRadar Backend

FastAPI backend for the HackRadar student hackathon discovery app. It supports guest profiles, portfolio extraction, TinyFish Search + Fetch discovery, transparent eligibility/ranking, de-duplication, SSE progress, saved events, reminders, and CSV/JSON/ICS exports.

## Important security note

Never commit `.env`. The TinyFish key is read only from `TINYFISH_API_KEY`. If a key is ever pasted into chat, committed, or shared, revoke it and create a replacement. This backend does not need an OpenAI or Anthropic key.

Guest profiles are **not authenticated accounts**. The generated profile UUID is a convenience identifier, not proof of identity or access control. Do not put sensitive data into the demo.

## Requirements

- Python 3.11 or newer
- A TinyFish API key in your local `.env` file for live discovery

## Windows / VS Code setup

Open this `backend` folder in VS Code, then open **Terminal → New Terminal** and run:

```powershell
py -3 -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
pip install -r requirements.txt
Copy-Item .env.example .env
```

Edit `.env` and insert your **newly generated** TinyFish key:

```env
TINYFISH_API_KEY=your_new_key_here
```

Then start the API:

```powershell
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

Open:

- API docs: http://127.0.0.1:8000/docs
- Health: http://127.0.0.1:8000/health
- OpenAPI JSON: http://127.0.0.1:8000/openapi.json

The SQLite database is created automatically as `hackradar.db` in the backend working directory.

## Quick backend smoke test

In a second VS Code terminal (keep the server running), create a profile:

```powershell
$profile = Invoke-RestMethod -Method Post -Uri http://127.0.0.1:8000/api/v1/profiles -ContentType 'application/json' -Body '{"name":"Demo Student","institution":"VIT Vellore","degree":"B.Tech","branch":"CSE","year":2,"team_size":2,"interests":["AI","Machine Learning","Web Development"],"skills":["Python","React"],"preferred_mode":"any","preferred_location":"India"}'
$profile | ConvertTo-Json -Depth 8
$PROFILE_ID = $profile.id
```

Add a manual portfolio entry:

```powershell
$body = '{"entries":[{"kind":"project","title":"Smart Campus Assistant","description":"Built a Python assistant with a React dashboard","technologies":["Python","React","FastAPI"],"confirmed":true}]}'
Invoke-RestMethod -Method Post -Uri "http://127.0.0.1:8000/api/v1/profiles/$PROFILE_ID/portfolio/entries" -ContentType 'application/json' -Body $body | ConvertTo-Json -Depth 8
```

Start a real TinyFish search:

```powershell
$job = Invoke-RestMethod -Method Post -Uri "http://127.0.0.1:8000/api/v1/profiles/$PROFILE_ID/search-jobs" -ContentType 'application/json' -Body '{"window_days":60,"interests":["AI","Machine Learning","Web Development"]}'
$job | ConvertTo-Json -Depth 8
```

Open the returned `progress_url` in a browser to inspect the Server-Sent Events stream. Each update is a default SSE message with JSON fields `id`, `type`, `message`, `data` and `created_at`, so React can use `EventSource.onmessage`. Reconnects honour the browser's `Last-Event-ID` header. When complete, open the returned `results_url` or use:

```powershell
Invoke-RestMethod -Uri "http://127.0.0.1:8000/api/v1/search-jobs/$($job.job_id)/results" | ConvertTo-Json -Depth 12
```

To test file upload:

```powershell
curl.exe -X POST "http://127.0.0.1:8000/api/v1/profiles/$PROFILE_ID/portfolio/upload" -F "file=@C:\path\to\resume.pdf"
```

## Tests

```powershell
python -m pytest -q
```

## API overview

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/health` | Health and key-configured flag |
| POST | `/api/v1/profiles` | Create guest profile |
| GET | `/api/v1/profiles/{id}` | Get profile and portfolio |
| PUT | `/api/v1/profiles/{id}` | Update profile |
| POST | `/api/v1/profiles/{id}/portfolio/upload` | Parse PDF / DOCX / TXT into candidate entries |
| POST | `/api/v1/profiles/{id}/portfolio/url` | Fetch a public GitHub / portfolio URL into review candidates |
| POST | `/api/v1/profiles/{id}/portfolio/entries` | Confirm/save portfolio entries |
| POST | `/api/v1/profiles/{id}/search-jobs` | Start discovery job |
| GET | `/api/v1/search-jobs/{id}/events` | Live SSE progress |
| GET | `/api/v1/search-jobs/{id}/results` | Ranked results and source failures |
| GET | `/api/v1/events/{id}` | Event detail |
| POST/DELETE | `/api/v1/profiles/{profile}/saved/{event}` | Save / unsave event |
| GET | `/api/v1/profiles/{id}/saved` | Saved events |
| GET | `/api/v1/profiles/{id}/saved/export.ics` | ICS calendar and deadline alarms |
| GET | `/api/v1/profiles/{id}/saved/export.csv` | Saved events CSV |
| GET | `/api/v1/profiles/{id}/reminders` | Upcoming in-app reminders |
| GET | `/api/v1/search-jobs/{id}/export.json` | Search results JSON |
| GET | `/api/v1/search-jobs/{id}/export.csv` | Search results CSV |

## TinyFish behavior

- Search: `GET https://api.search.tinyfish.ai/?query=...`
- Fetch: `POST https://api.fetch.tinyfish.ai/` with up to 10 URLs per request.
- Agent SSE endpoint is included as an optional adapter but disabled by default. Enable `TINYFISH_AGENT_ENABLED=true` only when a specific page needs browser interaction. The first implementation uses Search + Fetch to keep the wallet spend low.
- API key header: `X-API-Key`.
- Search and Fetch are used for the actual discovery flow; there are no hardcoded event fixtures.

Configured sources:
1. Devfolio — `devfolio.co`
2. Unstop — `unstop.com`
3. Luma — `lu.ma`
4. VIT Vellore events — https://vit.ac.in/all-events/
5. GDG on Campus VIT Vellore — https://gdg.community.dev/gdg-on-campus-vellore-institute-of-technology-vellore-india/
6. GDG VIT DevJams — https://devjams.dscvit.com/

The source registry is in `app/services/discovery_service.py`. Source failures are returned and displayed, not silently hidden.

## Ranking

The deterministic 100-point ranking is:
- Interest/skills match: 30
- Portfolio relevance: 25
- Eligibility: 20
- Practical feasibility: 15
- Preparation time: 10

Every event receives an eligibility label and reason. Unknown eligibility stays `Unclear`. An event is not `open` unless the fetched page explicitly says registration is open and its extracted registration URL also fetches successfully. Dates and deadlines are left unknown when the source does not provide clear values. Past deadlines or event start dates are not presented as open.

## Current MVP limitations (be transparent in demo)

- Portfolio parsing is text/keyword extraction with human confirmation, not an AI resume understanding model.
- Event extraction uses structured heuristics over TinyFish-fetched page text. Highly dynamic pages may yield incomplete fields; those events remain `unverified` rather than being guessed.
- The Agent escalation adapter is optional and off by default to protect wallet balance. It can be enabled after validating the account's Agent API access and cost; it is only called for pages Fetch could not read, and `MAX_AGENT_STEPS_PER_SEARCH` caps escalation.
- In-app reminder data and calendar alarms are implemented. Push notifications while the browser is closed require a separate Web Push subscription and scheduled worker; they are not claimed as implemented.
- The search job runs in the API process. For a hackathon demo, run a single Uvicorn worker. A production deployment should move jobs to a durable queue.

## Frontend integration

Set `VITE_API_BASE_URL=http://127.0.0.1:8000`. CORS allows Vite localhost by default. The source of truth for payloads is `/openapi.json`.
