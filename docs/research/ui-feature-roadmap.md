# GO Feature Flag Studio — UI Feature Research & Roadmap

Research into missing and high-leverage UI features for **GO Feature Flag Studio**, grounded in:
1. Primary source inspection of Studio's frontend (`webui/src/`) and Management API (`server/management/`).
2. Primary struct/API definitions from `github.com/thomaspoignant/go-feature-flag/modules/core v0.7.1` (`dto.DTO`, `flag.InternalFlag`, `flag.Rule`) and GO Feature Flag Relay Proxy documentation (`gofeatureflag.org`).
3. Comparative workflow analysis against open-source feature flag control planes (Flipt, Unleash, GrowthBook, and OpenFeature CLI).

---

## 1. Current Baseline (What Studio UI Already Ships)

| Area | Implemented Today | Source |
|---|---|---|
| Auth & Tenancy | OIDC cookie login, mono/multi-company onboarding, company/team CRUD & RBAC (`viewer`, `editor`, `admin`, `superAdmin`) | `webui/src/App.tsx`, `webui/src/Administration.tsx` |
| Flagsets & Keys | Flagset CRUD, `evaluationContextEnrichment` JSON, `defaultTestingEvaluationContext` JSON, masked Relay Proxy API keys | `webui/src/Administration.tsx#L185-L522` |
| Flags List | Search by name, filter by flagset/status/type/single-tag/owner, sort by `updated`/`name`/`state`, toggle enable/disable, duplicate, delete | `webui/src/Flags.tsx#L21-L324` |
| Flag Editor | Visual editor for variations, ordered `targeting` rules, single/percentage/progressive outcomes, `metadata.tags`, plus raw `Advanced JSON` | `webui/src/FlagEditor.tsx#L22-L467` |
| Review, Eval & History | Side-by-side JSON pre-publish review, saved-version evaluation (`POST /flags/:id/evaluate`), version history & rollback | `webui/src/FlagEditor.tsx#L608-L823` |
| Audit Log | Filter by team, action, date range, raw flag UUID; side-by-side `before`/`after` JSON modal | `webui/src/Audit.tsx#L16-L167` |

---

## 2. Tier 1 — Pure Frontend Wins (Existing APIs & GOFF Payload Schema, Zero Backend Changes)

### 2.1 Visual Controls for All Native GOFF Core Fields
`ParseFlagPayload` (`server/management/model/flag.go#L64-L75`) validates against `coredto.DTO` (`go-feature-flag/modules/core/dto`), which already supports several first-class fields currently hidden behind the raw JSON textarea (`TODOS.md#L22`):
- **Scheduled Rollout Timeline Builder (`scheduledRollout`)**: Visual step editor with date/time pickers (`datetime-local` → RFC3339), rule overrides matched by `rule.name`, and chronological step preview. Backend already validates every step via `flagAt` (`server/management/model/flag.go#L653-L674`).
- **Experimentation Window (`experimentation.start` / `experimentation.end`)**: Dedicated start/end datetime pickers with active/upcoming/ended status badges (`server/management/model/flag.go#L702-L704`).
- **Custom Bucketing Key (`bucketingKey`)**: Input field in percentage/progressive rules or flag settings so teams can bucket consistently by `companyId` / `teamId` / `orgId` instead of `targetingKey` (`dto.DTO.BucketingKey`).
- **Event Tracking Toggle (`trackEvents`)**: Explicit checkbox (`default: true`) to control whether Relay Proxy exporters emit evaluation events for the flag (`dto.DTO.TrackEvents`).
- **Structured Metadata Editor (`metadata`)**: Dedicated fields for `description`, `prUrl` / `issueUrl`, and custom key-value pairs alongside `tags`, while preserving JSON key insertion order (`server/management/model/flag.go#L528-L600`).
- **In-Place Variation Renaming**: `FlagEditor.tsx#L315-L318` currently forces users into raw JSON to rename variation keys. A rename control in Visual mode can atomically rewrite references across `defaultRule`, `targeting`, and `scheduledRollout`.

