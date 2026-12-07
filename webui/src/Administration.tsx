import { Select } from "./Select";
import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { api } from "./api";
import {
  Confirm,
  Empty,
  ErrorBox,
  Field,
  Form,
  Loading,
  Modal,
  useResource,
} from "./ui";
import type { Company, Me, Member, Team } from "./types";

export { Flagsets } from "./Flagsets";

export function Members({
  path,
  admin,
  company = false,
  mono = false,
  currentUser,
}: {
  path: string;
  admin: boolean;
  company?: boolean;
  mono?: boolean;
  currentUser: string;
}) {
  const resource = useResource(() => api<Member[]>(`${path}/members`), [path]);
  const [adding, setAdding] = useState(false);
  const [remove, setRemove] = useState<Member>();
  const [update, setUpdate] = useState<{ member: Member; role: string }>();
  const roles = company ? ["member", "admin"] : ["viewer", "editor", "admin"];
  return (
    <>
      <div className="section-heading">
        <h3>Members</h3>
        <button disabled={!admin} onClick={() => setAdding(true)}>
          <Plus size={16} /> Add member
        </button>
      </div>
      <p className="muted">
        {company
          ? "In single-company mode, users join automatically after their first sign-in. Revoke access in the identity provider."
          : "Company admins inherit admin access. Explicit team roles apply to other members."}
      </p>
      <ErrorBox error={resource.error} />
      {resource.loading ? (
        <Loading />
      ) : !resource.data?.length ? (
        <Empty title="No explicit members" />
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Member</th>
                <th>Role</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {resource.data.map((m) => (
                <tr key={m.id}>
                  <td>
                    <strong>{m.name || m.email}</strong>
                    <small>
                      {m.email}
                      {m.userId === currentUser ? " · You" : ""}
                    </small>
                  </td>
                  <td>
                    <Select
                      aria-label={`Role for ${m.email}`}
                      disabled={!admin}
                      value={m.role}
                      onChange={(e) =>
                        setUpdate({ member: m, role: e.target.value })
                      }
                    >
                      {roles.map((r) => (
                        <option key={r}>{r}</option>
                      ))}
                    </Select>
                  </td>
                  <td>
                    <button
                      aria-label={`Remove ${m.email}`}
                      disabled={!admin || (company && mono)}
                      onClick={() => setRemove(m)}
                    >
                      <Trash2 size={16} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {adding && (
        <AddMemberModal
          path={path}
          company={company}
          roles={roles}
          defaultRole={company ? "member" : "viewer"}
          close={() => setAdding(false)}
          done={() => {
            setAdding(false);
            resource.reload();
          }}
        />
      )}
      {remove && (
        <Confirm
          title="Remove member"
          message={`Remove ${remove.email} from this ${company ? "company" : "team"}?`}
          action={async () => {
            await api(`${path}/members/${remove.userId}`, "DELETE");
            resource.reload();
          }}
          close={() => setRemove(undefined)}
        />
      )}
      {update && (
        <Modal title="Change member role" close={() => setUpdate(undefined)}>
          <Form
            label="Change role"
            cancel={() => setUpdate(undefined)}
            submit={async () => {
              await api(`${path}/members/${update.member.userId}`, "PATCH", {
                role: update.role,
              });
              setUpdate(undefined);
              resource.reload();
            }}
          >
            <p>
              Change {update.member.email} from {update.member.role} to{" "}
              {update.role}? Your own access may change immediately.
            </p>
          </Form>
        </Modal>
      )}
    </>
  );
}

function AddMemberModal({
  path,
  company,
  roles,
  defaultRole,
  close,
  done,
}: {
  path: string;
  company: boolean;
  roles: string[];
  defaultRole: string;
  close: () => void;
  done: () => void;
}) {
  const candidates = useResource(
    () =>
      company
        ? Promise.resolve<Member[]>([])
        : api<Member[]>(`${path}/addable-members`),
    [path, company],
  );
  const [email, setEmail] = useState("");
  const [role, setRole] = useState(defaultRole);
  const hasCandidates = !company && (candidates.data?.length ?? 0) > 0;
  const selectedEmail = email || candidates.data?.[0]?.email || "";
  return (
    <Modal title="Add member" close={close}>
      <Form
        label="Add member"
        cancel={close}
        submit={async () => {
          await api(`${path}/members`, "POST", {
            email: hasCandidates ? selectedEmail : email,
            role,
          });
          done();
        }}
      >
        <p>
          The user must sign in to Studio first.
          {!company && " The user must also belong to this company."}
        </p>
        {hasCandidates ? (
          <Field label="Company member">
            <Select
              required
              value={selectedEmail}
              onChange={(e) => setEmail(e.target.value)}
            >
              {candidates.data!.map((m) => (
                <option key={m.userId} value={m.email}>
                  {m.name ? `${m.name} (${m.email})` : m.email}
                </option>
              ))}
            </Select>
          </Field>
        ) : (
          <Field
            label="Email"
            hint={
              !company && !candidates.loading
                ? "All current company members are already on this team, or enter an email directly."
                : undefined
            }
          >
            <input
              required
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </Field>
        )}
        <Field label="Role">
          <Select value={role} onChange={(e) => setRole(e.target.value)}>
            {roles.map((r) => (
              <option key={r}>{r}</option>
            ))}
          </Select>
        </Field>
      </Form>
    </Modal>
  );
}

export function TeamSettings({
  team,
  me,
  admin,
  changed,
}: {
  team: Team;
  me: Me;
  admin: boolean;
  changed: () => void;
}) {
  const [name, setName] = useState(team.name);
  const [description, setDescription] = useState(team.description);
  const [remove, setRemove] = useState(false);
  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">ACCESS & OWNERSHIP</span>
          <h1>Team settings</h1>
          <p>Manage {team.name} and the people who can ship with it.</p>
        </div>
      </div>
      <div className="panel">
        <Form
          disabled={!admin}
          submit={async () => {
            await api(`/teams/${team.id}`, "PATCH", { name, description });
            changed();
          }}
        >
          <Field label="Team name">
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
        </Form>
      </div>
      <section>
        <Members
          path={`/teams/${team.id}`}
          admin={admin}
          currentUser={me.user.id}
        />
      </section>
      {admin && (
        <section className="danger-zone">
          <h3>Delete team</h3>
          <p>Deletes all flagsets, flags and API keys in this team.</p>
          <button className="danger" onClick={() => setRemove(true)}>
            Delete team
          </button>
        </section>
      )}
      {remove && (
        <Confirm
          title="Delete team"
          message={`Permanently delete ${team.name} and everything inside it?`}
          action={async () => {
            await api(`/teams/${team.id}`, "DELETE");
            changed();
          }}
          close={() => setRemove(false)}
        />
      )}
    </>
  );
}
export function NewTeam({
  companyId,
  close,
  done,
}: {
  companyId: string;
  close: () => void;
  done: () => void;
}) {
  const members = useResource(
    () => api<Member[]>(`/companies/${companyId}/members`),
    [companyId],
  );
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [email, setEmail] = useState("");
  const hasMembers = (members.data?.length ?? 0) > 0;
  const adminEmail = email || members.data?.[0]?.email || "";
  return (
    <Modal title="Create team" close={close}>
      <Form
        label="Create team"
        cancel={close}
        submit={async () => {
          await api(`/companies/${companyId}/teams`, "POST", {
            name,
            description,
            adminEmail: hasMembers ? adminEmail : email,
          });
          done();
          close();
        }}
      >
        <Field label="Team name">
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
        {hasMembers ? (
          <Field
            label="First team admin"
            hint="An existing member of this company."
          >
            <Select
              required
              value={adminEmail}
              onChange={(e) => setEmail(e.target.value)}
            >
              {members.data!.map((m) => (
                <option key={m.userId} value={m.email}>
                  {m.name ? `${m.name} (${m.email})` : m.email}
                </option>
              ))}
            </Select>
          </Field>
        ) : (
          <Field
            label="First team admin email"
            hint="An existing member of this company."
          >
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </Field>
        )}
      </Form>
    </Modal>
  );
}
export function Companies({
  me,
  mono,
  changed,
}: {
  me: Me;
  mono: boolean;
  changed: () => void;
}) {
  const companies = useResource(
    async () =>
      me.user.isSuperAdmin
        ? await api<Company[]>("/companies")
        : me.company
          ? [await api<Company>(`/companies/${me.company.companyId}`)]
          : [],
    [me.user.isSuperAdmin, me.company?.companyId],
  );
  const [id, setId] = useState(me.company?.companyId ?? "");
  const [creating, setCreating] = useState(false);
  const selected =
    companies.data?.find((c) => c.id === id) ?? companies.data?.[0];
  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">ORGANIZATION</span>
          <h1>Companies</h1>
          <p>Company membership and administrative access.</p>
        </div>
        {me.user.isSuperAdmin && !mono && (
          <button className="primary" onClick={() => setCreating(true)}>
            <Plus size={16} /> Create company
          </button>
        )}
      </div>
      <ErrorBox error={companies.error} />
      {companies.data && companies.data.length > 1 && (
        <Field label="Company">
          <Select
            value={selected?.id ?? ""}
            onChange={(e) => setId(e.target.value)}
          >
            {companies.data.map((c) => (
              <option value={c.id} key={c.id}>
                {c.displayName}
              </option>
            ))}
          </Select>
        </Field>
      )}
      {selected && (
        <CompanySettings
          key={selected.id}
          company={selected}
          me={me}
          mono={mono}
          changed={() => {
            companies.reload();
            changed();
          }}
        />
      )}{" "}
      {!companies.loading && !selected && <Empty title="No company yet" />}
      {creating && (
        <CompanyForm
          close={() => setCreating(false)}
          done={() => {
            companies.reload();
            changed();
          }}
          superAdmin
        />
      )}
    </>
  );
}
function CompanySettings({
  company,
  me,
  mono,
  changed,
}: {
  company: Company;
  me: Me;
  mono: boolean;
  changed: () => void;
}) {
  const [name, setName] = useState(company.displayName);
  const [description, setDescription] = useState(company.description);
  const [remove, setRemove] = useState(false);
  const admin =
    me.user.isSuperAdmin ||
    (me.company?.companyId === company.id && me.company.role === "admin");
  return (
    <>
      <div className="panel">
        <Form
          disabled={!admin}
          submit={async () => {
            await api(`/companies/${company.id}`, "PATCH", {
              displayName: name,
              description,
            });
            changed();
          }}
        >
          <Field label="Display name">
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
        </Form>
      </div>
      <section>
        <Members
          path={`/companies/${company.id}`}
          admin={admin}
          company
          mono={mono}
          currentUser={me.user.id}
        />
      </section>
      {me.user.isSuperAdmin && (
        <section className="danger-zone">
          <h3>Delete company</h3>
          <p>
            Deletes the company and every team, flagset, flag and key in it.
          </p>
          <button className="danger" onClick={() => setRemove(true)}>
            Delete company
          </button>
        </section>
      )}
      {remove && (
        <Confirm
          title="Delete company"
          message={`Delete ${company.displayName} and all managed resources?`}
          action={async () => {
            await api(`/companies/${company.id}`, "DELETE");
            changed();
          }}
          close={() => setRemove(false)}
        />
      )}
    </>
  );
}
export function CompanyForm({
  close,
  done,
  superAdmin = false,
}: {
  close: () => void;
  done: () => void;
  superAdmin?: boolean;
}) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [email, setEmail] = useState("");
  return (
    <Modal
      title={superAdmin ? "Create company" : "Welcome to Studio"}
      close={close}
    >
      <Form
        label="Create company"
        submit={async () => {
          await api(superAdmin ? "/companies" : "/onboarding/company", "POST", {
            displayName: name,
            description,
            ...(superAdmin ? { adminEmail: email } : {}),
          });
          done();
          close();
        }}
      >
        <p>
          {superAdmin
            ? "Assign an existing user without a company as the first admin."
            : "Create a company to start organizing teams and feature flags."}
        </p>
        <Field label="Company name">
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
        {superAdmin && (
          <Field label="First admin email">
            <input
              required
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </Field>
        )}
      </Form>
    </Modal>
  );
}
