import { describe, expect, it } from "vitest";
import { inferFlagType, relayProxyYaml, sdkSnippet } from "./snippets";
import { initialPayload } from "./payload";
import type { Flagset } from "./types";

describe("Relay Proxy and OpenFeature snippet generators", () => {
  const flagset: Flagset = {
    id: "0194f000-0000-7000-8000-000000000001",
    teamId: "team-1",
    name: "production",
    description: "Prod flags",
    flagCount: 3,
    enabledFlagCount: 2,
    apiKeyCount: 1,
    evaluationContextEnrichment: { env: "production" },
  };

  it("generates relay proxy YAML targeting goff_flags with flagset UUID and enrichment", () => {
    const yaml = relayProxyYaml(flagset, ["key-abc"]);
    expect(yaml).toContain("flagSets:");
    expect(yaml).toContain('name: "production"');
    expect(yaml).toContain('kind: "postgresql"');
    expect(yaml).toContain('table: "goff_flags"');
    expect(yaml).toContain(flagset.id);
    expect(yaml).toContain("key-abc");
    expect(yaml).toContain('env: "production"');
  });

  it("infers OpenFeature flag types from variations and metadata", () => {
    expect(inferFlagType(initialPayload("boolean"))).toBe("boolean");
    expect(inferFlagType(initialPayload("string"))).toBe("string");
    expect(inferFlagType(initialPayload("int"))).toBe("integer");
    expect(inferFlagType(initialPayload("float"))).toBe("float");
    expect(inferFlagType(initialPayload("json"))).toBe("object");
  });

  it("generates typed SDK snippets and OFREP curl command", () => {
    const goCode = sdkSnippet("go", "new-checkout", initialPayload("boolean"));
    expect(goCode).toContain('BooleanValue(ctx, "new-checkout"');

    const tsCode = sdkSnippet("typescript", "rate-limit", initialPayload("int"));
    expect(tsCode).toContain('getNumberValue("rate-limit"');

    const pyCode = sdkSnippet("python", "banner-text", initialPayload("string"));
    expect(pyCode).toContain('get_string_value("banner-text"');

    const curl = sdkSnippet("ofrep", "new-checkout", initialPayload("boolean"));
    expect(curl).toContain("/ofrep/v1/evaluate/flags/new-checkout");
    expect(curl).toContain("X-API-Key");
  });
});
