# HackRadar frontend

The web app for HackRadar: students create a guest profile, add their portfolio, run a live hackathon search and see events ranked and explained for them. It talks to the existing HackRadar FastAPI backend and shows only what that backend returns.

## Run it next to the backend (one laptop)

1. Start the backend (see its own README): `uvicorn app.main:app --reload --host 127.0.0.1 --port 8000`
2. In this folder:

```sh
cp .env.example .env      # VITE_API_BASE_URL=http://127.0.0.1:8000
bun install               # or: npm install
bun run dev -- --port 5173
```

3. Open http://localhost:5173

The backend's default `CORS_ORIGINS` already allows `http://localhost:5173` and `http://127.0.0.1:5173`. If you open the app from any other address (a different port, or the Lovable preview), add that exact origin to `CORS_ORIGINS` in the backend's `.env` and restart the backend, for example:

```env
CORS_ORIGINS=http://localhost:5173,http://127.0.0.1:5173,https://your-preview-address.lovable.app
```

A hosted copy of this app can only reach `127.0.0.1:8000` from a browser on the laptop that runs the backend.

## Configuration

| Variable            | Purpose                                                              |
| ------------------- | -------------------------------------------------------------------- |
| `VITE_API_BASE_URL` | Address of the FastAPI backend. Defaults to `http://127.0.0.1:8000`. |

This is the only setting. **Never put the TinyFish key in this project or in any `VITE_` variable**: it belongs in the backend's `.env` only.

## Commands

```sh
bun run dev      # development server
bun run build    # production build
bun run test     # unit tests (timeline and display rules)
bun run lint
```

## What is in the browser's storage

Only the guest profile ID, a pointer to the last search job (so results survive a reload) and two display preferences. No resume contents, no keys. The guest profile ID is a convenience, not secure sign-in.

## How it is built

- React 19, TypeScript, Vite, Tailwind CSS v4, TanStack Router and TanStack Query, Lucide icons, Motion.
- `src/lib/api.ts` is the single API client; `src/lib/types.ts` holds the types written from the backend's `openapi.json` and actual responses.
- `src/lib/search-timeline.ts` turns the backend's SSE progress messages into the timeline. It has no timers: a step changes only when a message says so.
- `src/hooks/use-search-stream.ts` consumes `progress_url` with the native `EventSource`, resumes after the last message ID on disconnect, checks `GET /search-jobs/{id}` while reconnecting, and closes on `complete`, `error` or `stream_end`.
- Screens live in `src/routes/` (`onboarding`, and `discover`, `portfolio`, `saved`, `calendar`, `reminders`, `profile`, `events/$eventId` inside the app shell).
- Design tokens (colours, type, surfaces) are in `src/styles.css`.

The kit suggested React Router; this project uses TanStack Router, which is what its platform supports. All backend calls still happen in the browser.

## Notes on the backend contract

Nothing in the contract was changed or invented. Things worth knowing:

- The OpenAPI file declares no response schemas, so response types were written from the backend source in the kit.
- There is no endpoint to list a profile's past search jobs, so only the most recent job is remembered (in this browser).
- There is no endpoint to remove a portfolio entry, so confirmed entries cannot be deleted from the app.
- The search stage has no "complete" message of its own; the app shows it as done once every source the backend listed has reported back.
- SSE timestamps arrive without a timezone suffix and are read as UTC.
- Fetching a portfolio from a public link goes through TinyFish on the backend, so it needs the backend's key.
- Push notifications are off on the backend (`web_push_enabled: false`). The app only notifies while its tab is open and points students to the ICS file for real alarms.
