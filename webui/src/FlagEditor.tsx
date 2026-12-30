import { useEffect, useState } from "react";
import { Copy } from "lucide-react";
import { api, request } from "./api";
import {
  Empty,
  ErrorBox,
  Field,
  Form,
  Json,
  JsonInput,
  Loading,
  Modal,
  date,
  objectJSON,
  pretty,
  useResource,
} from "./ui";
import { payloadChanges, validatePayload } from "./payload";
import { PayloadEditor } from "./PayloadEditor";
import { DiffView } from "./DiffView";
import { inferFlagType, sdkSnippet, type SnippetLang } from "./snippets";
import type { Flag, Flagset, Page, Version } from "./types";

export { PayloadEditor };

export function FlagEditor({
  id,
  flagset,
  flagsets,
  edit,
  initialTab = "configuration",
  onTabChange,
  onInspectAudit,
  close,
  changed,
}: {
  id: string;
  flagset?: Flagset;
  flagsets?: Flagset[];
  edit: boolean;
  initialTab?: string;
  onTabChange?: (tab: string) => void;
  onInspectAudit?: (flagId: string) => void;
  close: () => void;
  changed: () => void;
}) {
  const resource = useResource(() => api<Flag>(`/flags/${id}`), [id]);
  const [dirty, setDirty] = useState(false);
  const safeClose = () => {
    if (!dirty || window.confirm("Discard unpublished changes?")) close();
  };
  const resolvedFlagset =
    flagset ??
    (resource.data && flagsets
      ? flagsets.find((fs) => fs.id === resource.data!.flagsetId)
      : undefined);
  return (
    <Modal title={resource.data?.name ?? "Feature flag"} close={safeClose}>
      {resource.loading ? (
        <Loading />
      ) : resource.error ? (
        <ErrorBox error={resource.error} />
      ) : (
        resource.data && (
          <FlagDetail
            key={`${id}-${resource.data.currentVersion}`}
            flag={resource.data}
            flagset={resolvedFlagset}
            edit={edit}
            initialTab={initialTab}
            onTabChange={onTabChange}
            onInspectAudit={onInspectAudit}
            reload={() => {
              setDirty(false);
              resource.reload();
              changed();
            }}
            close={safeClose}
            dirtyChanged={setDirty}
          />
        )
      )}
    </Modal>
  );
}

function FlagDetail({
  flag,
  flagset,
  edit,
  initialTab,
  onTabChange,
  onInspectAudit,
  reload,
  close,
  dirtyChanged,
}: {
  flag: Flag;
  flagset?: Flagset;
  edit: boolean;
  initialTab: string;
  onTabChange?: (tab: string) => void;
  onInspectAudit?: (flagId: string) => void;
  reload: () => void;
  close: () => void;
  dirtyChanged: (v: boolean) => void;
}) {
  const [tab, setTab] = useState(initialTab);
  const [payload, setPayload] = useState(flag.payload);
  const [review, setReview] = useState(false);
  const [comment, setComment] = useState("");
  const [invalidDraft, setInvalidDraft] = useState(false);
  const dirty = invalidDraft || pretty(payload) !== pretty(flag.payload);
  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);
  useEffect(() => {
    dirtyChanged(dirty);
  }, [dirty, dirtyChanged]);
  useEffect(() => {
    const handler = (e: BeforeUnloadEvent) => {
      if (dirty) e.preventDefault();
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [dirty]);
  const errors = validatePayload(payload);
  const selectTab = (next: string) => {
    setTab(next);
    onTabChange?.(next);
  };
  return (
    <>
      <div className="flag-meta">
        <span className={`status ${flag.disabled ? "" : "on"}`}>
          {flag.disabled ? "Disabled" : "Enabled"}
        </span>
        <span>Version {flag.currentVersion}</span>
        <span>{date(flag.updatedAt)}</span>
        {onInspectAudit && (
          <button
            type="button"
            className="subtle"
            onClick={() => onInspectAudit(flag.id)}
          >
            View audit log
          </button>
        )}
      </div>
      <div className="tabs">
        {[
          { id: "configuration", label: "Configuration" },
          { id: "test", label: "Test evaluation" },
          { id: "history", label: "History" },
          { id: "code", label: "Use in code" },
        ].map(({ id: t, label }) => (
          <button
            key={t}
            className={tab === t ? "active" : ""}
            onClick={() => selectTab(t)}
          >
            {label}
          </button>
        ))}
      </div>
      <div hidden={tab !== "configuration"}>
        <Form
          stickyActions
          disabled={!edit}
          label={review ? "Publish changes" : "Review changes"}
          cancel={close}
          submit={async () => {
            if (invalidDraft)
              throw new Error("Fix the invalid JSON before publishing.");
            if (errors.length) throw new Error(errors.join("\n"));
            if (!review) {
              setReview(true);
              return;
            }
            const current = await api<Flag>(`/flags/${flag.id}`);
            if (current.currentVersion !== flag.currentVersion)
              throw new Error(
                "This flag changed while you were editing. Close and reopen it before saving to avoid overwriting changes.",
              );
            await api(`/flags/${flag.id}`, "PUT", { payload, comment });
            reload();
          }}
        >
          {!edit && (
            <p className="notice">
              Read-only access. Ask a team admin for editor permissions.
            </p>
          )}
          {review ? (
            <>
              <h3>Review before publishing</h3>
              <p>
                Changed sections:{" "}
                {payloadChanges(flag.payload, payload).join(", ") || "None"}
              </p>
              <DiffView
                before={flag.payload}
                after={payload}
                beforeLabel={`Version ${flag.currentVersion}`}
                afterLabel="Proposed"
              />
              <Field label="Change comment">
                <input
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  placeholder="Why are you making this change?"
                />
              </Field>
              <button type="button" onClick={() => setReview(false)}>
                Back to editor
              </button>
            </>
          ) : (
            <PayloadEditor
              value={payload}
              flagset={flagset}
              editable={edit}
              change={setPayload}
              invalid={setInvalidDraft}
            />
          )}
        </Form>
      </div>
      {tab === "test" && (
        <Evaluation flag={flag} flagset={flagset} dirty={dirty} />
      )}
      {tab === "history" && <History flag={flag} edit={edit} reload={reload} />}
      {tab === "code" && <CodeSnippets flag={flag} />}
    </>
  );
}

function CodeSnippets({ flag }: { flag: Flag }) {
  const [lang, setLang] = useState<SnippetLang>("typescript");
  const [copied, setCopied] = useState("");
  const snippet = sdkSnippet(lang, flag.name, flag.payload);
  const flagType = inferFlagType(flag.payload);
  return (
    <section>
      <div className="section-heading">
        <div>
          <h3>Use in code</h3>
          <p className="muted">
            OpenFeature type: <code>{flagType}</code>
          </p>
        </div>
        <button
          type="button"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(snippet);
              setCopied("Copied");
            } catch {
              setCopied("Copy unavailable");
            }
          }}
        >
          <Copy size={14} /> Copy snippet
        </button>
      </div>
      <div className="tabs">
        {(
          [
            ["typescript", "TypeScript"],
            ["go", "Go"],
            ["python", "Python"],
            ["ofrep", "OFREP curl"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            className={lang === id ? "active" : ""}
            onClick={() => {
              setLang(id);
              setCopied("");
            }}
          >
            {label}
          </button>
        ))}
      </div>
      <pre className="json">{snippet}</pre>
      {copied && <small role="status">{copied}</small>}
    </section>
  );
}

