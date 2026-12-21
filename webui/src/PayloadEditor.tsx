import { Select } from "./Select";
import { useEffect, useState } from "react";
import { Bookmark, Plus, ArrowUp, ArrowDown, Trash2 } from "lucide-react";
import { api } from "./api";
import { ErrorBox, Field, JsonInput, objectJSON, pretty, useResource } from "./ui";
import {
  experimentationStatus,
  fromDatetimeLocal,
  progressivePercentNow,
  renameVariation,
  toDatetimeLocal,
} from "./payload";
import { ScheduledRolloutEditor } from "./ScheduledRolloutEditor";
import { QueryBuilder } from "./QueryBuilder";
import { extractAttributes } from "./query";
import { TargetPresetsModal } from "./TargetPresetsModal";
import { ruleFromPreset } from "./presets";
import type { Flagset, Payload, Rule, TargetPreset } from "./types";

export function Outcome({
  rule,
  names,
  change,
}: {
  rule: Rule;
  names: string[];
  change: (r: Rule) => void;
}) {
  const mode = rule.progressiveRollout
    ? "progressive"
    : rule.percentage
      ? "percentage"
      : "variation";
  function switchMode(next: string) {
    const r = { ...rule };
    delete r.variation;
    delete r.percentage;
    delete r.progressiveRollout;
    if (next === "variation") r.variation = names[0];
    if (next === "percentage")
      r.percentage = Object.fromEntries(
        names.map((n, i) => [n, i === 0 ? 100 : 0]),
      );
    if (next === "progressive")
      r.progressiveRollout = {
        initial: {
          variation: names[0],
          percentage: 0,
          date: new Date().toISOString(),
        },
        end: {
          variation: names[1] ?? names[0],
          percentage: 100,
          date: new Date(Date.now() + 86400000).toISOString(),
        },
      };
    change(r);
  }
  return (
    <div className="outcome">
      <Field label="Serve">
        <Select value={mode} onChange={(e) => switchMode(e.target.value)}>
          <option value="variation">Single variation</option>
          <option value="percentage">Percentage split</option>
          <option value="progressive">Progressive rollout</option>
        </Select>
      </Field>
      {mode === "variation" && (
        <Field label="Variation">
          <Select
            value={rule.variation ?? ""}
            onChange={(e) => change({ ...rule, variation: e.target.value })}
          >
            {names.map((n) => (
              <option key={n}>{n}</option>
            ))}
          </Select>
        </Field>
      )}
      {mode === "percentage" &&
        names.map((n) => (
          <Field label={`${n} %`} key={n}>
            <input
              type="number"
              min="0"
              max="100"
              step="0.01"
              value={rule.percentage?.[n] ?? 0}
              onChange={(e) =>
                change({
                  ...rule,
                  percentage: {
                    ...rule.percentage,
                    [n]: Number(e.target.value),
                  },
                })
              }
            />
          </Field>
        ))}
      {mode === "progressive" && (
        <>
          {(() => {
            const pct = progressivePercentNow(rule.progressiveRollout);
            return pct !== undefined ? (
              <div className="panel">
                <div className="section-heading">
                  <small>Current interpolated rollout</small>
                  <strong>{pct}%</strong>
                </div>
                <div className="distribution-bar">
                  <span
                    className="variation-color-0"
                    style={{ width: `${Math.min(Math.max(pct, 0), 100)}%` }}
                  />
                </div>
              </div>
            ) : null;
          })()}
          {(["initial", "end"] as const).map((step) => (
            <div className="panel" key={step}>
              <h4>{step === "initial" ? "Start" : "Finish"}</h4>
              <Field
                label="Date"
                hint={rule.progressiveRollout![step].date || "ISO 8601"}
              >
                <input
                  type="datetime-local"
                  required
                  value={toDatetimeLocal(rule.progressiveRollout![step].date)}
                  onChange={(e) => {
                    const iso = fromDatetimeLocal(e.target.value);
                    if (!iso) return;
                    change({
                      ...rule,
                      progressiveRollout: {
                        ...rule.progressiveRollout!,
                        [step]: {
                          ...rule.progressiveRollout![step],
                          date: iso,
                        },
                      },
                    });
                  }}
                />
              </Field>
              <Field label="Variation">
                <Select
                  value={rule.progressiveRollout![step].variation}
                  onChange={(e) =>
                    change({
                      ...rule,
                      progressiveRollout: {
                        ...rule.progressiveRollout!,
                        [step]: {
                          ...rule.progressiveRollout![step],
                          variation: e.target.value,
                        },
                      },
                    })
                  }
                >
                  {names.map((n) => (
                    <option key={n}>{n}</option>
                  ))}
                </Select>
              </Field>
              <Field label="Percentage">
                <input
                  type="number"
                  min="0"
                  max="100"
                  value={rule.progressiveRollout![step].percentage}
                  onChange={(e) =>
                    change({
                      ...rule,
                      progressiveRollout: {
                        ...rule.progressiveRollout!,
                        [step]: {
                          ...rule.progressiveRollout![step],
                          percentage: Number(e.target.value),
                        },
                      },
                    })
                  }
                />
              </Field>
            </div>
          ))}
        </>
      )}
    </div>
  );
}

