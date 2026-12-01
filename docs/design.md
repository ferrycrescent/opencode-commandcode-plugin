# Command Code Plugin — Design

Status: confirmed. Target: OpenCode v2.2.5 (desktop + TUI).

## 1. Scope

One published plugin, `opencode-commandcode-plugin` (npm, MIT), that:

1. Registers the `commandcode` provider and its models in OpenCode, using the OpenAI-compatible transport at `https://api.commandcode.ai/provider/v1`.
2. Manages one or more Command Code accounts. Credentials live in OpenCode's credential store; non-secret metadata lives in plugin storage.
3. Shows a dsh-style quota dashboard as a desktop side Panel tab, plus a compact status in the TUI.
4. Provides a `SettingsPage` for accounts, default account, refresh interval, and model filtering.
5. Refreshes quota every 120 s while a surface is visible, and the provider catalog on a 15-minute timer.
6. Supports both API-key entry and browser sign-in (loopback callback).
7. Shows a sortable model table in the same Panel: Intelligence, Coding, context, input/cache-read/output pricing, and the plan's per-model monthly allowance.

Explicit non-goals:

- Automatic account rotation on 401/429. OpenCode's `openai-compatible` transport owns the request path; the plugin cannot rotate inside a request.
- A full-window desktop route (no such API in 2.2.5).
- A TUI full-screen page.
- A custom streaming transport.
- Per-request cost analytics. Only the aggregate `/alpha/usage/summary` view.

## 2. Confirmed decisions

| # | Decision |
|---|---|
| Q1 | Build the full dashboard capability shown in the screenshot; reuse the local `commandcode-usage` implementation where useful. |
| Q2 | One plugin replaces both `@telsoncc/opencode-commandcode` and the local `commandcode-usage` plugin. |
| Q3 | Desktop side Panel tab is primary; TUI gets a compact status only. |
| Q4 | Multi-account data model with a default account; v1 may configure one. |
| Q5 | 60 s was the initial choice; superseded by Q13. |
| Q6 | Desktop `Panel` (region `"side"`) + command/menu entries; TUI status slot; no TUI full page. |
| Q7 | Dedicated `SettingsPage`; keys to the credential store, other settings to plugin storage. |
| Q8 | Public npm package `opencode-commandcode-plugin`, GitHub Releases, MIT. |
| Q9 | API-key paste and browser sign-in; both end in the credential store. |
| Q10 | Multi-account display + manual default switch; no automatic rotation. Provider uses the default account. |
| Q11 | Filter models by `minimumPlan` from `GET /provider/v1/models?view=client`, compared against the account's plan rank; fail open on unknowns. |
| Q12 | Derive the monthly total live (`remaining + spend`); keep only a `planId → display name` map. |
| Q13 | Default refresh 120 s, configurable with a 30 s floor, visible-only, immediate on open. |
| Q14 | Model table lives in the same side Panel behind a `额度 / 模型` segmented control; horizontal scroll with the model and allowance columns frozen; row click opens details. |
| Q15 | Intelligence/Coding come from the unofficial `models.data` adapter, cached 6 h, falling back to a bundled snapshot, then to `—`. Ships `turbo-stream@2.4.1`. |
| Q16 | Model allowance is the per-model monthly USD credit from the plan's shared pool, read from a bundled snapshot generated from the docs plan tables; unknown plans/models show `—`. |
| Q17 | Default sort: allowance desc → Intelligence desc → name asc, missing values last. Clicking a header switches to that single column and toggles direction; "restore default" resets it; preference persists per plan. |
| Q18 | The model table lists only models available to the selected plan; no dimmed unavailable rows and no archived models. |
| Q19 | The table follows the default account's plan; a header plan selector can preview another account's plan for the table only. |
| Q20 | Model metadata TTL 6 h plus manual refresh; allowances ship with the release and can optionally refresh daily from the docs; no polling while hidden. |

## 3. Architecture

Three plugin parts, resolved by OpenCode from package exports:

