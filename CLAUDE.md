# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
npm run dev       # Start Vite dev server on port 3000
npm run build     # TypeScript check + production build
npm run lint      # ESLint
```

## Architecture

**Stack:** React 19, Redux Toolkit, Ant Design, Styled Components, Formik/Yup, Axios, i18next (PT-BR + EN-US), Vite.

**Directory layout:**

```
src/
  features/       # Feature modules — each has its own Redux slice + components
  pages/          # Full-page route components (Admin/, Reports/, Screening/, etc.)
  components/     # Shared reusable UI components
  containers/     # Legacy smart components connected to Redux
  store/ducks/    # Redux reducers organized by domain (auth, user, drugs, prescriptions…)
  services/       # Axios API calls (api.js is the main entry point)
  routes/         # All 60+ route definitions (routes.jsx)
  models/         # TypeScript enums and permission/feature/role constants
  styles/         # Theme, colors, breakpoints, global CSS
  translations/   # pt.json, en.json
```

**Path aliases** (defined in both `vite.config.ts` and `tsconfig.app.json`): `src`, `features`, `components`, `containers`, `store`, `services`, `lib`, `styles`, `utils`, `assets`, `hooks`, `models`.

## Key Patterns

**Authentication:** Access token is split across `localStorage` keys `ac1` + `ac2`; refresh token across `rt1` + `rt2`. The `autoRefreshToken` Redux middleware proactively refreshes before expiration. All routes are wrapped with `WithAuth` HOC (`lib/withAuth.jsx`).

**State:** Redux ducks pattern (`store/ducks/`). `redux-persist` keeps state in localStorage. New features should use Redux Toolkit slices inside `features/<domain>/`.

**API calls:** Single Axios instance in `services/api.js` with `VITE_APP_API_URL` as base URL and `x-api-key` header auth. Admin, reports, and regulation have separate service files under `services/`.

**Patient names cache:** Names come from the hospital's getname and are cached by `utils/patientCache.ts` (sync reads on a `Map`). On disk the cache is encrypted (`utils/patientCacheVault.ts`: AES-GCM in IndexedDB, one record per user and schema), so it survives logout but cannot be read without a session. The key (`services/patientCacheKey.ts`) comes with the login (`namesCacheKey`) and lives in memory only: a new tab asks the open tabs for it over a `BroadcastChannel`, and only a session with no tab holding it asks the backend (`GET /names/cache-key`). Never write a patient name, or that key, to `localStorage`/`sessionStorage`/the Redux store. Before checking the cache to decide what to request, `await hospital.unlockPatientCache()`; a login or schema switch calls `startSession(key)` once the tokens are stored, and the end of a session `lockPatientCache()` — both reach every tab. A login whose `namesCacheKey` is `null` is a session that shows no patient name (a training recording): it locks the cache in every tab. The tabs share the cache on disk: a write merges what the others stored, and `clearCache()` clears all of them (the clear leaves its token in the stored record, so a tab that was not told of it does not write the cleared names back).

**Rate limit (HTTP 429):** The backend limits the requests per user per minute and answers `429` with `code: "errors.tooManyRequests"` and `retryAfter` (seconds). A run that sends one request per item of a list (multiple check, multiple outcome) asks for the wait in the request config (`api.<domain>.<fn>(params, { waitOnRateLimit: true, rateLimitSignal, onRateLimitWait })`): `services/rateLimit.ts` then waits and resends, so the run resumes by itself. The flag belongs to the run's call, never to the shared `api.*` function: every other call (the same endpoint from an interactive screen included) fails at once with the translated message. A run that waits must (1) show the wait (`onRateLimitWait` → `messages.rateLimitWaiting`), (2) end it when the user cancels (`rateLimitSignal`: it ends the wait only, a request already sent is never aborted) and (3) stop on a 429 that survives the waits, skipping the items left instead of sending them. The request is not resent when the session changed during the wait (logout, another user, another schema): it fails as cancelled. A new per-item loop needs all of this, and its route needs the bulk budget on the backend (`docs/agents/rate-limit.md` there); prefer one batched request over a loop.

**Permissions:** `models/Permission.js` and `PermissionService.js` control feature access. `models/Feature.js` drives feature flags.

**Styling:** Prefer Styled Components; Ant Design v6 for structure/layout. Theme tokens are in `styles/theme.js` and `styles/colors.js`.

**Help mode anchors:** Curators pin knowledge base articles to screen elements (`features/knowledgeBase/HelpMode`), stored by CSS selector. Give blocks worth explaining a stable `data-kb="<screen>.<block>"` attribute (e.g. `data-kb="prescription.alerts"`), since hashed styled-components classes can't anchor a selector. Every page title carries `data-kb="<screen>.title"` (e.g. `reports.economy.title`) — give a new page's `page-header-title` one too. antd components forward `data-*` to their root, except `Modal`: put the anchor on the modal's content. Renaming or removing a `data-kb` breaks the help pinned to it.

**Exports:** Always use named exports. Avoid default exports.

**Component file naming:** Each component lives in a folder named after it, with the main file matching the folder name — never `index.tsx`. Example: `TestComponent/TestComponent.tsx`, not `TestComponent/index.tsx`.

## Test Data — Never Use Real People

**Never put a real person's data in code, tests, fixtures, comments, docstrings or commit messages.** This covers names, e-mail addresses, phone numbers, CPF, CNS, addresses, patient records and login credentials — and it explicitly includes the maintainers' and the user's own names. Do not reach for the name of whoever you are talking to, the git author, or anyone appearing in the repo as convenient sample data.

Always invent obviously fictitious data instead:

- **People:** `Fulano Beltrano`, `Ciclano de Tal`, `Maria Teste`, `E2E Test`
- **E-mail:** `fulano@example.com` (the `example.com` / `example.org` domains are reserved for exactly this)
- **Documents:** clearly invalid placeholders, never a real or checksum-valid CPF/CNS
- **Patients:** synthetic names and identifiers only — this is a healthcare product, so real patient data in a repository is a compliance problem, not just a style one

The rule holds even when the real value would be convenient or is already visible to you in the environment.

## Environment Variables

```
VITE_APP_API_URL           # Backend API base URL (required)
VITE_APP_API_KEY           # API key for x-api-key header (required)
VITE_APP_SITE_TITLE        # Browser tab title
VITE_APP_SUPPORT_EMAIL     # Support contact
VITE_APP_ENVIRONMENT       # DEV / PROD label
```

## E2E Tests

There are two Playwright suites:

- **Real-backend suite** (`tests/prescription`, `tests/prioritization`) — runs against a full local stack (PostgreSQL 11.6 + Python/Flask backend + Vite dev server). Integration safety net.
- **Mocked suite** (`tests/mocked/`) — the entire backend is mocked with route interception; no docker required, runs in seconds, and can simulate scenarios impossible to seed in a real DB (errors, empty states). Run with `make e2e-mock` / `make e2e-mock-ui`. See `tests/mocked/README.md`.

### First-time setup

```bash
npm ci
npx playwright install --with-deps
make e2e-up        # build images and start containers (~2 min on first run)
make e2e-logs      # wait until backend is ready
```

### Running tests

```bash
make e2e           # reset DB + run real-backend tests headless (Chromium)
make e2e-ui        # open Playwright interactive UI (real backend)
make e2e-mock      # run mocked suite — no docker needed
make e2e-mock-ui   # open Playwright interactive UI (mocked)
```

### Other useful commands

| Command                 | Description                                  |
| ----------------------- | -------------------------------------------- |
| `make e2e-up`           | Start postgres + backend containers          |
| `make e2e-down`         | Stop and remove containers                   |
| `make e2e-rebuild`      | Rebuild backend image after upstream changes |
| `make e2e-db-reset`     | Reset DB only (without running tests)        |
| `make e2e-logs`         | Tail all container logs                      |
| `make e2e-logs-backend` | Tail backend logs only                       |

### Stack architecture

```
docker-compose.test.yml
  postgres (port 5432)  ← custom image with noharm SQL baked in
  backend  (port 5001)  ← noharm-ai/backend@develop, shares postgres network

