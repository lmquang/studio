import { useState } from "react";
import { Bookmark, Copy, Pencil, Plus, Trash2, Upload } from "lucide-react";
import { Empty, ErrorBox, Field, Modal } from "./ui";
import { QueryBuilder } from "./QueryBuilder";
import {
  exportPresetsJson,
  importPresetsJson,
  removePreset,
  upsertPreset,
  type TargetPreset,
} from "./presets";

export function TargetPresetsModal({
  presets,
  attributes,
  initialDraft,
  onSave,
  onApply,
  close,
}: {
  presets: TargetPreset[];
  attributes: string[];
  initialDraft?: { name: string; query: string };
  onSave: (next: TargetPreset[]) => void;
  onApply?: (preset: TargetPreset) => void;
  close: () => void;
}) {
  const [editingId, setEditingId] = useState<string | undefined>();
  const [name, setName] = useState(initialDraft?.name ?? "");
  const [description, setDescription] = useState("");
  const [query, setQuery] = useState(initialDraft?.query ?? "");
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [showImport, setShowImport] = useState(false);
  const [importText, setImportText] = useState("");

  function resetDraft() {
    setEditingId(undefined);
    setName("");
    setDescription("");
    setQuery("");
    setError("");
  }

  function handleSavePreset() {
    setError("");
    setStatus("");
    try {
      const next = upsertPreset(presets, {
        id: editingId,
        name,
        description,
        query,
      });
      onSave(next);
      setStatus(editingId ? `Updated preset "${name.trim()}".` : `Saved preset "${name.trim()}".`);
      resetDraft();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to save preset.");
    }
  }

  function handleImport() {
    setError("");
    setStatus("");
    try {
      const res = importPresetsJson(importText, presets);
      onSave(res.presets);
      setStatus(`Imported ${res.added} new, ${res.updated} updated.`);
      setImportText("");
      setShowImport(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Invalid preset JSON.");
    }
  }

  return (
    <Modal title="Target presets" close={close}>
      <p className="muted">
        Reusable audience queries stored in this browser per team. Applying a
        preset copies its query into a targeting rule; editing a preset later
        never changes existing flags.
      </p>
      <ErrorBox error={error} />
      {status && (
        <p className="notice" role="status">
          {status}
        </p>
      )}

      <section className="panel preset-form">
        <h3>
          <Bookmark size={16} />{" "}
          {editingId ? "Edit preset" : "Save target preset"}
        </h3>
        <div className="form-grid">
          <Field label="Preset name">
            <input
              aria-label="Preset name"
              placeholder="e.g. Internal QA"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </Field>
          <Field label="Description (optional)">
            <input
              aria-label="Preset description"
              placeholder="Who does this target?"
              value={description}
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
          <button type="button" className="primary" onClick={handleSavePreset}>
            <Plus size={15} /> {editingId ? "Update preset" : "Save preset"}
          </button>
          {editingId && (
            <button type="button" onClick={resetDraft}>
              Cancel edit
            </button>
          )}
        </div>
      </section>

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
            <button
              type="button"
              onClick={() => {
                setShowImport((v) => !v);
                setError("");
              }}
            >
              <Upload size={14} /> Import JSON
            </button>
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
              <button type="button" className="primary" onClick={handleImport}>
                Import presets
              </button>
              <button type="button" onClick={() => setShowImport(false)}>
                Close
              </button>
            </div>
          </div>
        )}

        {!presets.length ? (
          <Empty title="No target presets yet">
            <p>
              Save common rollout audiences (like Internal QA or Beta customers)
              above to apply them with one click.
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
                </div>
                <div className="actions">
                  {onApply && (
                    <button
                      type="button"
                      onClick={() => {
                        onApply(p);
                        close();
                      }}
                    >
                      Apply
                    </button>
                  )}
                  <button
                    type="button"
                    aria-label={`Edit preset ${p.name}`}
                    onClick={() => {
                      setEditingId(p.id);
                      setName(p.name);
                      setDescription(p.description ?? "");
                      setQuery(p.query);
                      setError("");
                    }}
                  >
                    <Pencil size={14} />
                  </button>
                  <button
                    type="button"
                    aria-label={`Delete preset ${p.name}`}
                    onClick={() => {
                      onSave(removePreset(presets, p.id));
                      if (editingId === p.id) resetDraft();
                    }}
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </Modal>
  );
}