- **Server** (`./server`, Node): integration + provider registration, credential handling, HTTP calls, storage, RPC, timers, login callback server.
- **GUI** (`./gui-experimental`, SolidJS CJS bundle): Panel, SettingsPage, ComposerPill, commands, i18n.
- **TUI** (`./tui`, SolidJS/OpenTUI): footer status and commands.

The GUI and TUI never call Command Code directly. All network work happens in the server and is exposed through RPC.

```
GUI Panel / SettingsPage / TUI status
            │  RPC
            ▼
Server plugin ──► Command Code API (/alpha/*, /provider/v1/models)
     │
     ├── OpenCode credential store (one connection per account)
     ├── ctx.provider transform (provider + models)
     ├── ctx.integration transform (account connections)
     └── ctx.storage (accounts, settings, snapshots, catalog cache)
```

### 3.1 Account model

An **account slot** is:

```ts
type AccountSlot = {
  id: string            // stable short id, e.g. "a1"
  label: string         // user-facing; defaults to whoami userName
  integrationID: string // "commandcode", "commandcode-2", ...
  isDefault: boolean
  createdAt: number
}
```

OpenCode allows one connection per integration id. Each slot therefore owns a distinct integration id:

- default slot → `commandcode`
- extra slots → `commandcode-2`, `commandcode-3`, …

The default slot's integration id is the `integrationID` used by the provider. Switching the default account updates the account metadata, rewrites the provider integration id, and calls `ctx.provider.reload()`. If that reload proves disruptive in practice, the fallback is to keep the provider pinned to the primary account and treat other accounts as display-only.

Removing a slot removes the integration definition via `ctx.integration.transform(editor => editor.remove(id))`. Whether that also drops the stored credential must be verified; if it does not, removal still revokes the slot from the plugin and the UI.

### 3.2 Credential flow

Precedence for reading a key (dashboard and provider):

1. OpenCode credential store for the slot's integration id.
2. `COMMANDCODE_API_KEY`, then `COMMAND_CODE_API_KEY`.
3. `~/.local/share/opencode/auth.json` → `commandcode.key`.
4. `~/.config/opencode/commandcode-auth.json` → `commandcode.key` (legacy local plugin).
5. `~/.commandcode/auth.json` → `apiKey` (official CLI).

Keys are never written to plugin storage, snapshots, or logs.

Add account:

1. Settings → paste key (or start browser login).
2. Validate with `GET /alpha/whoami?limits=1`.
3. Call `ctx.integration.connect.key({ integrationID, key, label })`.
4. Save the account slot metadata.

Browser login:

1. RPC `login.begin` starts an HTTP server bound to `127.0.0.1`, trying ports 5959–5968.
2. Returns `https://commandcode.ai/studio/auth/cli?callback=http://127.0.0.1:<port>/callback&state=<random>&mode=redirect`.
3. GUI opens the URL externally; the studio posts `{ apiKey, userId, userName, keyName }` to the callback.
4. Validate `state`, body size ≤ 10 KB, 120 s timeout, then validate the key and store it.
5. Close the server on success, cancel, or timeout.

## 4. Command Code API

Base: `https://api.commandcode.ai`. All quota calls are `GET` with `Authorization: Bearer <key>` and `Accept: application/json`.

| Step | Request | Fields used |
|---|---|---|
| 1 | `/alpha/whoami?limits=1` | `user.id`, `user.userName`, `user.name`, `user.email`, `org.id`, `org.login` |
| 2 | `/alpha/billing/credits?orgId=` | `credits.monthlyCredits`, `purchasedCredits`, `freeCredits`, `planId`; `windowLimits.fiveHour`/`weekly` `{used,cap,exceeded,resetAt}` |
| 3 | `/alpha/billing/subscriptions?orgId=` | `data.planId`, `data.status`, `data.currentPeriodStart`, `data.currentPeriodEnd`, `data.cancelAtPeriodEnd` |
| 4 | `/alpha/usage/summary?orgId=&since=<currentPeriodStart>` | `totalCount`, `completedCount`, `failedCount`, `successRate`, `totalCost`, `totalCredits`, `totalTokensIn`, `totalTokensOut`, `totalMonthlyCredits`, `periodBasis`, `periodStart` |
| 5 | `/provider/v1/models?view=client` (no auth) | catalog with `minimumPlan`, `context_length`, `maxOutputTokens`, `pricing`, `reasoningEfforts`, `inputModalities`, `display`, `catalogVersion`, `refreshAfterSeconds` |
| 6 | `https://commandcode.ai/models.data` (no auth) | `intelligenceIndex`, `codingIndex`, caps, aliases, release date (turbo-stream; unofficial) |
| 7 | `https://commandcode.ai/docs/plans/{go,goat,pro,max}` (no auth, optional refresh) | per-model `Monthly credits` allowance tables |

