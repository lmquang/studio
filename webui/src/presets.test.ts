import { beforeEach, describe, expect, it } from "vitest";
import {
  exportPresetsJson,
  importPresetsJson,
  loadPresets,
  removePreset,
  resetMemoryPresets,
  ruleFromPreset,
  savePresets,
  upsertPreset,
  type StorageLike,
  type TargetPreset,
} from "./presets";

function memoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => map.set(k, v),
  };
}

beforeEach(() => {
  resetMemoryPresets();
});

describe("target presets storage and logic", () => {
  it("loads empty list when nothing is stored or JSON is corrupted", () => {
    const store = memoryStorage();
    expect(loadPresets("team-1", store)).toEqual([]);
    store.setItem("goff_studio_target_presets_v1:team-1", "{bad");
    expect(loadPresets("team-1", store)).toEqual([]);
    store.setItem(
      "goff_studio_target_presets_v1:team-1",
      JSON.stringify([{ id: "1", name: "valid", query: 'a eq "b"' }, { bad: true }]),
    );
    expect(loadPresets("team-1", store)).toEqual([
      { id: "1", name: "valid", query: 'a eq "b"' },
    ]);
  });

  it("isolates presets per team in storage", () => {
    const store = memoryStorage();
    const t1 = upsertPreset([], { name: "QA", query: 'email ew "@acme.com"' });
    savePresets("team-1", t1, store);
    expect(loadPresets("team-1", store)).toHaveLength(1);
    expect(loadPresets("team-2", store)).toEqual([]);
  });

  it("handles storage failures gracefully without throwing", () => {
    const failing: StorageLike = {
      getItem: () => {
        throw new Error("SecurityError");
      },
      setItem: () => {
        throw new Error("QuotaExceededError");
      },
    };
    expect(loadPresets("team-1", failing)).toEqual([]);
    expect(() =>
      savePresets("team-1", [{ id: "1", name: "QA", query: 'a eq "b"' }], failing),
    ).not.toThrow();
  });

  it("validates required fields and rejects case-insensitive duplicate names", () => {
    expect(() => upsertPreset([], { name: "  ", query: 'a eq "b"' })).toThrow(
      "Preset name is required.",
    );
    expect(() => upsertPreset([], { name: "QA", query: "  " })).toThrow(
      "Preset query is required.",
    );
    const list = upsertPreset([], {
      name: "Internal QA",
      description: "Staff accounts",
      query: 'email ew "@acme.com"',
    });
    expect(() =>
      upsertPreset(list, { name: "internal qa", query: 'country eq "FR"' }),
    ).toThrow('A preset named "internal qa" already exists.');

    // Updating the same preset by id succeeds
    const updated = upsertPreset(list, {
      id: list[0].id,
      name: "Internal QA",
      description: "Updated",
      query: 'email ew "@corp.io"',
    });
    expect(updated).toHaveLength(1);
    expect(updated[0].query).toBe('email ew "@corp.io"');
    expect(updated[0].description).toBe("Updated");
  });

  it("removes a preset by id", () => {
    const p1 = upsertPreset([], { name: "QA", query: 'a eq "1"' });
    const p2 = upsertPreset(p1, { name: "Beta", query: 'b eq "2"' });
    const next = removePreset(p2, p2[0].id);
    expect(next.map((p) => p.name)).toEqual(["Beta"]);
  });

  it("creates an independent copy-on-apply rule from a preset", () => {
    const preset: TargetPreset = {
      id: "p1",
      name: "Internal QA",
      query: 'email ew "@acme.com"',
    };
    const rule = ruleFromPreset(preset, "on");
    expect(rule).toEqual({
      name: "Internal QA",
      query: 'email ew "@acme.com"',
      variation: "on",
    });
    // Mutating preset afterwards does not affect the created rule
    preset.query = 'email ew "@changed.com"';
    expect(rule.query).toBe('email ew "@acme.com"');
  });

  it("exports and imports presets JSON, merging by name and rejecting invalid payloads", () => {
    const existing = upsertPreset([], {
      name: "QA",
      query: 'email ew "@old.com"',
    });
    const raw = exportPresetsJson([
      { id: "x", name: "qa", query: 'email ew "@new.com"', description: "Updated" },
      { id: "y", name: "Beta", query: 'plan eq "beta"' },
    ]);
    const res = importPresetsJson(raw, existing);
    expect(res.updated).toBe(1);
    expect(res.added).toBe(1);
    expect(res.presets).toHaveLength(2);
    expect(res.presets.find((p) => p.name.toLowerCase() === "qa")?.query).toBe(
      'email ew "@new.com"',
    );

    expect(() => importPresetsJson("not json", existing)).toThrow();
    expect(() => importPresetsJson("{}", existing)).toThrow(
      "Expected a JSON array of presets.",
    );
    expect(() =>
      importPresetsJson(JSON.stringify([{ name: "Broken" }]), existing),
    ).toThrow("Preset 1 must have non-empty name and query strings.");
  });
});
