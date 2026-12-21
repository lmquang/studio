# GO Feature Flag Studio — User Guide

This guide explains how to manage feature flags, targeting rules, flagsets, and releases in **GO Feature Flag Studio**.

---

## 1. Roles and Workspace Hierarchy

Studio organizes resources in four levels:

```text
Company → Team → Flagset → Feature Flag
```

| Role | Scope | Capabilities |
|---|---|---|
| **Super admin** | Global | Full access to all companies, teams, flagsets, flags, and audit logs. |
| **Company admin** | Company | Manage company settings/members, create teams, and inherits `admin` on every team in the company. |
| **Team admin** | Team | Manage team members/roles, edit/delete flagsets, create/revoke Relay Proxy API keys, and manage flags. |
| **Team editor** | Team | Create flagsets, read Relay Proxy API keys, and create/edit/toggle/rollback/delete/promote flags. |
| **Team viewer** | Team | Read-only access to flags, version history, test evaluation, and scoped audit logs. Cannot view API keys. |

---

## 2. Managing Flagsets & Connecting Relay Proxy

A **Flagset** is an isolated collection of flags (for example `staging`, `production`, or an individual service).

1. Open **Flagsets** in the sidebar and click **Create flagset**.
2. Optionally configure:
   - **Evaluation context enrichment**: JSON key-value pairs merged into every evaluation (enrichment wins on key collision).
   - **Default test context**: default evaluation context pre-filled in **Test evaluation** and used to autocomplete attributes in the **Query Builder**.
3. Copy the **Flagset ID (UUID)** directly from the flagset card, or open **Settings & keys** to:
   - Create, reveal, copy, or revoke **Relay-proxy API keys**.
   - Copy the generated **`goff-proxy.yaml`** snippet under **Connect Relay Proxy**, which targets Studio's `goff_flags` PostgreSQL view filtered by that Flagset UUID.

---

## 3. Finding and Creating Feature Flags

Open **Feature flags** in the sidebar:

- **Search & filter**: filter by flag key, flagset, enabled/disabled state, value type (`boolean`, `string`, `int`, `float`, `json`), **multiple tags** (AND logic — select tags repeatedly from the dropdown and click chips to remove them), and owner.
- **Sort**: sort by `Recently updated`, `Name`, or `State`, and click the sort-direction icon to toggle ascending/descending order.
- **Create flag**: click **Create flag**, choose an immutable flag key, flagset, and value type (`boolean`, `string`, `integer (int)`, `float`, or `json`), and configure the initial payload.
- **Enable / Disable**: use the status switch on each row. Disabling a flag does **not** serve the `off` variation—SDK callers receive their configured fallback value.

---

## 4. Editing Flags Visually

Click any flag key to open the **Flag Editor** (press `Esc` or click outside the modal to close; unsaved changes prompt for confirmation).

### Variations
- Edit variation values inline according to the flag's type.
- **Rename a variation key** directly in the key input (press `Enter` or blur). Studio automatically updates all references in `defaultRule`, `targeting`, and `scheduledRollout`.

### Targeting Rules & Query Builder
Rules are evaluated top to bottom; use the up/down arrows to reorder or check **Pause this rule** to temporarily skip a rule.

Each rule's **Query** supports three modes:
- **Builder**: visually combine conditions with `AND` / `OR`, optional `not`, attribute autocomplete (seeded from the flagset's test & enrichment contexts), and GOFF `nikunjy/rules` operators (`eq`, `ne`, `co`, `sw`, `ew`, `in`, `gt`, `ge`, `lt`, `le`, `pr`).
- **Expression**: edit the raw `nikunjy/rules` query string directly (e.g. `email ew "@acme.com" and country in ["FR", "US"]`).
- **JSONLogic**: author a JSONLogic object (auto-detected by GOFF, e.g. `{"==":[{"var":"country"},"FR"]}`).

#### Target Presets (Team-Shared, Copy-on-Apply)
To reuse common rollout audiences (such as `Internal QA` or `Beta customers`) across your team without retyping queries:
- Open **Target presets** in the sidebar (or click **Manage presets** inside **Targeting rules**) to create, edit, delete, or import/export presets as JSON. Presets are stored in PostgreSQL per team and audited.
- Click the bookmark icon (**Save as target preset**) on any existing targeting rule to save its query for the team.
- Pick a preset from **Apply preset…** (or click **Apply** inside **Manage presets**) to insert a copy of that rule into the current flag. Editing or deleting a preset later never alters flags that already copied it.

Each rule (and the **Default rule**) can serve:
- **Single variation**
- **Percentage split** (must total 100%)
- **Progressive rollout** (start/finish `datetime-local` pickers, variations, percentages, and a live interpolated progress bar)

### Rollout & Tracking Settings
- **Bucketing key**: optional context attribute (e.g. `companyId`, `teamId`) used for consistent percentage hashing instead of `targetingKey`.
- **Track evaluation events**: toggle whether Relay Proxy exporters emit evaluation events for this flag (enabled by default).
- **Experimentation window**: set `start` and `end` dates to restrict active evaluation to a time window, with an `upcoming` / `running` / `ended` badge.

### Scheduled Rollout Timeline
Under **Scheduled rollout**, click **Add scheduled step** to schedule future overrides (`defaultRule` and/or `disable` state) at specific dates. The chronological timeline shows which steps are already **Active** vs **Scheduled**.

### Metadata & Advanced JSON
- Edit `tags`, `description`, `issueUrl` / `prUrl`, and custom key-value pairs under **Metadata**.
- Switch to **Advanced JSON** anytime for full raw GOFF payload access; switching back preserves all fields.

---

## 5. Review, Test Evaluation, History & Code Snippets

- **Review before publishing**: click **Review changes** to inspect a unified line-by-line diff (`+`/`-`), toggle **Changes only**, read the semantic change summary, add a change comment, and publish.
- **Test evaluation**: runs the saved flag version (including flagset enrichment) through the real GO Feature Flag engine against your JSON evaluation context.
- **History**: browse past versions, inspect the line diff against the current version, and restore any previous payload as a new version.
- **Use in code**: copy typed OpenFeature SDK snippets (**TypeScript**, **Go**, **Python**) matching the flag's type, or an **OFREP `curl`** request.

---

## 6. Comparing & Promoting Across Flagsets

When a team has two or more flagsets (e.g. `staging` and `production`):

1. Open **Compare & promote** in the sidebar.
2. Select a **Source flagset** and **Target flagset**.
3. Filter by status (`Missing in target`, `Differs`, `Summary aligned`, `Target only`) or flag key.
4. Click **Review & promote** (or **Copy to target**) to inspect the full payload diff, optionally sync the enabled/disabled status, add a comment, and publish to the target flagset.

---

## 7. Audit Log & Shareable Links

- Open **Audit log** to filter changes by team, flagset, action (`create`, `update`, `delete`, `rollback`), date range, flag UUID, or actor UUID, and inspect line diffs.
- Jump directly to a scoped audit log from any flag (**View audit log**) or flagset card (**Audit**).
- Copy the browser URL at any time to share a direct link to the active team, view, open flag, editor tab, or active filters.

---

## 8. Local UI Preview Without Backend / Login

To explore or test the UI locally with in-memory sample data (no Postgres, Keycloak, or OIDC login required):

```sh
cd webui
npm run dev:mock
```

Open **http://localhost:5173** (or `http://goff.local:5173`). Reloading the page resets the in-memory mock data.