Steps 2 and 3 run in parallel after step 1; step 4 follows step 3 because it needs `currentPeriodStart`. Timeout: 25 s per request. `credits` usually returns in ~1 s; subscriptions and summary can take 8–18 s.

Response envelopes are defensive: accept both a bare object and `{ data: ... }`. `resetAt` is epoch milliseconds; values below `1e12` are treated as seconds. `windowLimits.exceeded` is `"fiveHour" | "weekly" | null`.

### 4.1 Snapshot derivation

```ts
planName       = PLAN_NAMES[normalize(planId)] ?? planId
monthlyLeft    = credits.monthlyCredits
purchased      = credits.purchasedCredits
free           = credits.freeCredits
monthlyUsed    = summary.totalMonthlyCredits
monthlyCap     = monthlyLeft + monthlyUsed            // only if both finite
fiveHour       = windowLimits.fiveHour               // used, cap, resetAt
weekly         = windowLimits.weekly
requests       = summary.totalCount
successRate    = summary.successRate                  // already 0–100
spend          = summary.totalCost ?? summary.totalCredits
tokensIn/Out   = summary.totalTokensIn / totalTokensOut
period         = subscriptions.data.currentPeriodStart → currentPeriodEnd
```

Each leg reports its own error. A snapshot with some legs failed is still returned, marked `stale`, and the UI shows the last good values plus the failing section.

`PLAN_NAMES` is a small prefix map:

```ts
individual-go, individual-go-v1        → Go
individual-goat                        → GOAT
individual-pro, individual-pro-v1      → Pro
individual-provider                    → Provider
individual-max                         → Max
individual-ultra                       → Ultra
teams-pro                              → Teams Pro
```

### 4.2 Plan rank and model filtering

Model access rank (dsh-compatible):

```ts
individual-go / individual-go-v1        → 0
individual-goat                         → 1
individual-pro / individual-pro-v1      → 2
teams-pro                               → 2
individual-provider                     → 3
individual-max / individual-ultra       → 4
```

A model is shown when `rank(model.minimumPlan) <= rank(account.planId)`. Unknown `minimumPlan`, unknown plan id, missing subscription, or any non-finite value → show the model (fail open).

Both the provider and the Panel model table use this filter. The table has no dimmed "unavailable" rows: only in-plan models are listed (Q18). Purchased and free credits top up the quota pool; they do not widen model access.

`/provider/v1/models` without `view=client` lacks `minimumPlan`; always request `view=client`.

### 4.3 Model metadata and allowances

The model table merges three sources by model id:

| Source | Request | Provides | Stability |
|---|---|---|---|
| Provider catalog | `GET /provider/v1/models?view=client` | id, name, context, max output, pricing, `minimumPlan`, reasoning efforts, modalities | Official, unauthenticated |
| Models page data | `GET https://commandcode.ai/models.data` | `intelligenceIndex`, `codingIndex`, caps, aliases, release date, category, tiers | Unofficial React Router turbo-stream; may change |
| Plan docs tables | `GET https://commandcode.ai/docs/plans/{go,goat,pro,max}` | per-model monthly credit allowance | Public docs; numbers change over time |

`models.data` is decoded with `turbo-stream@2.4.1` (pin `2.4.x`; v3 expects a different stream shape):

