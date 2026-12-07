import { describe, expect, it } from "vitest";
import { compareFlagLists } from "./compare";
import type { FlagRow } from "./types";

function row(overrides: Partial<FlagRow>): FlagRow {
  return {
    id: "id-1",
    flagsetId: "fs-1",
    flagsetName: "staging",
    name: "flag-a",
    type: "boolean",
    disabled: false,
    currentVersion: 1,
    updatedAt: "2026-01-01T00:00:00Z",
    targetingRuleCount: 0,
    distribution: { on: 100 },
    ...overrides,
  };
}

describe("cross-flagset comparison", () => {
  it("classifies missing, drifted, and matching flags across flagsets", () => {
    const source = [
      row({ id: "s1", name: "new-feature" }),
      row({ id: "s2", name: "checkout", distribution: { on: 50, off: 50 } }),
      row({ id: "s3", name: "same-flag" }),
    ];
    const target = [
      row({
        id: "t2",
        flagsetId: "fs-2",
        flagsetName: "prod",
        name: "checkout",
        distribution: { off: 100 },
      }),
      row({
        id: "t3",
        flagsetId: "fs-2",
        flagsetName: "prod",
        name: "same-flag",
      }),
      row({
        id: "t4",
        flagsetId: "fs-2",
        flagsetName: "prod",
        name: "prod-only",
      }),
    ];

    const result = compareFlagLists(source, target);
    expect(result.map((e) => [e.name, e.status])).toEqual([
      ["checkout", "drift"],
      ["new-feature", "only_source"],
      ["prod-only", "only_target"],
      ["same-flag", "match"],
    ]);
  });
});