### 2.2 Visual Targeting Rule & Query Builder (`nikunjy/rules` + `JSONLogic`)
GOFF core supports two query syntaxes (`server/management/go.mod#L54,L96`, `flag.Rule.GetQueryFormat()`):
- **Condition Builder for `nikunjy/rules`**: Clause builder supporting operators (`eq`, `ne`, `lt`, `le`, `gt`, `ge`, `co`, `sw`, `ew`, `in`, `pr`, `not`) joined by `and`/`or`, with attribute autocomplete seeded from the flagset's `defaultTestingEvaluationContext` and `evaluationContextEnrichment`.
- **JSONLogic Mode Toggle**: Switch between `nikunjy/rules` expression syntax and structured `JSONLogic` (note: `flag.Rule` auto-detects format from `query`; `DisallowUnknownFields` rejects unknown rule keys, so `types.ts#L39` `queryFormat` should not be serialized).

### 2.3 Relay Proxy, OpenFeature CLI & SDK Onboarding Drawer ("Connect Flagset")
Studio's database exposes `goff_flags` (`server/management/db/migrations/0001_init.sql#L169-L182`) keyed by `flagset = <flagset_uuid>`, and auto-injects `metadata.flagType` for OpenFeature CLI (`server/management/model/flag.go#L366-L391`). Yet `Flagsets` (`webui/src/Administration.tsx#L218-L286`) does not even show the **Flagset UUID**!
- Display copyable **Flagset ID (UUID)** on Flagset cards and settings.
- Generate ready-to-paste **`goff-proxy.yaml`** snippets (`flagSets` config with PostgreSQL retriever `SELECT flag_name, config FROM goff_flags WHERE flagset = '<uuid>'`, `apiKeys`, and `evaluationContextEnrichment`).
- Add per-flag **"Use in Code" snippets** for OpenFeature SDKs (Go, TypeScript/React, Python, Java, .NET) using the inferred `flagType` (`boolean`, `string`, `integer`, `float`, `object`) and OFREP `curl` test commands.

### 2.4 Wire Up Already-Built Backend Endpoints & Query Parameters
Several Management API capabilities in `server/management/` are currently unused by `webui/`:
- **Member Picker Dropdowns**: Call `GET /teams/:id/addable-members` (`server/management/api/routes_teams.go#L18`) when adding team members and `GET /companies/:companyId/members` when assigning a new team's first admin, replacing error-prone manual email typing (`webui/src/Administration.tsx#L131-L140,L640-L650`).
- **Multi-Tag Filter & Sort Direction**: `GET /teams/:teamId/flags` already supports comma-separated multi-tag AND filtering (`tags=a,b`) and `order=asc|desc` (`server/management/handler/flag.go#L86,L93`), whereas `Flags.tsx` only exposes single-tag select and fixed sort order.
- **Explicit `int` vs `float` Creation**: `Flags.tsx#L124` filters by `int` and `float`, but `CreateFlag` (`Flags.tsx#L429`) only offers `"number"` (defaulting to `[1, 0]`, inferred as `int`). Splitting or letting users pick `integer` vs `float` avoids immutable-type surprises.
- **Richer Audit Log Filtering & Deep Links**: `GET /audit` already supports `companyId`, `flagsetId`, and `actorId` (`server/management/handler/audit.go#L43-L47`), and returns `metadata`. Add flagset/actor dropdowns, human-readable resource links instead of raw UUIDs, and a "View in Audit Log" link from `FlagEditor` and `Flagsets`.

### 2.5 Line-by-Line Semantic Diff & cross-Flagset Flag Promotion
- **Unified / Split Diff Viewer**: Replace full side-by-side JSON dumps in Review, Version History, and Audit modals (`webui/src/FlagEditor.tsx#L653-L662,L792-L795`, `Audit.tsx#L153-L162`) with highlighted line diffs + human-readable rule change summaries (e.g., *"Default rule `on` 20% → 50%"*).
- **Promote / Compare Across Flagsets**: Since `staging` and `production` are modeled as separate Flagsets in a Team (`webui/README.md#L36`), add a **Flagset Matrix / Compare view** showing which flags exist in `staging` vs `production`, highlighting payload drift, and offering a 1-click **"Copy / Promote to Flagset…"** flow (using existing `GET /flags/:id` + `POST /flagsets/:id/flags` or `PUT /flags/:id`).