export function PayloadEditor({
  value,
  flagset,
  teamId,
  editable = true,
  change,
  invalid,
}: {
  value: Payload;
  flagset?: Flagset;
  teamId?: string;
  editable?: boolean;
  change: (p: Payload) => void;
  invalid?: (v: boolean) => void;
}) {
  const suggestedAttributes = extractAttributes(flagset);
  const presetTeamId = teamId ?? flagset?.teamId;
  const presetsRes = useResource(
    () =>
      presetTeamId
        ? api<TargetPreset[]>(`/teams/${presetTeamId}/target-presets`)
        : Promise.resolve<TargetPreset[]>([]),
    [presetTeamId],
  );
  const presets = presetsRes.data ?? [];
  const [presetModal, setPresetModal] = useState<
    false | { name: string; query: string } | true
  >(false);
  function applyPreset(preset: TargetPreset) {
    change({
      ...value,
      targeting: [
        ...(value.targeting ?? []),
        ruleFromPreset(preset, names[0]),
      ],
    });
  }
  const [mode, setMode] = useState("visual");
  const [raw, setRaw] = useState(pretty(value));
  const [error, setError] = useState("");
  useEffect(() => {
    setRaw(pretty(value));
  }, [value]);
  useEffect(() => {
    invalid?.(!!error);
  }, [error, invalid]);
  const names = Object.keys(value.variations ?? {});
  function visual() {
    try {
      const p = objectJSON(raw) as unknown as Payload;
      if (
        !p.variations ||
        !p.defaultRule ||
        (p.targeting && !Array.isArray(p.targeting))
      )
        throw new Error(
          "Provide variations, defaultRule and an optional targeting array.",
        );
      change(p);
      setError("");
      setMode("visual");
    } catch (e) {
      setError((e as Error).message);
    }
  }
  function updateRule(i: number, r: Rule) {
    change({
      ...value,
      targeting: value.targeting?.map((v, n) => (n === i ? r : v)),
    });
  }
  return (
    <>
      <div className="tabs">
        <button
          type="button"
          className={mode === "visual" ? "active" : ""}
          onClick={visual}
        >
          Visual editor
        </button>
        <button
          type="button"
          className={mode === "json" ? "active" : ""}
          onClick={() => {
            setRaw(pretty(value));
            setMode("json");
          }}
        >
          Advanced JSON
        </button>
      </div>
      {mode === "json" ? (
        <>
          <p className="muted">
            Full GOFF configuration: scheduled rollouts, experimentation
            windows, bucketing, metadata and custom query formats. Changes are
            validated by the server.
          </p>
          <JsonInput
            label="Flag payload"
            value={raw}
            rows={24}
            onChange={(text) => {
              setRaw(text);
              try {
                const parsed = objectJSON(text) as unknown as Payload;
                if (
                  !parsed.variations ||
                  typeof parsed.variations !== "object" ||
                  Array.isArray(parsed.variations) ||
                  !parsed.defaultRule ||
                  (parsed.targeting && !Array.isArray(parsed.targeting))
                )
                  throw new Error("Invalid structure");
                change(parsed);
                setError("");
              } catch {
                setError("Invalid JSON. Fix the payload before saving.");
              }
            }}
          />
        </>
      ) : (
        <>
          <section>
            <h3>Variations</h3>
            <p className="muted">
              Values must share a type. Variation names are referenced by rules.
            </p>
            {names.map((name) => (
              <div className="variation" key={name}>
                <VariationKeyInput
                  name={name}
                  existing={names}
                  rename={(nextName) =>
                    change(renameVariation(value, name, nextName))
                  }
                />
                <VariationValue
                  value={value.variations[name]}
                  change={(v) =>
                    change({
                      ...value,
                      variations: { ...value.variations, [name]: v },
                    })
                  }
                />
                <button
                  type="button"
                  aria-label={`Remove variation ${name}`}
                  onClick={() => {
                    const variations = { ...value.variations };
                    delete variations[name];
                    change({ ...value, variations });
                  }}
                >
                  <Trash2 size={16} />
                </button>
              </div>
            ))}
            <button
              type="button"
              onClick={() => {
                let name = "variation";
                let i = 1;
                while (name in value.variations) name = `variation-${i++}`;
                change({
                  ...value,
                  variations: {
                    ...value.variations,
                    [name]: Object.values(value.variations)[0] ?? false,
                  },
                });
              }}
            >
              <Plus size={16} /> Add variation
            </button>
            <p className="hint">
              Renaming a variation key automatically updates references in
              rules and scheduled steps.
            </p>
          </section>
          <section>
            <div className="section-heading">
              <h3>Targeting rules</h3>
              <span className="muted">Evaluated top to bottom</span>
            </div>
            {(value.targeting ?? []).map((r, i) => (
              <div className="rule" key={i}>
                <div className="section-heading">
                  <strong>Rule {i + 1}</strong>
                  <div className="actions">
                    {presetTeamId && editable && (
                      <button
                        type="button"
                        aria-label={`Save rule ${i + 1} as preset`}
                        title="Save as target preset"
                        disabled={!r.query?.trim()}
                        onClick={() =>
                          setPresetModal({
                            name: r.name?.trim() || `rule-${i + 1}`,
                            query: r.query?.trim() || "",
                          })
                        }
                      >
                        <Bookmark size={14} />
                      </button>
                    )}
                    <button
                      type="button"
                      aria-label={`Move rule ${i + 1} up`}
                      disabled={!i}
                      onClick={() => {
                        const rules = [...value.targeting!];
                        [rules[i - 1], rules[i]] = [rules[i], rules[i - 1]];
                        change({ ...value, targeting: rules });
                      }}
                    >
                      <ArrowUp size={14} />
                    </button>
                    <button
                      type="button"
                      aria-label={`Move rule ${i + 1} down`}
                      disabled={i === value.targeting!.length - 1}
                      onClick={() => {
                        const rules = [...value.targeting!];
                        [rules[i + 1], rules[i]] = [rules[i], rules[i + 1]];
                        change({ ...value, targeting: rules });
                      }}
                    >
                      <ArrowDown size={14} />
                    </button>
                    <button
                      type="button"
                      aria-label={`Remove rule ${i + 1}`}
                      onClick={() =>
                        change({
                          ...value,
                          targeting: value.targeting?.filter((_, n) => n !== i),
                        })
                      }
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
                <Field label="Rule name">
                  <input
                    value={r.name ?? ""}
                    onChange={(e) =>
                      updateRule(i, { ...r, name: e.target.value })
                    }
                  />
                </Field>
                <QueryBuilder
                  value={r.query ?? ""}
                  attributes={suggestedAttributes}
                  onChange={(query) => updateRule(i, { ...r, query })}
                />
                <label className="check">
                  <input
                    type="checkbox"
                    checked={!!r.disable}
                    onChange={(e) =>
                      updateRule(i, { ...r, disable: e.target.checked })
                    }
                  />{" "}
                  Pause this rule
                </label>
                <Outcome
                  rule={r}
                  names={names}
                  change={(next) => updateRule(i, next)}
                />
              </div>
            ))}
            <div className="targeting-actions">
              <button
                type="button"
                onClick={() =>
                  change({
                    ...value,
                    targeting: [
                      ...(value.targeting ?? []),
                      {
                        name: `rule-${(value.targeting?.length ?? 0) + 1}`,
                        query: "",
                        variation: names[0],
                      },
                    ],
                  })
                }
              >
                <Plus size={16} /> Add targeting rule
              </button>
              {presets.length > 0 && (
                <Select
                  aria-label="Apply target preset"
                  value=""
                  onChange={(e) => {
                    const chosen = presets.find((p) => p.id === e.target.value);
                    if (chosen) applyPreset(chosen);
                  }}
                >
                  <option value="">Apply preset…</option>
                  {presets.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </Select>
              )}
              {presetTeamId && (
                <button
                  type="button"
                  onClick={() => setPresetModal(true)}
                >
                  <Bookmark size={15} /> Manage presets
                </button>
              )}
            </div>
          </section>
          {presetModal && presetTeamId && (
            <TargetPresetsModal
              teamId={presetTeamId}
              presets={presets}
              loading={presetsRes.loading}
              loadError={presetsRes.error}
              editable={editable}
              attributes={suggestedAttributes}
              initialDraft={
                typeof presetModal === "object" ? presetModal : undefined
              }
              reload={presetsRes.reload}
              onApply={applyPreset}
              close={() => setPresetModal(false)}
            />
          )}
          <section>
            <h3>Default rule</h3>
            <p className="muted">When no targeting rule matches.</p>
            <Outcome
              rule={value.defaultRule}
              names={names}
              change={(defaultRule) => change({ ...value, defaultRule })}
            />
          </section>
          <RolloutSettings value={value} change={change} />
          <ScheduledRolloutEditor
            value={value}
            names={names}
            change={change}
          />
          <MetadataEditor value={value} change={change} />
        </>
      )}
      <ErrorBox error={error} />
      {error && (
        <input
          aria-label="Invalid payload"
          required
          value=""
          onChange={() => {}}
          className="validation-guard"
          tabIndex={-1}
        />
      )}
    </>
  );
}

export function VariationKeyInput({
  name,
  existing,
  rename,
}: {
  name: string;
  existing: string[];
  rename: (next: string) => void;
}) {
  const [draft, setDraft] = useState(name);
  useEffect(() => {
    setDraft(name);
  }, [name]);
  const commit = () => {
    const trimmed = draft.trim();
    if (!trimmed || trimmed === name || existing.includes(trimmed)) {
      setDraft(name);
      return;
    }
    rename(trimmed);
  };
  return (
    <input
      aria-label={`Variation key ${name}`}
      className="code variation-key"
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          commit();
        }
      }}
    />
  );
}

