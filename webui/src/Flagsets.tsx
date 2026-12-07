import { useState } from "react";
import {
  Plus,
  Trash2,
  KeyRound,
  Eye,
  EyeOff,
  Copy,
  Settings,
  Terminal,
} from "lucide-react";
import { api } from "./api";
import {
  Confirm,
  Empty,
  ErrorBox,
  Field,
  Form,
  JsonInput,
  Loading,
  Modal,
  date,
  objectJSON,
  pretty,
  useResource,
} from "./ui";
import { relayProxyYaml } from "./snippets";
import type { APIKey, Flagset, Team } from "./types";

export function Flagsets({
  team,
  sets,
  edit,
  admin,
  reload,
  onInspectAudit,
}: {
  team: Team;
  sets: Flagset[];
  edit: boolean;
  admin: boolean;
  reload: () => void;
  onInspectAudit?: (flagsetId: string) => void;
}) {
  const [create, setCreate] = useState(false);
  const [selected, setSelected] = useState<Flagset>();
  const [remove, setRemove] = useState<Flagset>();
  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">CONFIGURATION / {team.name}</span>
          <h1>Flagsets</h1>
          <p>Isolated flag collections, connected to your relay proxies.</p>
        </div>
        <button
          className="primary"
          disabled={!edit}
          onClick={() => setCreate(true)}
        >
          <Plus size={16} /> Create flagset
        </button>
      </div>
      <div className="card-grid">
        {sets.map((f) => (
          <article className="panel flagset-card" key={f.id}>
            <div className="section-heading">
              <h2>{f.name}</h2>
              <span className="tag">Flagset</span>
            </div>
            <CopyId id={f.id} label={`Flagset ID for ${f.name}`} />
            <p>{f.description || "No description"}</p>
            <div className="flagset-counts">
              <span>
                <strong>{f.flagCount}</strong>flags
              </span>
              <span>
                <strong>{f.enabledFlagCount}</strong>enabled
              </span>
              <span>
                <strong>{f.apiKeyCount}</strong>keys
              </span>
            </div>
            <div className="actions">
              <button onClick={() => setSelected(f)}>
                <Settings size={16} /> Settings & keys
              </button>
              {onInspectAudit && (
                <button
                  type="button"
                  onClick={() => onInspectAudit(f.id)}
                >
                  Audit
                </button>
              )}
              <button
                aria-label={`Delete flagset ${f.name}`}
                disabled={!admin}
                onClick={() => setRemove(f)}
              >
                <Trash2 size={16} />
              </button>
            </div>
          </article>
        ))}
      </div>
      {!sets.length && (
        <Empty title="Create your first flagset">
          <p>
            Use separate flagsets for production and staging, or for independent
            applications.
          </p>
        </Empty>
      )}
      {create && (
        <FlagsetForm team={team} close={() => setCreate(false)} done={reload} />
      )}
      {selected && (
        <Modal
          title={`${selected.name} settings`}
          close={() => setSelected(undefined)}
        >
          <FlagsetSettings
            id={selected.id}
            admin={admin}
            edit={edit}
            changed={reload}
          />
        </Modal>
      )}
      {remove && (
        <Confirm
          title="Delete flagset"
          message={`Delete “${remove.name}”, all its flags, history, and relay-proxy keys?`}
          action={async () => {
            await api(`/flagsets/${remove.id}`, "DELETE");
            reload();
          }}
          close={() => setRemove(undefined)}
        />
      )}
    </>
  );
}

function FlagsetForm({
  team,
  existing,
  close,
  done,
  admin = true,
}: {
  team?: Team;
  existing?: Flagset;
  close: () => void;
  done: () => void;
  admin?: boolean;
}) {
  const [name, setName] = useState(existing?.name ?? "");
  const [description, setDescription] = useState(existing?.description ?? "");
  const [enrichment, setEnrichment] = useState(
    pretty(existing?.evaluationContextEnrichment ?? {}),
  );
  const [context, setContext] = useState(
    pretty(
      existing?.defaultTestingEvaluationContext ?? {
        targetingKey: "user-123",
        attributes: {},
      },
    ),
  );
  return (
    <Form
      disabled={!admin}
      label={existing ? "Save flagset" : "Create flagset"}
      cancel={existing ? undefined : close}
      submit={async () => {
        await api(
          existing ? `/flagsets/${existing.id}` : `/teams/${team!.id}/flagsets`,
          existing ? "PATCH" : "POST",
          {
            name,
            description,
            evaluationContextEnrichment: objectJSON(enrichment),
            defaultTestingEvaluationContext: objectJSON(context),
          },
        );
        done();
        if (!existing) close();
      }}
    >
      <Field label="Name">
        <input
          required
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </Field>
      <Field label="Description">
        <textarea
          value={description}
          onChange={(e) => setDescription(e.target.value)}
        />
      </Field>
      <JsonInput
        label="Evaluation context enrichment"
        value={enrichment}
        onChange={setEnrichment}
        rows={5}
      />
      <p className="hint">
        Merged into every evaluation; enrichment wins on key collision.
      </p>
      <JsonInput
        label="Default test context"
        value={context}
        onChange={setContext}
        rows={5}
      />
    </Form>
  );
}