### 2.6 Deep-Linkable URLs, Saved Context Presets & Keyboard UX
- **URL Routing for Deep Links**: Currently `window.location.hash` only tracks top-level views (`#flags`, `#flagsets`, `#audit` in `App.tsx#L94-L96`). Encoding team, flagset, selected flag, tab, and active filters in the URL allows sharing links to a specific flag or audit query in Slack/PRs.
- **Date-Time Pickers with Timezone Preview**: Progressive rollout currently requires raw ISO-8601 string typing (`FlagEditor.tsx#L107-L124`). Replace with `datetime-local` + UTC/local toggle + visual ramp progress bar showing current interpolated percentage right now.

---

## 3. Tier 2 — Full-Stack Studio Features (UI + Targeted Management API Additions)

### 3.1 Draft (Unpublished) & Time-Travel Flag Evaluation Playground
Today `POST /flags/:id/evaluate` (`server/management/handler/flag.go#L278`) only evaluates the **saved** flag in Postgres (`FlagEditor.tsx#L720-L721`: *"Your unpublished edits are not evaluated"*).
- **Proposed Feature**: Add `POST /flagsets/:flagsetId/evaluate-draft` (or optional `payload` + `at` timestamp on evaluate) using the existing pure `model.EvaluateFlag` (`server/management/model/evaluation.go#L55`) and `flagAt` (`model/flag.go#L799`).
- **UI**: Live "Playground" panel next to the visual editor that evaluates **unsaved drafts**, simulates **future timestamps** (to preview `progressiveRollout`, `scheduledRollout`, and `experimentation` transitions!), supports **saved personas/contexts** per flagset, and highlights **which exact targeting rule matched**.

### 3.2 Optimistic Concurrency Control & Conflict Merge UI
Tracked in `TODOS.md#L20`: `PUT /flags/:id` and rollback can race between concurrent editors.
- **Proposed Feature**: Add `expectedVersion` / `If-Match` check inside the DB transaction (`409 Conflict` returning the latest server `Flag`), paired with a 3-way conflict diff modal in `FlagEditor` so users don't lose work when a teammate publishes first.

### 3.3 Reusable Targeting Segments (Team-Scoped)
In Unleash, Flipt, and GrowthBook, **Segments** prevent copy-pasting complex queries (`email ew "@acme.com" or userId in [...]`) across 30 flags and drifting out of sync.
- **Proposed Feature**: `segments` table scoped to `team_id` storing reusable `nikunjy/rules` or list constraints. On publish/export into `goff_flags`, Studio either compiles segment references into standard GOFF `targeting` queries (keeping 100% compatibility with unmodified GOFF Relay Proxy!) or updates dependent flags transactionally with impact preview.

### 3.4 Bulk Import / Export (`flags.goff.yaml` / `.json` / `.toml` + OpenFeature Manifest)
Existing GO Feature Flag users store flags in YAML/JSON/TOML files (`gofeatureflag.org`). Migrating to Studio one modal at a time is high friction.
- **Proposed Feature**:
  - **Import Wizard**: Upload a GOFF `.yaml`/`.json` file into a Flagset with dry-run validation (`ParseFlagPayload` + `ValidateFlagPayload`), create/overwrite preview, and single-transaction import.
  - **Export**: Download a Flagset as GOFF YAML/JSON or an **OpenFeature CLI manifest** (`openfeature generate`) for strongly-typed SDK codegen.

### 3.5 Stale Flag & Lifecycle Hygiene Indicators
Inspired by GrowthBook's stale-flag heuristics and `flag_versions` / `flags` timestamps already in PostgreSQL:
- Surface **Stale / Ready-for-Cleanup badges** in `Flags.tsx` when:
  - A flag has had `0` changes for >30 days and serves 100% of a single variation with `0` targeting rules.
  - A `progressiveRollout` or `experimentation.end` date has already finished in the past.
  - A flag is `disabled` for >30 days.
