import type { FlagRow } from "./types";

export type CompareStatus = "only_source" | "only_target" | "drift" | "match";

export interface CompareEntry {
  name: string;
  source?: FlagRow;
  target?: FlagRow;
  status: CompareStatus;
}

function summarySignature(row: FlagRow): string {
  return JSON.stringify({
    type: row.type,
    disabled: row.disabled,
    distribution: row.distribution ?? null,
    targetingRuleCount: row.targetingRuleCount,
    progressiveRollout: row.progressiveRollout ?? null,
    tags: row.tags ?? [],
  });
}

export function compareFlagLists(
  source: FlagRow[],
  target: FlagRow[],
): CompareEntry[] {
  const srcMap = new Map(source.map((r) => [r.name, r]));
  const dstMap = new Map(target.map((r) => [r.name, r]));
  const names = [...new Set([...srcMap.keys(), ...dstMap.keys()])].sort((a, b) =>
    a.localeCompare(b),
  );
  return names.map((name) => {
    const s = srcMap.get(name);
    const t = dstMap.get(name);
    let status: CompareStatus = "match";
    if (s && !t) status = "only_source";
    else if (!s && t) status = "only_target";
    else if (s && t && summarySignature(s) !== summarySignature(t))
      status = "drift";
    return { name, source: s, target: t, status };
  });
}