function Evaluation({
  flag,
  flagset,
  dirty,
}: {
  flag: Flag;
  flagset?: Flagset;
  dirty: boolean;
}) {
  const [context, setContext] = useState(
    pretty(
      flagset?.defaultTestingEvaluationContext ?? {
        targetingKey: "user-123",
        attributes: { email: "admin@local.io" },
      },
    ),
  );
  const [result, setResult] = useState<unknown>();
  return (
    <Form
      label="Run evaluation"
      submit={async () =>
        setResult(
          await api(`/flags/${flag.id}/evaluate`, "POST", {
            evaluationContext: objectJSON(context),
          }),
        )
      }
    >
      <p className="notice">
        Evaluates the saved version {flag.currentVersion}, including flagset
        enrichment. {dirty && "Your unpublished edits are not evaluated."}
      </p>
      <JsonInput
        label="Evaluation context"
        value={context}
        onChange={setContext}
      />
      {result !== undefined && (
        <>
          <h3>Evaluation result</h3>
          <Json value={result} />
        </>
      )}
    </Form>
  );
}

function History({
  flag,
  edit,
  reload,
}: {
  flag: Flag;
  edit: boolean;
  reload: () => void;
}) {
  const [page, setPage] = useState(1);
  const versions = useResource(
    () =>
      request<Page<Version>>(
        `/flags/${flag.id}/versions?page=${page}&pageSize=20`,
      ),
    [flag.id, page],
  );
  const [selected, setSelected] = useState<Version>();
  const [comment, setComment] = useState("");
  return (
    <>
      <ErrorBox error={versions.error} />
      {versions.loading ? (
        <Loading />
      ) : !versions.data?.data.length ? (
        <Empty title="No versions yet" />
      ) : (
        versions.data.data.map((v) => (
          <div className="history-row" key={v.id}>
            <div>
              <strong>Version {v.versionNumber}</strong>
              <p>{v.comment || "No comment"}</p>
              <small>
                {v.createdByName ?? "Unknown author"} · {date(v.createdAt)}
              </small>
            </div>
            <button onClick={() => setSelected(v)}>Compare / restore</button>
          </div>
        ))
      )}
      <div className="pagination">
        <button disabled={page === 1} onClick={() => setPage(page - 1)}>
          Previous
        </button>
        <span>Page {page}</span>
        <button
          disabled={page >= (versions.data?.totalPages ?? 1)}
          onClick={() => setPage(page + 1)}
        >
          Next
        </button>
      </div>
      {selected && (
        <div className="panel">
          <h3>Version {selected.versionNumber} compared with current</h3>
          <DiffView
            before={flag.payload}
            after={selected.payload}
            beforeLabel={`Current (v${flag.currentVersion})`}
            afterLabel={`Version ${selected.versionNumber}`}
          />
          <Form
            disabled={!edit || selected.versionNumber === flag.currentVersion}
            label={`Restore version ${selected.versionNumber}`}
            submit={async () => {
              await api(
                `/flags/${flag.id}/versions/${selected.versionNumber}/rollback`,
                "POST",
                { comment },
              );
              reload();
            }}
          >
            <p className="warning">
              Restoring creates a new version. It does not erase history or
              change the separate enabled/disabled state.
            </p>
            <Field label="Rollback comment">
              <input
                value={comment}
                onChange={(e) => setComment(e.target.value)}
              />
            </Field>
          </Form>
        </div>
      )}
    </>
  );
}