```ts
const raw = await res.text()
const { done, value } = await decode(new Response(raw).body)
await done
const data = value["routes/models/index"].data
// data.models: 107 active, data.archived: 20
```

The merged row is:

```ts
type ModelRow = {
  id: string                 // provider catalog id, e.g. "claude-sonnet-5-5"
  modelID: string            // original id passed to the provider
  name: string               // display.label
  intelligence: number | null
  coding: number | null
  context: number
  maxOutput: number
  pricing: { input: number; cacheRead: number; output: number }
  minimumPlan: string
  allowance: number | null   // USD per month for the selected plan
  caps: { text: boolean; vision: boolean; reasoning: boolean }
}
```

Merge order: start from the official catalog (authoritative for pricing/context/plan); overlay `models.data` scores and caps by `apiId`, then `id`, then normalized name; overlay the allowance by the same key. A model missing from `models.data` keeps `null` scores. Score coverage is partial upstream: 74 of 107 models have Intelligence and 50 have Coding, so `—` is normal, not an error.

Allowances ship as a generated snapshot, `src/data/allowances.json`:

```json
{
  "generatedAt": "2026-11-30T00:00:00.000Z",
  "source": "https://commandcode.ai/docs/plans",
  "plans": {
    "go":   { "deepseek-v4-flash": 6 },
    "goat": { "deepseek-v4.1-flash": 100 },
    "pro":  { "kimi-k3": 30 },
    "max10": { "tencent-hy4-flash": 150 },
    "max20": { "tencent-hy4-flash": 300 }
  }
}
```

- The generator (`scripts/generate-allowances.ts`) reads the four docs tables (`Model | Input | Output | Cache Read | Cache Write | Monthly credits`), maps display names onto catalog ids, and fails the build on unmapped rows instead of guessing.
- Plans without a per-model table (Ultra, Teams Pro, Provider, Enterprise) resolve to `null` → `—`; the minimum-plan badge still shows.
- Max exposes 10× and 20× columns. The account's derived monthly cap picks the variant (`≈150` → `max10`, `≈300` → `max20`); a settings override wins when the cap is ambiguous.
- An optional setting (`allowances.autoRefresh`, default off) re-scrapes the docs once per day. It uses the same parser as the generator, stores the result in `allowances`, and falls back to the bundled snapshot on any failure. Pages are 700–900 KB each; keep this off by default.

`models.data` is cached for 6 h (`modelMeta` storage) with a bundled `src/data/models-fallback.json` for first run and outage. If both fail, scores are `null` and the table still renders pricing and allowances.

## 5. Provider registration

```ts
ctx.provider.transform(editor => editor.add({
  info: {
    id: "commandcode",
    name: "Command Code",
    activation: "enabled",
    package: "@opencode/ai/providers/openai-compatible",
    integrationID: defaultAccount.integrationID,
    settings: { baseURL: "https://api.commandcode.ai/provider/v1" },
  },
  models: catalog.filter(inPlan).map(toModelConfig),
}))
```

`toModelConfig`:

- `id`: model id with the leading vendor prefix removed (`deepseek/deepseek-v4.1-flash` → `deepseek-v4.1-flash`), lowercased; append `-2`, `-3` on collision.
- `modelID`: original catalog id.
- `name`: `display.label ?? name`.
- `capabilities.tools`: true; `input`: from `inputModalities`; `output`: `["text"]`.
- `limit.context` / `limit.output`: `context_length` / `maxOutputTokens`.
- `variants`: `reasoningEfforts`.
- `cost`: `pricing.inputCost` / `outputCost` / cache read/write.
- `status`: `"active"`, `enabled: true`.

Reload the provider when the default account changes, the catalog version changes, or the effective filtered model set changes. Do not write `opencode.json`.

Catalog caching:

- Fetch unauthenticated at startup and on a timer.
- Honor `refreshAfterSeconds`, clamped to 60–900 s (default 900 s).
- Persist `{ catalogVersion, fetchedAt, models }` in storage.
- Reload the provider only when `catalogVersion` or the filtered set changes.