function RolloutSettings({
  value,
  change,
}: {
  value: Payload;
  change: (p: Payload) => void;
}) {
  const expStatus = experimentationStatus(value.experimentation);
  const updateExp = (patch: { start?: string; end?: string }) => {
    const next = { ...value.experimentation, ...patch };
    if (!next.start) delete next.start;
    if (!next.end) delete next.end;
    const updated = { ...value };
    if (next.start || next.end) updated.experimentation = next;
    else delete updated.experimentation;
    change(updated);
  };
  return (
    <section>
      <div className="section-heading">
        <h3>Rollout &amp; tracking settings</h3>
        {expStatus && (
          <span className={`tag exp-${expStatus}`}>
            Experiment: {expStatus}
          </span>
        )}
      </div>
      <Field
        label="Bucketing key"
        hint="Optional attribute used for consistent percentage hashing instead of targetingKey."
      >
        <input
          value={value.bucketingKey ?? ""}
          placeholder="targetingKey"
          onChange={(e) => {
            const next = { ...value };
            if (e.target.value.trim()) next.bucketingKey = e.target.value;
            else delete next.bucketingKey;
            change(next);
          }}
        />
      </Field>
      <label className="check">
        <input
          type="checkbox"
          checked={value.trackEvents !== false}
          onChange={(e) => {
            const next = { ...value };
            if (e.target.checked) delete next.trackEvents;
            else next.trackEvents = false;
            change(next);
          }}
        />{" "}
        Track evaluation events in Relay Proxy exporters
      </label>
      <div className="form-grid">
        <Field label="Experimentation start">
          <input
            type="datetime-local"
            aria-label="Experimentation start"
            value={toDatetimeLocal(value.experimentation?.start)}
            onChange={(e) =>
              updateExp({ start: fromDatetimeLocal(e.target.value) })
            }
          />
        </Field>
        <Field label="Experimentation end">
          <input
            type="datetime-local"
            aria-label="Experimentation end"
            value={toDatetimeLocal(value.experimentation?.end)}
            onChange={(e) =>
              updateExp({ end: fromDatetimeLocal(e.target.value) })
            }
          />
        </Field>
      </div>
      {value.experimentation && (
        <button
          type="button"
          className="subtle"
          onClick={() => {
            const next = { ...value };
            delete next.experimentation;
            change(next);
          }}
        >
          Clear experimentation window
        </button>
      )}
    </section>
  );
}