function FlagsetSettings({
  id,
  admin,
  edit,
  changed,
}: {
  id: string;
  admin: boolean;
  edit: boolean;
  changed: () => void;
}) {
  const resource = useResource(() => api<Flagset>(`/flagsets/${id}`), [id]);
  return (
    <>
      <ErrorBox error={resource.error} />
      {resource.loading ? (
        <Loading />
      ) : (
        resource.data && (
          <FlagsetForm
            key={pretty(resource.data)}
            existing={resource.data}
            admin={admin}
            close={() => {}}
            done={() => {
              resource.reload();
              changed();
            }}
          />
        )
      )}
      <section>
        <h3>
          <KeyRound size={18} /> Relay-proxy API keys
        </h3>
        {edit ? (
          <Keys id={id} admin={admin} changed={changed} />
        ) : (
          <p className="notice">
            Viewer access cannot read relay-proxy credentials. Ask a team editor
            or admin.
          </p>
        )}
      </section>
      {resource.data && <RelayProxyGuide flagset={resource.data} />}
    </>
  );
}

function CopyId({ id, label }: { id: string; label: string }) {
  const [copied, setCopied] = useState("");
  return (
    <div className="flagset-id">
      <code title={id}>{id}</code>
      <button
        type="button"
        className="icon"
        aria-label={`Copy ${label}`}
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(id);
            setCopied("Copied");
          } catch {
            setCopied("Copy unavailable");
          }
        }}
      >
        <Copy size={14} />
      </button>
      {copied && <small role="status">{copied}</small>}
    </div>
  );
}

function RelayProxyGuide({ flagset }: { flagset: Flagset }) {
  const [copied, setCopied] = useState("");
  const yaml = relayProxyYaml(flagset);
  return (
    <section>
      <div className="section-heading">
        <h3>
          <Terminal size={18} /> Connect Relay Proxy
        </h3>
        <button
          type="button"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(yaml);
              setCopied("Copied");
            } catch {
              setCopied("Copy unavailable");
            }
          }}
        >
          <Copy size={14} /> Copy YAML
        </button>
      </div>
      <p className="hint">
        Replace the PostgreSQL URI and insert one of this flagset&apos;s API
        keys above.
      </p>
      <pre className="json">{yaml}</pre>
      {copied && <small role="status">{copied}</small>}
    </section>
  );
}

function Keys({
  id,
  admin,
  changed,
}: {
  id: string;
  admin: boolean;
  changed: () => void;
}) {
  const resource = useResource(
    () => api<APIKey[]>(`/flagsets/${id}/api-keys`),
    [id],
  );
  const [label, setLabel] = useState("");
  const [remove, setRemove] = useState<APIKey>();
  return (
    <>
      <p className="warning">
        These keys grant relay-proxy access outside Studio's user roles. Keep
        them secret.
      </p>
      <ErrorBox error={resource.error} />
      {resource.data?.map((k) => (
        <KeyRow key={k.id} item={k} admin={admin} revoke={() => setRemove(k)} />
      ))}
      {admin && (
        <Form
          label="Create key"
          submit={async () => {
            await api(`/flagsets/${id}/api-keys`, "POST", { label });
            setLabel("");
            resource.reload();
            changed();
          }}
        >
          <Field label="Key label">
            <input
              required
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="relay-proxy-production"
            />
          </Field>
        </Form>
      )}
      {remove && (
        <Confirm
          title="Revoke API key"
          message={`Revoke “${remove.label}”? Connected relay proxies will lose access.`}
          action={async () => {
            await api(`/flagsets/${id}/api-keys/${remove.id}`, "DELETE");
            resource.reload();
            changed();
          }}
          close={() => setRemove(undefined)}
        />
      )}
    </>
  );
}

function KeyRow({
  item,
  admin,
  revoke,
}: {
  item: APIKey;
  admin: boolean;
  revoke: () => void;
}) {
  const [show, setShow] = useState(false);
  const [copied, setCopied] = useState("");
  return (
    <div className="key-row">
      <strong>{item.label}</strong>
      <code>{show ? item.apiKey : "••••••••••••••••••••••••••••"}</code>
      <small>{date(item.createdAt)}</small>
      <div className="actions">
        <button
          aria-label={`${show ? "Hide" : "Reveal"} ${item.label}`}
          onClick={() => setShow(!show)}
        >
          {show ? <EyeOff size={16} /> : <Eye size={16} />}
        </button>
        <button
          aria-label={`Copy ${item.label}`}
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(item.apiKey);
              setCopied("Copied");
            } catch {
              setCopied(
                "Copy unavailable. Reveal the key and copy it manually.",
              );
            }
          }}
        >
          <Copy size={16} />
        </button>
        <button
          disabled={!admin}
          aria-label={`Revoke ${item.label}`}
          onClick={revoke}
        >
          <Trash2 size={16} />
        </button>
        <small role="status">{copied}</small>
      </div>
    </div>
  );
}
