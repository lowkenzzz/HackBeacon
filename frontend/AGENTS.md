<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `get_connector_setup_url` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## HackRadar project rules

- Backend data is fetched in the browser with `useQuery`/`useMutation`, not in route loaders or server functions. Why: the FastAPI backend runs on the student's own machine (loopback), which the SSR server cannot reach.
- All backend access goes through `src/lib/api.ts`, with types in `src/lib/types.ts` mirroring the backend. Why: one place to keep the contract honest; never add an endpoint or field the backend does not have.
- Search progress state is produced only by `src/lib/search-timeline.ts` from SSE messages; no timers or inferred progress. Why: the product promise is that every step shown was reported by the backend.
- Missing values, status and eligibility display go through `src/lib/format.ts` (`stated`, `statusView`, `primaryLink` in the event card). Why: "Not stated" and unverified-is-not-open rules must hold on every screen.
- Screens behind the guest profile live under the pathless `_app` layout, which waits for hydration before reading the profile ID from `src/lib/storage.ts`. Why: localStorage is browser-only.
- Route files export only `Route`; shared helpers go in `src/lib` or `src/components`. Why: route code splitting breaks on extra exports.
- The app is dark-only: `:root` carries the dark tokens in `src/styles.css`; use the semantic tokens (`surface-2`, `brand-text`, `subtle`, `success`...) rather than raw colors.