## 6. Refresh and caching

Quota:

- GUI/TUI requests drive polling; the server does not run a quota timer.
- Poll only while the Panel or TUI status is mounted/visible.
- Default 120 s; settings floor 30 s.
- Immediate refresh on mount, focus, manual command, and when the document becomes visible.
- Coalesce in-flight requests; drop superseded generations.
- Per-leg cache: identity/org 5 min, subscriptions 1 h, credits 30 s, summary 60 s. Failures are not cached.
- Persist the last good snapshot; show `更新于 HH:MM` and a `stale` marker.

Catalog:

- Server timer with `.unref()`, default 15 min (or `refreshAfterSeconds`).
- Does not depend on the panel being open.

Model metadata:

- `models.data` TTL 6 h; manual refresh bypasses the TTL.
- Coalesce in-flight fetches; keep the last good copy on failure.
- Never block quota rendering or the provider registration on this fetch.
- `allowances.autoRefresh` (default off) re-scrapes the plan docs at most once per day; otherwise the bundled snapshot is used.
- The Panel model tab shows `更新于 HH:MM`; a failed refresh marks the scores/allowances stale but keeps the rows.

## 7. RPC surface

One `Rpc.define` id, `commandcode`, with method groups:

```text
accounts.list
accounts.addKey       { integrationID, key, label }
accounts.remove       { id }
accounts.update       { id, label }
accounts.setDefault   { id }
usage.get             { accountID? }        // one or all
models.list           { accountID?, plan? } // in-plan rows merged with scores/allowances
models.refresh        { scope?: "metadata" | "allowances" }
login.begin           { integrationID, label }
login.status          { loginID }
login.cancel          { loginID }
settings.get
settings.update       { patch }
refresh               { accountID? }
```

Events: `accounts.changed`, `usage.updated`, `catalog.updated`, `models.updated`.

All method input/output schemas are portable JSON-schema objects. Errors use stable codes: `invalid_key`, `rate_limited`, `timeout`, `network`, `invalid_response`, `not_found`.

## 8. Desktop GUI

`Panel` (`region: "side"`, tab id `commandcode:quota`):

- Pinned tab, openable from the command palette and the session panel menu.
- Account cards stack vertically. The default account is expanded.
- Card contents follow the screenshot: plan badge, account name, monthly remaining with period dates, purchased/free, 5-hour and weekly meters with reset times, requests, success rate, spend, tokens.
- Each card has an overflow menu: refresh, set as default, copy account id, open `https://commandcode.ai/<org.login|userName>/settings/usage`, manage accounts.
- Partial data: show `—` for missing sections and a small error row; never blank the whole card.

Model tab (same Panel, segmented control `额度 / 模型`, default `额度`):

- Loaded lazily on first switch; the quota cards stay mounted.
- Header: plan selector (`默认账号 · GOAT` by default; other accounts/plans preview the table only), search box, refresh button, `更新于 HH:MM`.
- Columns: `模型` (name + minimum-plan badge), `额度`, `Intelligence`, `Coding`, `上下文`, `输入`, `缓存读`, `输出` (last three `$/M`). The first two columns are frozen; the rest scroll horizontally.
- Row click opens a detail popover: full display name, aliases, caps (text/vision/reasoning), release date, max output, and the raw catalog id.
- Default sort: allowance desc → Intelligence desc → name asc; `null` always last. Clicking a header sorts by that column and toggles direction; a header menu offers "恢复默认". The choice persists per plan in settings.
- Only in-plan models are listed. An empty plan (no subscription yet, or unknown plan) shows a short explanation instead of an empty grid.
- Missing scores or allowances render `—`; the row keeps its pricing and context.

`SettingsPage` id `commandcode`:

- Accounts: add (paste key or browser login), rename, remove, set default, masked key (last 4), status.
- Refresh: interval, visible-only toggle.
- Models: filter-by-plan toggle, allowlist / visibility overrides, score columns toggle, allowance auto-refresh, Max 10×/20× override, restore default sort.
- Advanced: API base, timeout, import from legacy auth files.
- About: version, links.

