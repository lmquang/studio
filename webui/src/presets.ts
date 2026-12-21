import type { Rule } from "./types";

export interface TargetPreset {
  id: string;
  name: string;
  description?: string;
  query: string;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

const KEY_PREFIX = "goff_studio_target_presets_v1:";
const memoryFallback = new Map<string, string>();

const fallbackStorage: StorageLike = {
  getItem: (k) => memoryFallback.get(k) ?? null,
  setItem: (k, v) => {
    memoryFallback.set(k, v);
  },
};

function getStorage(custom?: StorageLike): StorageLike {
  if (custom) return custom;
  try {
    if (
      typeof window !== "undefined" &&
      window.localStorage &&
      typeof window.localStorage.getItem === "function" &&
      typeof window.localStorage.setItem === "function"
    ) {
      return window.localStorage;
    }
  } catch {
    // Restricted storage environment.
  }
  return fallbackStorage;
}

export function resetMemoryPresets() {
  memoryFallback.clear();
}

function storageKey(teamId?: string) {
  return `${KEY_PREFIX}${teamId || "default"}`;
}

function generateId() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `preset-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function isValidPreset(v: unknown): v is TargetPreset {
  if (!v || typeof v !== "object" || Array.isArray(v)) return false;
  const obj = v as Record<string, unknown>;
  return (
    typeof obj.id === "string" &&
    obj.id.trim().length > 0 &&
    typeof obj.name === "string" &&
    obj.name.trim().length > 0 &&
    typeof obj.query === "string" &&
    obj.query.trim().length > 0 &&
    (obj.description === undefined || typeof obj.description === "string")
  );
}

export function loadPresets(
  teamId?: string,
  storage?: StorageLike,
): TargetPreset[] {
  try {
    const raw = getStorage(storage).getItem(storageKey(teamId));
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isValidPreset).map((p) => ({
      id: p.id,
      name: p.name.trim(),
      ...(p.description?.trim() ? { description: p.description.trim() } : {}),
      query: p.query.trim(),
    }));
  } catch {
    return [];
  }
}

export function savePresets(
  teamId: string | undefined,
  presets: TargetPreset[],
  storage?: StorageLike,
) {
  try {
    getStorage(storage).setItem(storageKey(teamId), JSON.stringify(presets));
  } catch {
    // Ignore storage quota or private-mode restrictions.
  }
}

export function upsertPreset(
  presets: TargetPreset[],
  input: { id?: string; name: string; description?: string; query: string },
): TargetPreset[] {
  const name = input.name.trim();
  const query = input.query.trim();
  const description = input.description?.trim();
  if (!name) throw new Error("Preset name is required.");
  if (!query) throw new Error("Preset query is required.");

  const dup = presets.find(
    (p) => p.name.toLowerCase() === name.toLowerCase() && p.id !== input.id,
  );
  if (dup) throw new Error(`A preset named "${name}" already exists.`);

  const nextPreset: TargetPreset = {
    id: input.id ?? generateId(),
    name,
    ...(description ? { description } : {}),
    query,
  };

  if (input.id && presets.some((p) => p.id === input.id)) {
    return presets.map((p) => (p.id === input.id ? nextPreset : p));
  }
  return [...presets, nextPreset];
}

export function removePreset(
  presets: TargetPreset[],
  id: string,
): TargetPreset[] {
  return presets.filter((p) => p.id !== id);
}

export function ruleFromPreset(preset: TargetPreset, variation: string): Rule {
  return {
    name: preset.name,
    query: preset.query,
    variation,
  };
}

export function exportPresetsJson(presets: TargetPreset[]): string {
  return JSON.stringify(
    presets.map(({ name, description, query }) => ({
      name,
      ...(description ? { description } : {}),
      query,
    })),
    null,
    2,
  );
}

export function importPresetsJson(
  raw: string,
  existing: TargetPreset[],
): { presets: TargetPreset[]; added: number; updated: number } {
  const parsed: unknown = JSON.parse(raw);
  if (!Array.isArray(parsed)) {
    throw new Error("Expected a JSON array of presets.");
  }
  let next = [...existing];
  let added = 0;
  let updated = 0;
  parsed.forEach((item, index) => {
    if (!item || typeof item !== "object" || Array.isArray(item)) {
      throw new Error(
        `Preset ${index + 1} must have non-empty name and query strings.`,
      );
    }
    const obj = item as Record<string, unknown>;
    const name = typeof obj.name === "string" ? obj.name.trim() : "";
    const query = typeof obj.query === "string" ? obj.query.trim() : "";
    const description =
      typeof obj.description === "string" ? obj.description.trim() : undefined;
    if (!name || !query) {
      throw new Error(
        `Preset ${index + 1} must have non-empty name and query strings.`,
      );
    }
    const match = next.find((p) => p.name.toLowerCase() === name.toLowerCase());
    if (match) {
      next = upsertPreset(next, { id: match.id, name, description, query });
      updated += 1;
    } else {
      next = upsertPreset(next, { name, description, query });
      added += 1;
    }
  });
  return { presets: next, added, updated };
}
