import type { Payload, Rule } from "./types";

export interface DiffLine {
  kind: "same" | "add" | "remove";
  text: string;
}

export function diffLines(before: unknown, after: unknown): DiffLine[] {
  const a = JSON.stringify(before ?? null, null, 2).split("\n");
  const b = JSON.stringify(after ?? null, null, 2).split("\n");
  const m = a.length;
  const n = b.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () =>
    Array<number>(n + 1).fill(0),
  );
  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      dp[i][j] =
        a[i] === b[j]
          ? dp[i + 1][j + 1] + 1
          : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }
  const result: DiffLine[] = [];
  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (a[i] === b[j]) {
      result.push({ kind: "same", text: a[i] });
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      result.push({ kind: "remove", text: a[i] });
      i++;
    } else {
      result.push({ kind: "add", text: b[j] });
      j++;
    }
  }
  while (i < m) result.push({ kind: "remove", text: a[i++] });
  while (j < n) result.push({ kind: "add", text: b[j++] });
  return result;
}

function describeOutcome(rule?: Rule): string {
  if (!rule) return "none";
  if (rule.progressiveRollout) {
    const { initial, end } = rule.progressiveRollout;
    return `progressive ${initial.variation} (${initial.percentage}%) → ${end.variation} (${end.percentage}%)`;
  }
  if (rule.percentage) {
    return Object.entries(rule.percentage)
      .filter(([, v]) => v > 0)
      .map(([k, v]) => `${k} (${v}%)`)
      .join(" / ");
  }
  return rule.variation ?? "none";
}

export function summarizePayloadDiff(
  before: Payload,
  after: Payload,
): string[] {
  const notes: string[] = [];
  const beforeVars = before.variations ?? {};
  const afterVars = after.variations ?? {};
  for (const key of Object.keys(afterVars)) {
    if (!(key in beforeVars)) notes.push(`Added variation ${key}`);
    else if (JSON.stringify(beforeVars[key]) !== JSON.stringify(afterVars[key]))
      notes.push(`Updated variation ${key}`);
  }
  for (const key of Object.keys(beforeVars)) {
    if (!(key in afterVars)) notes.push(`Removed variation ${key}`);
  }
  if (JSON.stringify(before.defaultRule) !== JSON.stringify(after.defaultRule)) {
    notes.push(
      `Default rule: ${describeOutcome(before.defaultRule)} → ${describeOutcome(after.defaultRule)}`,
    );
  }
  const beforeRules = before.targeting ?? [];
  const afterRules = after.targeting ?? [];
  if (JSON.stringify(beforeRules) !== JSON.stringify(afterRules)) {
    notes.push(
      beforeRules.length !== afterRules.length
        ? `Targeting rules: ${beforeRules.length} → ${afterRules.length}`
        : `Updated targeting rules (${afterRules.length})`,
    );
  }
  if ((before.bucketingKey ?? "") !== (after.bucketingKey ?? "")) {
    notes.push(
      `Bucketing key: ${before.bucketingKey || "targetingKey"} → ${after.bucketingKey || "targetingKey"}`,
    );
  }
  if ((before.trackEvents !== false) !== (after.trackEvents !== false)) {
    notes.push(
      `Track events: ${before.trackEvents !== false} → ${after.trackEvents !== false}`,
    );
  }
  if (
    JSON.stringify(before.experimentation ?? null) !==
    JSON.stringify(after.experimentation ?? null)
  ) {
    notes.push("Updated experimentation window");
  }
  const beforeSched = before.scheduledRollout?.length ?? 0;
  const afterSched = after.scheduledRollout?.length ?? 0;
  if (
    JSON.stringify(before.scheduledRollout ?? []) !==
    JSON.stringify(after.scheduledRollout ?? [])
  ) {
    notes.push(`Scheduled rollout: ${beforeSched} → ${afterSched} step(s)`);
  }
  if (
    JSON.stringify(before.metadata ?? {}) !==
    JSON.stringify(after.metadata ?? {})
  ) {
    notes.push("Updated metadata");
  }
  return notes;
}