- Add flag lifecycle states (`active`, `permanent` — e.g. kill-switches/ops toggles exempt from staleness, `deprecated`).

### 3.6 Change Requests / Peer Approval & Scheduled Publish
For production flagsets (`flagset.requireApproval = true`), editors open a **Change Request** (diff + comment + optional reviewer) that another editor/admin approves before `current_version_id` advances, instead of mutating live traffic immediately.

---

## 4. Tier 3 — GOFF Relay Proxy & Ecosystem Integrations

### 4.1 Native HTTP Retriever & Webhook Refresh Endpoint
Currently Relay Proxy reads directly from Studio's PostgreSQL `goff_flags` view (`0001_init.sql#L169`). Not every Relay Proxy deployment has direct network access to Studio's PostgreSQL 18 instance.
- Expose a Relay-Proxy-authenticated HTTP retriever endpoint (`Authorization: Bearer <flagset_api_key>`) returning the flagset's GOFF configuration with `ETag` / `Last-Modified`, plus outbound webhook triggers to Relay Proxy `/admin/v1/info` / refresh endpoints when a flag is published.

### 4.2 Notifiers & Change Webhooks (Slack / Discord / GitHub / Generic Webhook)
Trigger outbound notifications from Studio whenever a flag is toggled, updated, or rolled back in critical flagsets, matching GOFF's notifier ecosystem.

### 4.3 Live Evaluation Telemetry & Rollout Health
GOFF Relay Proxy exporters (OpenTelemetry, Prometheus, Webhook, S3/Parquet) track evaluation counts and variations served.
- Ingest lightweight aggregated evaluation counts per `(flagset, flag, variation, hour)` (or query Prometheus/OTel metrics) to show **"Evaluated 14.2k times in last 24h"** vs **"Never evaluated (safe to remove?)"** directly on `Flags.tsx` and `FlagEditor.tsx`.

---

## 5. Recommended Implementation Sequence

| Priority | Feature | Effort | User Impact |
|---|---|---|---|
| **P0 (Quick Win)** | Flagset UUID display + Relay Proxy YAML & OpenFeature SDK snippet generator | S (UI only) | Unblocks connecting Relay Proxy & SDKs without DevTools |
| **P0 (Quick Win)** | Wire existing APIs: `/addable-members` picker, multi-tag filter, sort order, `int`/`float` create, audit filters/links | S (UI only) | Eliminates sharp UX edges using backend code already shipped |
| **P1 (Core GOFF)** | Visual forms for `scheduledRollout`, `experimentation`, `bucketingKey`, `trackEvents`, `metadata`, variation rename | M (UI only) | Achieves 100% visual parity with GOFF `v0.7.1` schema (`TODOS.md`) |
| **P1 (Core UX)** | Line-diff viewer + Cross-Flagset Compare & Promote (`staging` → `prod`) + Deep-linkable URLs | M (UI only) | Solves day-to-day multi-environment release workflows |
| **P1 (Safety)** | Draft & time-travel Evaluation Playground + rule-match highlighting + `expectedVersion` CAS (`TODOS.md`) | M (UI + API) | Lets engineers test unsaved rules & scheduled ramps safely |
| **P2 (Adoption)** | YAML/JSON Flagset Import/Export + OpenFeature CLI manifest download | M (UI + API) | Seamless migration for existing file-based GOFF users |
| **P2 (Scale)** | Visual Query Builder (`nikunjy/rules` + `JSONLogic`) + Reusable Team Segments + Stale Flag Detection | L (UI + API) | Scales Studio to non-Go users and large flag inventories |
| **P3 (Enterprise)** | HTTP Retriever endpoint, Evaluation Telemetry ("last seen"), Change Approvals & Slack/Webhook Notifiers | L (Full-stack) | Production governance & observability |
