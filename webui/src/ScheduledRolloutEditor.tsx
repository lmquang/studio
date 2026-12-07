import { CalendarClock, Plus, Trash2 } from "lucide-react";
import { Select } from "./Select";
import { Field, date } from "./ui";
import { fromDatetimeLocal, toDatetimeLocal } from "./payload";
import { Outcome } from "./PayloadEditor";
import type { Payload, ScheduledStep } from "./types";

function summarizeStep(step: ScheduledStep): string {
  const parts: string[] = [];
  if (step.defaultRule?.variation) {
    parts.push(`default → ${step.defaultRule.variation}`);
  } else if (step.defaultRule?.percentage) {
    const split = Object.entries(step.defaultRule.percentage)
      .filter(([, v]) => v > 0)
      .map(([k, v]) => `${k} ${v}%`)
      .join(" / ");
    if (split) parts.push(`default → ${split}`);
  } else if (step.defaultRule?.progressiveRollout) {
    parts.push("default → progressive");
  }
  if (step.targeting?.length) {
    parts.push(`${step.targeting.length} targeting override(s)`);
  }
  if (step.disable === true) parts.push("disable flag");
  if (step.disable === false) parts.push("enable flag");
  return parts.join(" · ") || "Custom JSON overrides";
}

export function ScheduledRolloutEditor({
  value,
  names,
  change,
}: {
  value: Payload;
  names: string[];
  change: (p: Payload) => void;
}) {
  const steps = value.scheduledRollout ?? [];
  const now = Date.now();

  const setSteps = (nextSteps: ScheduledStep[]) => {
    const next = { ...value };
    if (nextSteps.length > 0) next.scheduledRollout = nextSteps;
    else delete next.scheduledRollout;
    change(next);
  };

  const updateStep = (index: number, nextStep: ScheduledStep) => {
    setSteps(steps.map((s, i) => (i === index ? nextStep : s)));
  };

  const timeline = [...steps]
    .map((step, index) => ({ step, index, ts: Date.parse(step.date) }))
    .sort(
      (a, b) =>
        (Number.isNaN(a.ts) ? Infinity : a.ts) -
        (Number.isNaN(b.ts) ? Infinity : b.ts),
    );

  return (
    <section>
      <div className="section-heading">
        <h3>
          <CalendarClock size={18} /> Scheduled rollout
        </h3>
        <span className="muted">
          {steps.length
            ? `${steps.length} scheduled step${steps.length > 1 ? "s" : ""}`
            : "None"}
        </span>
      </div>
      <p className="muted">
        Automatically apply flag overrides at future dates without republishing.
      </p>
      {timeline.length > 0 && (
        <ol className="timeline">
          {timeline.map(({ step, index, ts }) => {
            const applied = !Number.isNaN(ts) && ts <= now;
            return (
              <li key={index} className={applied ? "applied" : "upcoming"}>
                <span className="tag">
                  {applied ? "Active" : "Scheduled"}
                </span>
                <strong>{Number.isNaN(ts) ? "Invalid date" : date(step.date)}</strong>
                <span className="muted">{summarizeStep(step)}</span>
              </li>
            );
          })}
        </ol>
      )}
      {steps.map((step, i) => (
        <div className="rule" key={i}>
          <div className="section-heading">
            <strong>Step {i + 1}</strong>
            <button
              type="button"
              aria-label={`Remove scheduled step ${i + 1}`}
              onClick={() => setSteps(steps.filter((_, n) => n !== i))}
            >
              <Trash2 size={14} />
            </button>
          </div>
          <div className="form-grid">
            <Field label="Apply at" hint={step.date || "ISO 8601"}>
              <input
                type="datetime-local"
                required
                aria-label={`Scheduled step ${i + 1} date`}
                value={toDatetimeLocal(step.date)}
                onChange={(e) => {
                  const iso = fromDatetimeLocal(e.target.value);
                  if (iso) updateStep(i, { ...step, date: iso });
                }}
              />
            </Field>
            <Field label="Flag status override">
              <Select
                aria-label={`Scheduled step ${i + 1} disable`}
                value={
                  step.disable === true
                    ? "disable"
                    : step.disable === false
                      ? "enable"
                      : "unchanged"
                }
                onChange={(e) => {
                  const next = { ...step };
                  if (e.target.value === "disable") next.disable = true;
                  else if (e.target.value === "enable") next.disable = false;
                  else delete next.disable;
                  updateStep(i, next);
                }}
              >
                <option value="unchanged">Keep current state</option>
                <option value="enable">Enable flag</option>
                <option value="disable">Disable flag</option>
              </Select>
            </Field>
          </div>
          <label className="check">
            <input
              type="checkbox"
              checked={!!step.defaultRule}
              onChange={(e) => {
                const next = { ...step };
                if (e.target.checked) next.defaultRule = { variation: names[0] };
                else delete next.defaultRule;
                updateStep(i, next);
              }}
            />{" "}
            Override default rule at this step
          </label>
          {step.defaultRule && (
            <Outcome
              rule={step.defaultRule}
              names={names}
              change={(defaultRule) => updateStep(i, { ...step, defaultRule })}
            />
          )}
        </div>
      ))}
      <button
        type="button"
        onClick={() =>
          setSteps([
            ...steps,
            {
              date: new Date(
                Date.now() + (steps.length + 1) * 86400000,
              ).toISOString(),
              defaultRule: { variation: names[0] },
            },
          ])
        }
      >
        <Plus size={16} /> Add scheduled step
      </button>
    </section>
  );
}
