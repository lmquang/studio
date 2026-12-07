import { useState } from "react";
import { diffLines, summarizePayloadDiff } from "./diff";
import type { Payload } from "./types";

function extractPayload(v: unknown): Payload | undefined {
  if (!v || typeof v !== "object" || Array.isArray(v)) return undefined;
  const obj = v as Record<string, unknown>;
  if ("variations" in obj && "defaultRule" in obj) return obj as unknown as Payload;
  if (obj.payload && typeof obj.payload === "object" && !Array.isArray(obj.payload)) {
    const inner = obj.payload as Record<string, unknown>;
    if ("variations" in inner && "defaultRule" in inner) {
      return inner as unknown as Payload;
    }
  }
  return undefined;
}

export function DiffView({
  before,
  after,
  beforeLabel = "Current",
  afterLabel = "Proposed",
}: {
  before: unknown;
  after: unknown;
  beforeLabel?: string;
  afterLabel?: string;
}) {
  const [changesOnly, setChangesOnly] = useState(false);
  const lines = diffLines(before, after);
  const visible = changesOnly ? lines.filter((l) => l.kind !== "same") : lines;
  const added = lines.filter((l) => l.kind === "add").length;
  const removed = lines.filter((l) => l.kind === "remove").length;
  const beforePayload = extractPayload(before);
  const afterPayload = extractPayload(after);
  const summary =
    beforePayload && afterPayload
      ? summarizePayloadDiff(beforePayload, afterPayload)
      : [];

  return (
    <div className="diff-wrap">
      {summary.length > 0 && (
        <ul className="diff-summary">
          {summary.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      )}
      <div className="diff-toolbar">
        <span className="muted">
          {beforeLabel} → {afterLabel} ·{" "}
          <strong className="diff-stat-add">+{added}</strong> /{" "}
          <strong className="diff-stat-remove">-{removed}</strong>
        </span>
        <label className="check compact">
          <input
            type="checkbox"
            checked={changesOnly}
            onChange={(e) => setChangesOnly(e.target.checked)}
          />{" "}
          Changes only
        </label>
      </div>
      {added === 0 && removed === 0 ? (
        <p className="muted">No differences.</p>
      ) : (
        <pre className="diff-code" aria-label="Configuration diff">
          {visible.map((line, i) => (
            <div key={i} className={`diff-line diff-${line.kind}`}>
              <span className="diff-sign">
                {line.kind === "add" ? "+" : line.kind === "remove" ? "-" : " "}
              </span>
              <span>{line.text}</span>
            </div>
          ))}
        </pre>
      )}
    </div>
  );
}
