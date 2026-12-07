import { describe, expect, it } from "vitest";
import { diffLines, summarizePayloadDiff } from "./diff";
import { initialPayload } from "./payload";

describe("JSON line diff and semantic payload summaries", () => {
  it("computes added, removed, and unchanged lines between JSON objects", () => {
    const lines = diffLines(
      { a: 1, b: "old" },
      { a: 1, b: "new", c: true },
    );
    expect(lines.some((l) => l.kind === "remove" && l.text.includes('"old"'))).toBe(true);
    expect(lines.some((l) => l.kind === "add" && l.text.includes('"new"'))).toBe(true);
    expect(lines.some((l) => l.kind === "add" && l.text.includes('"c": true'))).toBe(true);
    expect(lines.some((l) => l.kind === "same" && l.text.includes('"a": 1'))).toBe(true);
  });

  it("summarizes variation, defaultRule, targeting, and rollout changes", () => {
    const before = initialPayload("boolean");
    const after = {
      ...before,
      variations: { ...before.variations, beta: true },
      defaultRule: { percentage: { on: 50, off: 50 } },
      targeting: [{ name: "r1", query: 'country eq "FR"', variation: "on" }],
      bucketingKey: "companyId",
    };
    const summary = summarizePayloadDiff(before, after);
    expect(summary).toContain("Added variation beta");
    expect(summary.some((s) => s.includes("Default rule"))).toBe(true);
    expect(summary).toContain("Targeting rules: 0 → 1");
    expect(summary).toContain("Bucketing key: targetingKey → companyId");
  });
});