Playwright (host)
  webServer: npm run dev   ← auto-started on port 3000
  VITE_APP_API_URL=http://localhost:5001
```

The backend container uses `network_mode: "service:postgres"` so `localhost` inside the backend resolves to the postgres container.

### Test files

```
tests/
  auth.setup.ts                    # real login once, save auth state
  prioritization/
    cards.multi.spec.ts
    fastSearch.multi.spec.ts
  prescription/
    check.spec.ts
    intervention.spec.ts
    interventionOutcome.spec.ts
    conciliation.spec.ts
  mocked/                          # mocked-backend suite (see its README.md)
    auth.setup.ts                  # login against mocked /authenticate
    support/                       # mockApi fixture, default handlers, recorder
    fixtures/                      # endpoint payloads (JSON)
    prioritization/  prescription/  interventions/  outpatient/
    userAdmin/  userProfile/  customForms/  training/  reports/
    regulation/  culture/  password/  switchSchema/  scenarios/
    memory/  supportCenter/  knowledgeBase/  news/
    summary/  drugs/  search/  admin/  helpText/  getnameValidation/
    patientCache/
    segmentDraft/
```

Tests run in Chromium only. Firefox/WebKit are commented out in `playwright.config.ts`.

### CI

- `.github/workflows/playwright-test.yml` — real-backend suite, runs on pull requests to `develop`/`master` (also manual trigger).
- `.github/workflows/e2e-mock.yml` — mocked suite, runs on every pull request.
