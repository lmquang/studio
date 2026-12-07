import type {
  Experimentation,
  Payload,
  ProgressiveRollout,
  Rule,
} from "./types";
export function initialPayload(type: string): Payload {
  const values: Record<string, unknown[]> = {
    boolean: [true, false],
    string: ["enabled", "disabled"],
    int: [1, 0],
    float: [1.5, 0.5],
    number: [1, 0],
    json: [{ enabled: true }, { enabled: false }],
  };
  const [on, off] = values[type] ?? values.boolean;
  return {
    variations: { on, off },
    defaultRule: { variation: "off" },
    targeting: [],
  };
}
export function validatePayload(p: Payload): string[] {
  const errors: string[] = [];
  if (!p || typeof p !== "object" || Array.isArray(p))
    return ["Payload must be an object."];
  if (
    !p.variations ||
    typeof p.variations !== "object" ||
    Array.isArray(p.variations) ||
    Object.keys(p.variations).length < 2
  )
    errors.push("At least two variations are required.");
  if ("disable" in p)
    errors.push("Use the flag status toggle, not payload.disable.");
  const check = (rule: Rule | undefined, name: string) => {
    if (!rule || typeof rule !== "object") {
      errors.push(`${name} is required.`);
      return;
    }
    if (rule.percentage) {
      const values = Object.values(rule.percentage);
      if (
        values.some(
          (v) =>
            typeof v !== "number" || !Number.isFinite(v) || v < 0 || v > 100,
        ) ||
        Math.abs(values.reduce((a, b) => a + b, 0) - 100) > 0.001
      )
        errors.push(`${name}: percentages must total 100.`);
      if (
        Object.keys(rule.percentage).some(
          (key) => !(key in (p.variations ?? {})),
        )
      )
        errors.push(`${name}: percentage references a missing variation.`);
    }
    if (rule.variation && !(rule.variation in (p.variations ?? {})))
      errors.push(`${name}: variation does not exist.`);
  };
  check(p.defaultRule, "Default rule");
  if (p.targeting && !Array.isArray(p.targeting))
    errors.push("Targeting must be an array.");
  else
    p.targeting?.forEach((r, i) => {
      check(r, `Rule ${i + 1}`);
      if (!r.query?.trim()) errors.push(`Rule ${i + 1}: query is required.`);
    });
  if (p.experimentation?.start && p.experimentation?.end) {
    const start = Date.parse(p.experimentation.start);
    const end = Date.parse(p.experimentation.end);
    if (!Number.isNaN(start) && !Number.isNaN(end) && end <= start) {
      errors.push("Experimentation: end date must be after start date.");
    }
  }
  if (p.scheduledRollout) {
    if (!Array.isArray(p.scheduledRollout)) {
      errors.push("Scheduled rollout must be an array.");
    } else {
      p.scheduledRollout.forEach((step, i) => {
        if (!step?.date?.trim() || Number.isNaN(Date.parse(step.date))) {
          errors.push(`Scheduled step ${i + 1}: valid date is required.`);
        }
      });
    }
  }
  return errors;
}
export function canEdit(role?: string) {
  return role === "admin" || role === "editor";
}
export function payloadChanges(before: Payload, after: Payload) {
  return [...new Set([...Object.keys(before), ...Object.keys(after)])].filter(
    (key) => JSON.stringify(before[key]) !== JSON.stringify(after[key]),
  );
}

function renameRuleVariation(rule: Rule, oldName: string, newName: string): Rule {
  const next: Rule = { ...rule };
  if (next.variation === oldName) next.variation = newName;
  if (next.percentage && oldName in next.percentage) {
    const rebuilt: Record<string, number> = {};
    for (const [k, v] of Object.entries(next.percentage)) {
      rebuilt[k === oldName ? newName : k] = v;
    }
    next.percentage = rebuilt;
  }
  if (next.progressiveRollout) {
    next.progressiveRollout = {
      initial: {
        ...next.progressiveRollout.initial,
        variation:
          next.progressiveRollout.initial.variation === oldName
            ? newName
            : next.progressiveRollout.initial.variation,
      },
      end: {
        ...next.progressiveRollout.end,
        variation:
          next.progressiveRollout.end.variation === oldName
            ? newName
            : next.progressiveRollout.end.variation,
      },
    };
  }
  return next;
}

export function renameVariation(
  payload: Payload,
  oldName: string,
  rawNewName: string,
): Payload {
  const newName = rawNewName.trim();
  if (
    !newName ||
    newName === oldName ||
    !(oldName in payload.variations) ||
    newName in payload.variations
  ) {
    return payload;
  }
  const variations: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(payload.variations)) {
    variations[k === oldName ? newName : k] = v;
  }
  const next: Payload = {
    ...payload,
    variations,
    defaultRule: renameRuleVariation(payload.defaultRule, oldName, newName),
  };
  if (payload.targeting) {
    next.targeting = payload.targeting.map((r) =>
      renameRuleVariation(r, oldName, newName),
    );
  }
  if (payload.scheduledRollout) {
    next.scheduledRollout = payload.scheduledRollout.map((step) => ({
      ...step,
      ...(step.defaultRule
        ? { defaultRule: renameRuleVariation(step.defaultRule, oldName, newName) }
        : {}),
      ...(step.targeting
        ? {
            targeting: step.targeting.map((r) =>
              renameRuleVariation(r, oldName, newName),
            ),
          }
        : {}),
    }));
  }
  return next;
}

export function experimentationStatus(
  exp?: Experimentation,
  now = new Date(),
): "upcoming" | "running" | "ended" | undefined {
  if (!exp?.start && !exp?.end) return undefined;
  const t = now.getTime();
  const start = exp.start ? Date.parse(exp.start) : -Infinity;
  const end = exp.end ? Date.parse(exp.end) : Infinity;
  if (Number.isNaN(start) || Number.isNaN(end)) return undefined;
  if (t < start) return "upcoming";
  if (t > end) return "ended";
  return "running";
}

export function progressivePercentNow(
  pr?: ProgressiveRollout,
  now = new Date(),
): number | undefined {
  if (!pr?.initial?.date || !pr?.end?.date) return undefined;
  const start = Date.parse(pr.initial.date);
  const end = Date.parse(pr.end.date);
  if (Number.isNaN(start) || Number.isNaN(end) || end <= start) return undefined;
  const t = now.getTime();
  if (t <= start) return pr.initial.percentage;
  if (t >= end) return pr.end.percentage;
  const ratio = (t - start) / (end - start);
  return Math.round(
    (pr.initial.percentage + ratio * (pr.end.percentage - pr.initial.percentage)) *
      10,
  ) / 10;
}

export function toDatetimeLocal(iso?: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function fromDatetimeLocal(value: string): string {
  if (!value) return "";
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? "" : d.toISOString();
}
