import { useRef, useState } from "react";
import { Bookmark, Copy, Pencil, Plus, Trash2, Upload } from "lucide-react";
import { api, errorText } from "./api";
import { Empty, ErrorBox, Field, Loading, date, useResource } from "./ui";
import { QueryBuilder } from "./QueryBuilder";
import { extractAttributes } from "./query";
import { exportPresetsJson, parseImportPresetsJson } from "./presets";
import type { Flagset, TargetPreset, Team } from "./types";

export function TargetPresetsPanel({
  teamId,
  presets,
  loading,
  loadError,
  editable,
  attributes,
  initialDraft,
  reload,
  onApply,
}: {
  teamId: string;
  presets: TargetPreset[];
  loading?: boolean;
  loadError?: string;
  editable: boolean;
  attributes: string[];
  initialDraft?: { name: string; query: string };
  reload: () => void;
  onApply?: (preset: TargetPreset) => void;
}) {
  const [editingId, setEditingId] = useState<string | undefined>();
  const [name, setName] = useState(initialDraft?.name ?? "");
  const [description, setDescription] = useState("");
  const [query, setQuery] = useState(initialDraft?.query ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [showImport, setShowImport] = useState(false);
  const [importText, setImportText] = useState("");
  const formRef = useRef<HTMLElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);

  function resetDraft() {
    setEditingId(undefined);
    setName("");
    setDescription("");
    setQuery("");
    setError("");
  }

  async function handleSavePreset() {
    const trimmedName = name.trim();
    const trimmedQuery = query.trim();
    if (!trimmedName) {
      setError("Preset name is required.");
      return;
    }
    if (!trimmedQuery) {
      setError("Preset query is required.");
      return;
    }
    setBusy(true);
    setError("");
    setStatus("");
    try {
      if (editingId) {
        await api<TargetPreset>(`/target-presets/${editingId}`, "PATCH", {
          name: trimmedName,
          description: description.trim(),
          query: trimmedQuery,
        });
        setStatus(`Updated preset "${trimmedName}".`);
      } else {
        await api<TargetPreset>(`/teams/${teamId}/target-presets`, "POST", {
          name: trimmedName,
          description: description.trim(),
          query: trimmedQuery,
        });
        setStatus(`Saved preset "${trimmedName}".`);
      }
      resetDraft();
      reload();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete(preset: TargetPreset) {
    setBusy(true);
    setError("");
    setStatus("");
    try {
      await api(`/target-presets/${preset.id}`, "DELETE");
      if (editingId === preset.id) resetDraft();
      setStatus(`Deleted preset "${preset.name}".`);
      reload();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  async function handleImport() {
    setBusy(true);
    setError("");
    setStatus("");
    try {
      const drafts = parseImportPresetsJson(importText);
      let added = 0;
      let updated = 0;
      for (const draft of drafts) {
        const match = presets.find(
          (p) => p.name.toLowerCase() === draft.name.toLowerCase(),
        );
        if (match) {
          await api(`/target-presets/${match.id}`, "PATCH", draft);
          updated += 1;
        } else {
          await api(`/teams/${teamId}/target-presets`, "POST", draft);
          added += 1;
        }
      }
      setStatus(`Imported ${added} new, ${updated} updated.`);
      setImportText("");
      setShowImport(false);
      reload();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <ErrorBox error={error || loadError || ""} />
      {status && (
        <p className="notice" role="status">
          {status}
        </p>
      )}
      {editable ? (
        <section className="panel preset-form" ref={formRef}>
          <h3>
            <Bookmark size={16} />{" "}
            {editingId ? "Edit target preset" : "Save target preset"}
          </h3>
          <div className="form-grid">
            <Field label="Preset name">
              <input
                ref={nameRef}
                aria-label="Preset name"
                placeholder="e.g. Internal QA"
                value={name}
                disabled={busy}
                onChange={(e) => setName(e.target.value)}
              />
            </Field>
            <Field label="Description (optional)">
              <input
                aria-label="Preset description"
                placeholder="Who does this target?"
                value={description}
                disabled={busy}
                onChange={(e) => setDescription(e.target.value)}
              />
            </Field>
          </div>
          <QueryBuilder
            value={query}
            attributes={attributes}
            onChange={setQuery}
          />
          <div className="actions">
            <button
              type="button"
              className="primary"
              disabled={busy}
              onClick={handleSavePreset}
            >
              <Plus size={15} />{" "}
              {busy
                ? "Saving…"
                : editingId
                  ? "Update preset"
                  : "Save preset"}
            </button>
            {editingId && (
              <button type="button" disabled={busy} onClick={resetDraft}>
                Cancel edit
              </button>
            )}
          </div>
        </section>
      ) : (
        <p className="notice">
          Read-only access. Ask a team admin for editor permissions to manage
          presets.
        </p>
      )}

      <section>
        <div className="section-heading">
          <h3>Saved presets ({presets.length})</h3>
          <div className="actions">
            <button
              type="button"
              disabled={!presets.length}
              onClick={async () => {
                const json = exportPresetsJson(presets);
                try {
                  await navigator.clipboard.writeText(json);
                  setStatus("Copied presets JSON to clipboard.");
                } catch {
                  setImportText(json);
                  setShowImport(true);
                  setStatus("Clipboard unavailable — copy the JSON below.");
                }
              }}
            >
              <Copy size={14} /> Export JSON
            </button>
            {editable && (
              <button
                type="button"
                onClick={() => {
                  setShowImport((v) => !v);
                  setError("");
                }}
              >
                <Upload size={14} /> Import JSON
              </button>
            )}
          </div>
        </div>

        {showImport && (
          <div className="panel preset-import">
            <Field
              label="Presets JSON"
              hint='Array of { "name": "...", "query": "...", "description": "..." }'
            >
              <textarea
                aria-label="Presets JSON"
                className="code"
                rows={6}
                value={importText}
                onChange={(e) => setImportText(e.target.value)}
              />
            </Field>
            <div className="actions">
              <button
                type="button"
                className="primary"
                disabled={busy}
                onClick={handleImport}
              >
                Import presets
              </button>
              <button type="button" onClick={() => setShowImport(false)}>
                Close
              </button>
            </div>
          </div>
        )}

        {loading ? (
          <Loading />
        ) : !presets.length ? (
          <Empty title="No target presets yet">
            <p>
              Save common rollout audiences (like Internal QA or Beta customers)
              so everyone on the team can reuse them with one click.
            </p>
          </Empty>
        ) : (
          <div className="preset-list">
            {presets.map((p) => (
              <div className="panel preset-row" key={p.id}>
                <div className="preset-info">
                  <strong>{p.name}</strong>
                  {p.description && <small>{p.description}</small>}
                  <code className="query-preview">{p.query}</code>
                  <small>
                    {p.createdByName ? `By ${p.createdByName} · ` : ""}
                    Updated {date(p.updatedAt)}
                  </small>
                </div>
                <div className="actions">
                  {onApply && (
                    <button type="button" onClick={() => onApply(p)}>
                      Apply
                    </button>
                  )}
                  {editable && (
                    <>
                      <button
                        type="button"
                        aria-label={`Edit preset ${p.name}`}
                        disabled={busy}
                        onClick={() => {
                          setEditingId(p.id);
                          setName(p.name);
                          setDescription(p.description ?? "");
                          setQuery(p.query);
                          setError("");
                          formRef.current?.scrollIntoView({ block: "start" });
                          nameRef.current?.focus();
                        }}
                      >
                        <Pencil size={14} />
                      </button>
                      <button
                        type="button"
                        aria-label={`Delete preset ${p.name}`}
                        disabled={busy}
                        onClick={() => handleDelete(p)}
                      >
                        <Trash2 size={14} />
                      </button>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </>
  );
}

export function TargetPresets({
  team,
  flagsets,
  editable,
}: {
  team: Team;
  flagsets: Flagset[];
  editable: boolean;
}) {
  const resource = useResource(
    () => api<TargetPreset[]>(`/teams/${team.id}/target-presets`),
    [team.id],
  );
  const attributes = [
    ...new Set(flagsets.flatMap((fs) => extractAttributes(fs))),
  ];
  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">REUSABLE TARGETING / {team.name}</span>
          <h1>Target presets</h1>
          <p>
            Shared audience queries saved for your team. Applying a preset
            copies its query into a flag&apos;s targeting rule without coupling
            future edits.
          </p>
        </div>
      </div>
      <TargetPresetsPanel
        teamId={team.id}
        presets={resource.data ?? []}
        loading={resource.loading}
        loadError={resource.error}
        editable={editable}
        attributes={attributes}
        reload={resource.reload}
      />
    </>
  );
}