const RESERVED_META = new Set(["tags", "description", "issueUrl", "flagType"]);

function MetadataEditor({
  value,
  change,
}: {
  value: Payload;
  change: (p: Payload) => void;
}) {
  const [newKey, setNewKey] = useState("");
  const [newVal, setNewVal] = useState("");
  const meta = value.metadata ?? {};
  const customEntries = Object.entries(meta).filter(
    ([k]) => !RESERVED_META.has(k),
  );
  const updateMeta = (nextMeta: Record<string, unknown>) => {
    const cleaned = { ...nextMeta };
    if (cleaned.description === "") delete cleaned.description;
    if (cleaned.issueUrl === "") delete cleaned.issueUrl;
    const next = { ...value };
    if (Object.keys(cleaned).length > 0) next.metadata = cleaned;
    else delete next.metadata;
    change(next);
  };
  return (
    <section>
      <h3>Metadata</h3>
      <div className="form-grid">
        <Field label="Tags (comma separated)">
          <input
            value={Array.isArray(meta.tags) ? meta.tags.join(", ") : ""}
            onChange={(e) => {
              const tags = e.target.value
                .split(",")
                .map((s) => s.trim())
                .filter(Boolean);
              const nextMeta = { ...meta };
              if (tags.length > 0) nextMeta.tags = tags;
              else delete nextMeta.tags;
              updateMeta(nextMeta);
            }}
          />
        </Field>
        <Field label="Issue / PR URL">
          <input
            value={typeof meta.issueUrl === "string" ? meta.issueUrl : ""}
            placeholder="https://github.com/org/repo/issues/123"
            onChange={(e) => updateMeta({ ...meta, issueUrl: e.target.value })}
          />
        </Field>
      </div>
      <Field label="Description">
        <input
          value={typeof meta.description === "string" ? meta.description : ""}
          placeholder="What does this flag control?"
          onChange={(e) => updateMeta({ ...meta, description: e.target.value })}
        />
      </Field>
      {customEntries.length > 0 && (
        <div className="meta-list">
          {customEntries.map(([k, v]) => (
            <div className="variation" key={k}>
              <code>{k}</code>
              <input
                aria-label={`Metadata value for ${k}`}
                value={typeof v === "string" ? v : JSON.stringify(v)}
                onChange={(e) => updateMeta({ ...meta, [k]: e.target.value })}
              />
              <button
                type="button"
                aria-label={`Remove metadata ${k}`}
                onClick={() => {
                  const nextMeta = { ...meta };
                  delete nextMeta[k];
                  updateMeta(nextMeta);
                }}
              >
                <Trash2 size={14} />
              </button>
            </div>
          ))}
        </div>
      )}
      <div className="meta-add">
        <input
          aria-label="New metadata key"
          placeholder="Custom key"
          value={newKey}
          onChange={(e) => setNewKey(e.target.value)}
        />
        <input
          aria-label="New metadata value"
          placeholder="Value"
          value={newVal}
          onChange={(e) => setNewVal(e.target.value)}
        />
        <button
          type="button"
          disabled={!newKey.trim()}
          onClick={() => {
            const k = newKey.trim();
            if (!k) return;
            updateMeta({ ...meta, [k]: newVal });
            setNewKey("");
            setNewVal("");
          }}
        >
          <Plus size={14} /> Add
        </button>
      </div>
    </section>
  );
}

export function VariationValue({
  value,
  change,
}: {
  value: unknown;
  change: (v: unknown) => void;
}) {
  const [text, setText] = useState(pretty(value));
  useEffect(() => {
    setText(pretty(value));
  }, [value]);
  if (typeof value === "boolean")
    return (
      <Select
        aria-label="Variation value"
        value={String(value)}
        onChange={(e) => change(e.target.value === "true")}
      >
        <option>true</option>
        <option>false</option>
      </Select>
    );
  if (typeof value === "string")
    return (
      <input
        aria-label="Variation value"
        value={value}
        onChange={(e) => change(e.target.value)}
      />
    );
  if (typeof value === "number")
    return (
      <input
        aria-label="Variation value"
        type="number"
        step="any"
        value={value}
        onChange={(e) => change(Number(e.target.value))}
      />
    );
  return (
    <textarea
      aria-label="Variation JSON value"
      className="code"
      value={text}
      onChange={(e) => {
        setText(e.target.value);
        try {
          change(JSON.parse(e.target.value));
          e.target.setCustomValidity("");
        } catch {
          e.target.setCustomValidity("Invalid JSON");
        }
      }}
    />
  );
}
