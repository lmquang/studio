import { describe, expect, it } from "vitest";
import {
  exportPresetsJson,
  parseImportPresetsJson,
  ruleFromPreset,
} from "./presets";
import type { TargetPreset } from "./types";

describe("target preset helpers", () => {
  it("creates an independent copy-on-apply rule from a preset", () => {
    const preset: TargetPreset = {
      id: "p1",
      teamId: "t1",
      name: "Internal QA",
      description: "Staff",
      query: 'email ew "@acme.com"',
      createdAt: "2026-01-01T00:00:00Z",
      updatedAt: "2026-01-01T00:00:00Z",
    };
    const rule = ruleFromPreset(preset, "on");
    expect(rule).toEqual({
      name: "Internal QA",
      query: 'email ew "@acme.com"',
      variation: "on",
    });
    preset.query = 'email ew "@changed.com"';
    expect(rule.query).toBe('email ew "@acme.com"');
  });

  it("exports and parses presets JSON and rejects invalid payloads", () => {
    const raw = exportPresetsJson([
      {
        id: "p1",
        teamId: "t1",
        name: "QA",
        description: "Internal testers",
        query: 'email ew "@acme.com"',
        createdAt: "2026-01-01T00:00:00Z",
        updatedAt: "2026-01-01T00:00:00Z",
      },
    ]);
    expect(parseImportPresetsJson(raw)).toEqual([
      {
        name: "QA",
        description: "Internal testers",
        query: 'email ew "@acme.com"',
      },
    ]);

    expect(() => parseImportPresetsJson("not json")).toThrow();
    expect(() => parseImportPresetsJson("{}")).toThrow(
      "Expected a JSON array of presets.",
    );
    expect(() =>
      parseImportPresetsJson(JSON.stringify([{ name: "Broken" }])),
    ).toThrow("Preset 1 must have non-empty name and query strings.");
  });
});
