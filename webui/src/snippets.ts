import type { Flagset, Payload } from "./types";

export type OpenFeatureType =
  | "boolean"
  | "string"
  | "integer"
  | "float"
  | "object";

export type SnippetLang = "typescript" | "go" | "python" | "ofrep";

export function inferFlagType(payload: Payload): OpenFeatureType {
  const metaType = payload.metadata?.flagType;
  if (
    metaType === "boolean" ||
    metaType === "string" ||
    metaType === "integer" ||
    metaType === "float" ||
    metaType === "object"
  ) {
    return metaType;
  }
  const values = Object.values(payload.variations ?? {});
  if (!values.length) return "boolean";
  if (values.every((v) => typeof v === "boolean")) return "boolean";
  if (values.every((v) => typeof v === "string")) return "string";
  if (values.every((v) => typeof v === "number")) {
    return values.every((v) => Number.isInteger(v)) ? "integer" : "float";
  }
  return "object";
}

function yamlScalar(v: unknown): string {
  if (typeof v === "string") return JSON.stringify(v);
  if (typeof v === "number" || typeof v === "boolean") return String(v);
  return JSON.stringify(v);
}

export function relayProxyYaml(
  flagset: Flagset,
  apiKeys: string[] = [],
): string {
  const keys = apiKeys.length ? apiKeys : ["<your-flagset-api-key>"];
  const lines = [
    "# GO Feature Flag Relay Proxy configuration",
    "flagSets:",
    `  - name: ${JSON.stringify(flagset.name)}`,
    "    apiKeys:",
    ...keys.map((k) => `      - ${JSON.stringify(k)}`),
    "    retriever:",
    '      kind: "postgresql"',
    '      uri: "postgres://<user>:<password>@<host>:5432/<db>?sslmode=require"',
    '      table: "goff_flags"',
    "      columns:",
    '        flag_name: "flag_name"',
    '        config: "config"',
    `      # Filter rows for this Studio flagset:`,
    `      # flagset UUID: ${flagset.id}`,
    `      where: "flagset = '${flagset.id}'"`,
  ];
  const enrichment = flagset.evaluationContextEnrichment;
  if (enrichment && Object.keys(enrichment).length > 0) {
    lines.push("    evaluationContextEnrichment:");
    for (const [k, v] of Object.entries(enrichment)) {
      lines.push(`      ${k}: ${yamlScalar(v)}`);
    }
  }
  return lines.join("\n");
}

function defaultFallback(type: OpenFeatureType, payload: Payload): unknown {
  const defKey = payload.defaultRule?.variation;
  if (defKey && defKey in (payload.variations ?? {})) {
    return payload.variations[defKey];
  }
  if (type === "boolean") return false;
  if (type === "string") return "default";
  if (type === "integer") return 0;
  if (type === "float") return 0.0;
  return {};
}

export function sdkSnippet(
  lang: SnippetLang,
  flagName: string,
  payload: Payload,
): string {
  const type = inferFlagType(payload);
  const fallback = defaultFallback(type, payload);
  const key = JSON.stringify(flagName);

  if (lang === "typescript") {
    const method =
      type === "boolean"
        ? "getBooleanValue"
        : type === "string"
          ? "getStringValue"
          : type === "integer" || type === "float"
            ? "getNumberValue"
            : "getObjectValue";
    return [
      'import { OpenFeature } from "@openfeature/server-sdk";',
      "",
      "const client = OpenFeature.getClient();",
      `const value = await client.${method}(${key}, ${JSON.stringify(fallback)}, {`,
      '  targetingKey: "user-123",',
      '  email: "user@example.com",',
      "});",
    ].join("\n");
  }

  if (lang === "go") {
    const method =
      type === "boolean"
        ? "BooleanValue"
        : type === "string"
          ? "StringValue"
          : type === "integer"
            ? "IntValue"
            : type === "float"
              ? "FloatValue"
              : "ObjectValue";
    const goFallback =
      type === "object"
        ? "map[string]any{}"
        : JSON.stringify(fallback);
    return [
      'client := openfeature.NewClient("my-service")',
      'evalCtx := openfeature.NewEvaluationContext("user-123", map[string]any{',
      '    "email": "user@example.com",',
      "})",
      `value, err := client.${method}(ctx, ${key}, ${goFallback}, evalCtx)`,
    ].join("\n");
  }

  if (lang === "python") {
    const method =
      type === "boolean"
        ? "get_boolean_value"
        : type === "string"
          ? "get_string_value"
          : type === "integer"
            ? "get_integer_value"
            : type === "float"
              ? "get_float_value"
              : "get_object_value";
    const pyFallback =
      typeof fallback === "boolean"
        ? fallback
          ? "True"
          : "False"
        : JSON.stringify(fallback);
    return [
      "from openfeature import api",
      "from openfeature.evaluation_context import EvaluationContext",
      "",
      "client = api.get_client()",
      "ctx = EvaluationContext(",
      '    targeting_key="user-123",',
      '    attributes={"email": "user@example.com"},',
      ")",
      `value = client.${method}(${key}, ${pyFallback}, ctx)`,
    ].join("\n");
  }

  return [
    `curl -X POST "http://<relay-proxy-host>:1031/ofrep/v1/evaluate/flags/${encodeURIComponent(flagName)}" \\`,
    '  -H "Content-Type: application/json" \\',
    '  -H "X-API-Key: <your-flagset-api-key>" \\',
    '  -d \'{"context": {"targetingKey": "user-123", "email": "user@example.com"}}\'',
  ].join("\n");
}