`ComposerPill`: `CC 5h 12% · W 8% · M 68%`, tone warning ≥80%, danger ≥100%; aggregated for the default account.

Commands: refresh, open panel, open settings, browser login.

Language: Chinese default, English catalog; follow the OpenCode locale where available.

## 9. TUI

- Register a compact status contribution in `prompt.footer.status`: `CC 5h 12% · W 8%`.
- Same 120 s visible polling against the server RPC; warning/danger tones.
- A `/commandcode` server command for status, refresh, login instructions, and account list.
- No full-screen page in v1.

## 10. Storage keys

Server `ctx.storage` (plugin-scoped, non-secret):

| Key | Contents |
|---|---|
| `accounts` | `AccountSlot[]` |
| `settings` | refresh interval, filter flags, allowlist, API base, timeout, model sort, Max variant |
| `snapshots` | last good snapshot per account id |
| `catalog` | `{ catalogVersion, fetchedAt, models }` |
| `modelMeta` | `{ fetchedAt, models }` from `models.data` |
| `allowances` | optional refreshed allowance table; bundled snapshot is the fallback |

In-memory only: org id per key, in-flight requests, login sessions, rate-limit deadlines.

## 11. Errors and privacy

- 401 → mark slot `invalid-key`, stop auto-retry until re-login, surface a Settings action.
- 429 → parse `{ rateLimit: { window, reset } }`, show reset time, back off until reset.
- 5xx / transport → one retry, then stale snapshot.
- Timeout → no retry (25 s already); mark stale.
- Never log `Authorization`, keys, or full response bodies.
- Snapshots store no credential and no email. Account label defaults to `userName`.
- No telemetry. The only outbound hosts are the configured API base and the browser sign-in URL.

## 12. Project layout

```text
package.json
tsconfig.json
vite.config.ts
README.md
GLOSSARY.md
AGENTS.md
docs/
  design.md
  adr/
src/
  server/
    plugin.ts        # Plugin.define; wiring
    accounts.ts      # slots, credential store, default switch
    commandcode.ts   # HTTP client, caches, defensive parsing
    derive.ts        # snapshot derivation
    login.ts         # loopback browser sign-in
    provider.ts      # provider transform, model mapping, plan filter
    modeldata.ts     # models.data turbo-stream adapter, merge, cache
    allowances.ts    # bundled allowance snapshot, optional docs refresh
    refresh.ts       # coalescing, TTLs, catalog timer
    settings.ts      # storage-backed settings
  rpc/
    index.ts         # Rpc.define + schemas + events
  gui/
    index.tsx        # Plugin.define; Panel, SettingsPage, ComposerPill, Command
    panel.tsx
    settings.tsx
    components/
    i18n/zh.ts
    i18n/en.ts
  tui/
    index.ts
  shared/
    types.ts
    plans.ts
    models.ts         # row merge types, sort comparators
  data/
    allowances.json   # generated from docs plan pages
    models-fallback.json
tests/
  derive.test.ts
  plans.test.ts
  api.test.ts
  login.test.ts
  modeldata.test.ts
  allowances.test.ts
  sort.test.ts
scripts/
  generate-allowances.ts
```

Runtime dependency: `turbo-stream@2.4.x` (pin the minor used by the decode fixture). A small HTML table parser is only needed for the optional docs refresh; prefer a tiny dependency over a full DOM.

`package.json` exports:

```json
{
  "exports": {
    ".": "./src/server/plugin.ts",
    "./server": "./src/server/plugin.ts",
    "./rpc": "./src/rpc/index.ts",
    "./tui": "./src/tui/index.ts",
    "./gui-experimental": "./dist/gui-experimental.cjs"
  }
}
```

Build: `vite build` with `gui()` from `@opencode/plugin/gui/vite`, producing `dist/gui-experimental.cjs`.

Verification commands:

```text
npm run typecheck   # tsc --noEmit
npm test            # vitest run
npm run build       # vite build (GUI bundle)
npm run check       # typecheck + test + build
```

## 13. Testing

No live API calls in tests.

- Derivation fixtures for the four endpoints: wrapped and unwrapped responses, `resetAt` in seconds and milliseconds, missing summary, partial failures, unknown plan id.
- Plan-filter tests across all ranks and fail-open cases.
- API client tests with mocked `fetch`: timeout classification, 401/429 envelopes, retry rules, envelope normalization.
- Login tests: state mismatch, oversize body, timeout, port fallback.
- Settings defaults and storage round-trips.
- Provider model mapping: prefix stripping, collision suffixes, cost/variant mapping.
- `models.data` decode fixture: turbo-stream round-trip, partial scores, unknown/missing fields.
- Model merge: catalog-first precedence, `apiId` → `id` → name fallback, null scores survive.
- Allowance snapshot: docs table parsing, name→id mapping, Max 10×/20× selection, unknown plan → `null`.
- Sort: default composite, header toggles, nulls last, stable name tie-break.
- Fallback chain: live `models.data` → bundled snapshot → null scores, without dropping pricing rows.

## 14. Milestones

1. Scaffold: package manifest, TypeScript, Vite GUI build, exports, README stub.
2. Shared types, plan map, derivation, tests.
3. Command Code HTTP client, caches, fixtures, tests.
4. Server plugin: integration, accounts, storage, settings, RPC.
5. Provider registration, catalog refresh, plan filtering.
6. Model metadata: `models.data` adapter, allowance snapshot + generator, merge, sort comparators.
7. Desktop GUI: Panel (quota cards + model table), SettingsPage, ComposerPill, commands, i18n.
8. Browser sign-in.
9. TUI status + command.
10. Docs, README, `0.1.0` release.

## 15. Risks and open questions

- **Provider reload on default switch** may disrupt sessions. Fallback: provider pinned to primary; other accounts display-only.
- **Integration removal semantics**: confirm `editor.remove` drops the stored credential, or add explicit revocation handling.
- **Undocumented `/alpha/*` routes**: field drift is expected; parse defensively, never throw, keep last-good snapshots.
- **Slow legs**: subscriptions and summary take 8–18 s. Overlapping polls are prevented by coalescing; 120 s is the floor for comfort.
- **OpenCode docs drift**: build against the installed 2.2.5 typings, not the docs site (`ctx.icons`, `SettingsLayout`, `SettingsSection` do not exist).
- **Desktop-only GUI**: the web app does not load GUI plugins.
- **Multiple accounts with different plans**: model filtering and the table use the default account's plan; the header selector previews another plan for the table only.
- **Monthly cap formula**: `remaining + spend` matches the GOAT screenshot; verify against accounts with purchased/free credits.
- **TUI TypeScript entry**: confirm the host loads `./tui` source the same way it loads `./server`.
- **Unofficial `models.data`**: a React Router turbo-stream route with no contract. Isolate it in `modeldata.ts`, pin `turbo-stream@2.4.x`, keep a bundled fallback, and never fail the Panel when it breaks.
- **Allowance docs scraping**: the `Monthly credits` tables are HTML and change with pricing. The build-time generator must fail on unmapped rows; runtime refresh stays opt-in and falls back to the shipped snapshot.
- **Partial score coverage**: only 74/107 models have Intelligence and 50/107 have Coding. `—` and nulls-last sorting are the normal path, not an error state.
- **Max 10×/20× ambiguity**: `individual-max` does not name the variant. Infer `max10`/`max20` from the derived monthly cap (~150/~300) and expose a settings override.
- **Plans without allowance tables**: Ultra, Teams Pro, Provider, and Enterprise show `—`; only the minimum-plan badge is meaningful there.
- **Purchased/free credits**: assumed to top up quota rather than unlock models; verify against a real account before enforcing Q18 strictly.
- **Plan-name mismatch**: docs use `Go/GOAT/Pro/Max`, the API uses `individual-*`. Keep a single normalization table and test every id.
