import type { Rule, TargetPreset } from "./types";

export interface PresetDraft {
  name: string;
  description: string;
  query: string;
}

export function ruleFromPreset(
  preset: Pick<TargetPreset, "name" | "query">,
  variation: string,
): Rule {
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

export function parseImportPresetsJson(raw: string): PresetDraft[] {
  const parsed: unknown = JSON.parse(raw);
  if (!Array.isArray(parsed)) {
    throw new Error("Expected a JSON array of presets.");
  }
  return parsed.map((item, index) => {
    if (!item || typeof item !== "object" || Array.isArray(item)) {
      throw new Error(
        `Preset ${index + 1} must have non-empty name and query strings.`,
      );
    }
    const obj = item as Record<string, unknown>;
    const name = typeof obj.name === "string" ? obj.name.trim() : "";
    const query = typeof obj.query === "string" ? obj.query.trim() : "";
    const description =
      typeof obj.description === "string" ? obj.description.trim() : "";
    if (!name || !query) {
      throw new Error(
        `Preset ${index + 1} must have non-empty name and query strings.`,
      );
    }
    return { name, description, query };
  });
}
