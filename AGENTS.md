<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

## Architecture decisions

- **Manual color mode** uses semantic light/dark tokens, a header toggle and a pre-paint localStorage bootstrap; never consult system color preferences, so the visitor's explicit choice persists independently of the browser.

- **App shell in `src/routes/__root.tsx`** renders `BackgroundGlow`, `AppHeader`, `<Outlet />`, `AppFooter` around every route; shell pieces live as modular components in `src/components/layout/` — keeps pages focused on content and the chrome consistent.
- **Design system only in `src/styles.css`** ("Cool glass depth": dark navy, indigo `--primary`, cyan `--accent`, violet `--violet`, frosted `--card`; Sora + JetBrains Mono loaded via `<link>` in `__root`). Never hardcode colors in components.
- **Multi-page structure**: each screen is its own route file under `src/routes/` (TanStack file-based routing); no SPA page-switcher.

- **Auth via Lovable Cloud email/password**; profile data (full_name) lives only in auth `user_metadata` — no profiles table, per user requirement. Protected pages go under `src/routes/_authenticated/` (gate redirects to `/login`).
- **Python runs in the browser via Pyodide (WebAssembly, CDN-loaded in `src/lib/python-runner.ts`)** — the server runtime can't run a real Python process, and this keeps user code off the server.
- **AI solution check = `checkSolution` server fn (signed-in only) calling Lovable AI Gateway with `google/gemini-3-flash-preview`** — user asked for Gemini; auth gate limits AI cost abuse.
- **Admins = `app_metadata.is_admin === true`** (no roles table, per user requirement; app_metadata is only writable server-side). Admin pages live under `_authenticated/` with a `beforeLoad` isAdmin check.
- **First-admin bootstrap = `createFirstAdmin` server fn (not an edge function — stack rule)**; refuses when any user has `app_metadata.is_admin`, so it's one-time by construction. Button hides via `getAdminSetupStatus`.
- **Tasks live in `public.tasks` with `status` (for_review|published|rejected) + nullable `author_id`; `is_published` deprecated**. Users insert own for_review rows via RLS; admin publish/reject + list via `task-publishing.functions.ts` (claims is_admin check, then service client); public reads via publishable-key server fns in `src/lib/tasks.functions.ts` (RLS: published only). Home `/` is the task browser (3 recent / `?all` / `?q=`); details at `/tasks/$taskId` with a pre-filled Workspace.
- **Task review state is enforced by the `tasks_force_review` BEFORE INSERT/UPDATE trigger**: non-admin (JWT `app_metadata.is_admin`) writes are forced to `for_review`, so users can't self-approve; admins write freely. Authors may update/delete own rows via RLS.
- **Java runs in the browser via CheerpJ (`src/lib/java-runner.ts`)**: real javac from tools.jar (stored as a big asset, loaded into CheerpJ's in-memory `/str/`), a `CTRunner` class compiles each run into a fresh `/files/r<id>/` dir and runs it in a new class loader with stdin/stdout redirected to files — the public Piston API is closed and the server can't run a JVM.
- **Tasks have `language` (python|java|sql)**; `/python`, `/java`, `/sql` are per-language sections, home `/` interleaves the newest of each. SQL runs in the browser via sql.js (SQLite WASM, CDN, `src/lib/sql-runner.ts`), fresh in-memory DB per run.
- **MCP server in `src/lib/mcp/` (one tool per file, `@lovable.dev/mcp-js` plugin generates `/mcp`)**, protected by Lovable Cloud OAuth; tools use the caller's token so RLS applies. Consent page at `src/routes/[.]lovable.oauth.consent.tsx`; login/register honour a validated `next` so the approval flow resumes.
