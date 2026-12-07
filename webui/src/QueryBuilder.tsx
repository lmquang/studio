import { useEffect, useId, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Select } from "./Select";
import { Field } from "./ui";
import {
  QUERY_OPERATORS,
  isJsonLogicQuery,
  parseQuery,
  serializeQuery,
  type QueryCondition,
  type QueryModel,
  type QueryOperator,
} from "./query";

export function QueryBuilder({
  value,
  attributes,
  onChange,
}: {
  value: string;
  attributes: string[];
  onChange: (next: string) => void;
}) {
  const listId = useId();
  const parsed = parseQuery(value);
  const [mode, setMode] = useState<"builder" | "raw" | "jsonlogic">(() => {
    if (isJsonLogicQuery(value)) return "jsonlogic";
    return parsed ? "builder" : "raw";
  });
  const [model, setModel] = useState<QueryModel>(
    () =>
      parsed ?? {
        combinator: "and",
        conditions: [{ attribute: "", operator: "eq", value: "", negate: false }],
      },
  );

  useEffect(() => {
    if (serializeQuery(model) === value) return;
    if (isJsonLogicQuery(value)) {
      setMode("jsonlogic");
      return;
    }
    const next = parseQuery(value);
    if (next) {
      setModel(next);
    } else if (mode === "builder") {
      setMode("raw");
    }
  }, [value]);

  const applyModel = (next: QueryModel) => {
    setModel(next);
    onChange(serializeQuery(next));
  };

  const switchMode = (next: "builder" | "raw" | "jsonlogic") => {
    if (next === "builder") {
      const reparsed = parseQuery(value);
      if (reparsed) setModel(reparsed);
    } else if (next === "jsonlogic" && !isJsonLogicQuery(value)) {
      if (!value.trim()) {
        onChange('{"==":[{"var":"email"},"admin@local.io"]}');
      }
    }
    setMode(next);
  };

  const updateCond = (i: number, patch: Partial<QueryCondition>) => {
    applyModel({
      ...model,
      conditions: model.conditions.map((c, idx) =>
        idx === i ? { ...c, ...patch } : c,
      ),
    });
  };

  return (
    <div className="query-builder">
      <div className="section-heading">
        <span className="field-label">Query</span>
        <div className="mode-pills">
          <button
            type="button"
            className={mode === "builder" ? "active" : ""}
            disabled={mode !== "builder" && parseQuery(value) === null}
            onClick={() => switchMode("builder")}
          >
            Builder
          </button>
          <button
            type="button"
            className={mode === "raw" ? "active" : ""}
            onClick={() => switchMode("raw")}
          >
            Expression
          </button>
          <button
            type="button"
            className={mode === "jsonlogic" ? "active" : ""}
            onClick={() => switchMode("jsonlogic")}
          >
            JSONLogic
          </button>
        </div>
      </div>

      {mode === "builder" ? (
        <>
          <datalist id={listId}>
            {attributes.map((a) => (
              <option key={a} value={a} />
            ))}
          </datalist>
          {model.conditions.length > 1 && (
            <div className="combinator-row">
              <small>Match</small>
              <Select
                aria-label="Condition combinator"
                value={model.combinator}
                onChange={(e) =>
                  applyModel({
                    ...model,
                    combinator: e.target.value as "and" | "or",
                  })
                }
              >
                <option value="and">All conditions (AND)</option>
                <option value="or">Any condition (OR)</option>
              </Select>
            </div>
          )}
          {model.conditions.map((c, i) => (
            <div className="condition-row" key={i}>
              <label className="check compact" title="Negate condition">
                <input
                  type="checkbox"
                  checked={!!c.negate}
                  onChange={(e) => updateCond(i, { negate: e.target.checked })}
                />
                not
              </label>
              <input
                aria-label={i === 0 ? "Query attribute" : `Condition ${i + 1} attribute`}
                list={listId}
                placeholder="attribute (e.g. email)"
                value={c.attribute}
                onChange={(e) => updateCond(i, { attribute: e.target.value })}
              />
              <Select
                aria-label={`Condition ${i + 1} operator`}
                value={c.operator}
                onChange={(e) =>
                  updateCond(i, { operator: e.target.value as QueryOperator })
                }
              >
                {QUERY_OPERATORS.map((op) => (
                  <option key={op.value} value={op.value}>
                    {op.label}
                  </option>
                ))}
              </Select>
              {c.operator !== "pr" && (
                <input
                  aria-label={`Condition ${i + 1} value`}
                  placeholder={
                    c.operator === "in" ? "val1, val2, val3" : "value"
                  }
                  value={c.value}
                  onChange={(e) => updateCond(i, { value: e.target.value })}
                />
              )}
              {model.conditions.length > 1 && (
                <button
                  type="button"
                  aria-label={`Remove condition ${i + 1}`}
                  onClick={() =>
                    applyModel({
                      ...model,
                      conditions: model.conditions.filter((_, idx) => idx !== i),
                    })
                  }
                >
                  <Trash2 size={14} />
                </button>
              )}
            </div>
          ))}
          <div className="query-builder-footer">
            <button
              type="button"
              onClick={() =>
                applyModel({
                  ...model,
                  conditions: [
                    ...model.conditions,
                    { attribute: "", operator: "eq", value: "", negate: false },
                  ],
                })
              }
            >
              <Plus size={14} /> Add condition
            </button>
            {value && <code className="query-preview">{value}</code>}
          </div>
        </>
      ) : (
        <Field
          label={mode === "jsonlogic" ? "JSONLogic query" : "Query expression"}
          hint={
            mode === "jsonlogic"
              ? 'GOFF auto-detects JSONLogic objects. Example: {"==":[{"var":"country"},"FR"]}'
              : 'Example: email eq "admin@local.io" or country eq "FR"'
          }
        >
          <textarea
            className="code"
            required
            value={value}
            onChange={(e) => onChange(e.target.value)}
          />
        </Field>
      )}
    </div>
  );
}
