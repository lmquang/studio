import type { Flagset } from "./types";

export const QUERY_OPERATORS = [
  { value: "eq", label: "equals (eq)" },
  { value: "ne", label: "not equals (ne)" },
  { value: "co", label: "contains (co)" },
  { value: "sw", label: "starts with (sw)" },
  { value: "ew", label: "ends with (ew)" },
  { value: "in", label: "in list (in)" },
  { value: "gt", label: "greater than (gt)" },
  { value: "ge", label: "greater or equal (ge)" },
  { value: "lt", label: "less than (lt)" },
  { value: "le", label: "less or equal (le)" },
  { value: "pr", label: "is present (pr)" },
] as const;

export type QueryOperator = (typeof QUERY_OPERATORS)[number]["value"];

export interface QueryCondition {
  attribute: string;
  operator: QueryOperator;
  value: string;
  negate?: boolean;
}

export interface QueryModel {
  combinator: "and" | "or";
  conditions: QueryCondition[];
}

const OP_SET = new Set<string>(QUERY_OPERATORS.map((o) => o.value));

function formatLiteral(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed === "true" || trimmed === "false") return trimmed;
  if (trimmed !== "" && !Number.isNaN(Number(trimmed))) return trimmed;
  return JSON.stringify(trimmed);
}

function serializeCondition(c: QueryCondition): string {
  const attr = c.attribute.trim();
  if (!attr) return "";
  let expr = "";
  if (c.operator === "pr") {
    expr = `${attr} pr`;
  } else if (c.operator === "in") {
    const items = c.value
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)
      .map(formatLiteral);
    expr = `${attr} in [${items.join(", ")}]`;
  } else {
    expr = `${attr} ${c.operator} ${formatLiteral(c.value)}`;
  }
  return c.negate ? `not (${expr})` : expr;
}

export function serializeQuery(model: QueryModel): string {
  return model.conditions
    .map(serializeCondition)
    .filter(Boolean)
    .join(` ${model.combinator} `);
}

export function isJsonLogicQuery(query: string): boolean {
  const trimmed = query.trim();
  if (!trimmed.startsWith("{")) return false;
  try {
    const parsed: unknown = JSON.parse(trimmed);
    return !!parsed && typeof parsed === "object" && !Array.isArray(parsed);
  } catch {
    return false;
  }
}

function unquote(raw: string): string {
  const trimmed = raw.trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    try {
      return trimmed.startsWith('"')
        ? String(JSON.parse(trimmed))
        : trimmed.slice(1, -1);
    } catch {
      return trimmed.slice(1, -1);
    }
  }
  return trimmed;
}

function parseClause(raw: string): QueryCondition | null {
  let clause = raw.trim();
  let negate = false;
  const notMatch = /^not\s*\((.+)\)$/i.exec(clause);
  if (notMatch) {
    negate = true;
    clause = notMatch[1].trim();
  }
  const prMatch = /^([A-Za-z0-9_.-]+)\s+pr$/i.exec(clause);
  if (prMatch) {
    return { attribute: prMatch[1], operator: "pr", value: "", negate };
  }
  const inMatch = /^([A-Za-z0-9_.-]+)\s+in\s+\[(.+)\]$/i.exec(clause);
  if (inMatch) {
    const items = inMatch[2]
      .split(",")
      .map(unquote)
      .filter(Boolean)
      .join(", ");
    return { attribute: inMatch[1], operator: "in", value: items, negate };
  }
  const binMatch = /^([A-Za-z0-9_.-]+)\s+([A-Za-z]+)\s+(.+)$/.exec(clause);
  if (!binMatch) return null;
  const op = binMatch[2].toLowerCase();
  if (!OP_SET.has(op) || op === "pr" || op === "in") return null;
  return {
    attribute: binMatch[1],
    operator: op as QueryOperator,
    value: unquote(binMatch[3]),
    negate,
  };
}

function splitTopLevel(
  query: string,
): { combinator: "and" | "or"; parts: string[] } | null {
  const parts: string[] = [];
  let combinator: "and" | "or" | null = null;
  let depth = 0;
  let quote: string | null = null;
  let start = 0;
  for (let i = 0; i < query.length; i++) {
    const ch = query[i];
    if (quote) {
      if (ch === "\\" && i + 1 < query.length) i++;
      else if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
    } else if (ch === "(" || ch === "[") {
      depth++;
    } else if (ch === ")" || ch === "]") {
      depth--;
    } else if (depth === 0) {
      const rest = query.slice(i);
      const match = /^\s+(and|or)\s+/i.exec(rest);
      if (match) {
        const found = match[1].toLowerCase() as "and" | "or";
        if (combinator && combinator !== found) return null;
        combinator = found;
        parts.push(query.slice(start, i));
        i += match[0].length - 1;
        start = i + 1;
      }
    }
  }
  parts.push(query.slice(start));
  return { combinator: combinator ?? "and", parts };
}

export function parseQuery(query: string): QueryModel | null {
  const trimmed = query.trim();
  if (!trimmed) {
    return {
      combinator: "and",
      conditions: [{ attribute: "", operator: "eq", value: "", negate: false }],
    };
  }
  if (isJsonLogicQuery(trimmed)) return null;
  const split = splitTopLevel(trimmed);
  if (!split) return null;
  const conditions: QueryCondition[] = [];
  for (const part of split.parts) {
    const parsed = parseClause(part);
    if (!parsed) return null;
    conditions.push(parsed);
  }
  return { combinator: split.combinator, conditions };
}

export function extractAttributes(flagset?: Flagset): string[] {
  const keys = new Set<string>(["targetingKey"]);
  const testCtx = flagset?.defaultTestingEvaluationContext;
  if (testCtx && typeof testCtx === "object") {
    const attrs = (testCtx as Record<string, unknown>).attributes;
    if (attrs && typeof attrs === "object" && !Array.isArray(attrs)) {
      for (const k of Object.keys(attrs as Record<string, unknown>)) keys.add(k);
    }
  }
  const enrich = flagset?.evaluationContextEnrichment;
  if (enrich && typeof enrich === "object") {
    for (const k of Object.keys(enrich)) keys.add(k);
  }
  return [...keys];
}
