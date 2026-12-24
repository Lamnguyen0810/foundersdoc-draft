"use client";

import { useState } from "react";
import { isFormer, officerChecks } from "@/lib/cosec/checks";
import { heldBase, sharesText } from "@/lib/cosec/shares";
import { addPerson, addShareholder, ceasePerson, removePerson, removeShareholder, updatePerson, updateShareholder } from "@/lib/cosec/edit";
import type { CosecCompany, CosecPerson, CosecShareholder } from "@/lib/cosec/types";
import { PageHead } from "../../ui/Shell";
import Icon from "../../ui/Icon";
import { ActionButton, Empty, Field, FormModal, RowMenu, Select, str, useFile } from "../../ui/kit";
import { day, initials } from "../../ui/format";

/** People and shares (0368): officers, quick checks against the Companies Act, shareholders. */

const ROLES = ["Director", "Secretary", "Alternate director", "Managing director", "Auditor", "Registrable controller"];
const RESIDENT: [string, string][] = [
  ["", "Not recorded"],
  ["yes", "Yes"],
  ["no", "No"],
];
const residentOf = (f: FormData) => (str(f, "resident") === "yes" ? true : str(f, "resident") === "no" ? false : undefined);
const sharesOf = (f: FormData) => Number(str(f, "shares").replace(/[,\s]/g, ""));

function PersonForm({ p, title, submit, onClose, change }: { p?: CosecPerson; title: string; submit: string; onClose: () => void; change: (x: CosecPerson) => (c: CosecCompany) => CosecCompany }) {
  const { today } = useFile();
  return (
    <FormModal
      title={title}
      submit={submit}
      onClose={onClose}
      change={(f) => change({ name: str(f, "name"), role: str(f, "role"), appointed: str(f, "appointed") || undefined, nationality: str(f, "nationality") || undefined, resident: residentOf(f), ceased: p?.ceased, ceasedUndated: p?.ceasedUndated })}
    >
      <Field label="Full name (as on Bizfile)" name="name" value={p?.name} required full />
      <Select label="Role" name="role" value={p?.role ?? "Director"} options={p && !ROLES.includes(p.role) ? [p.role, ...ROLES] : ROLES} />
      <Field label="Appointed on" name="appointed" type="date" value={p?.appointed ?? (p ? "" : today)} />
      <Field label="Nationality (optional)" name="nationality" value={p?.nationality} placeholder="e.g. Singapore citizen" />
      <Select label="Ordinarily resident in Singapore?" name="resident" value={p?.resident === true ? "yes" : p?.resident === false ? "no" : ""} options={RESIDENT} hint="For the s 145 check. No ID numbers are kept." />
    </FormModal>
  );
}

function HolderForm({ h, title, submit, onClose, change }: { h?: CosecShareholder; title: string; submit: string; onClose: () => void; change: (x: CosecShareholder) => (c: CosecCompany) => CosecCompany }) {
  return (
    <FormModal title={title} submit={submit} onClose={onClose} change={(f) => change({ name: str(f, "name"), shares: sharesOf(f), class: str(f, "class") || "Ordinary" })}>
      <Field label="Name" name="name" value={h?.name} required full />
      <Field label="Number of shares" name="shares" value={h?.shares} inputMode="numeric" required />
      <Field label="Class" name="class" value={h?.class ?? "Ordinary"} />
    </FormModal>
  );
}

export default function People() {
  const { company: c, today, edit: team, self } = useFile();
  const [edit, setEdit] = useState<number | null>(null);
  const [editH, setEditH] = useState<number | null>(null);
  const people = (c.data.people ?? []).map((p, i) => ({ p, i }));
  const now = people.filter(({ p }) => !isFormer(p));
  const former = people.filter(({ p }) => isFormer(p));
  const holders = c.data.shareholders ?? [];
  /* 0395: each holding as a share of what members hold (treasury shares left out) */
  const issued = heldBase(c);
  const checks = officerChecks(c);
  /* What the company would be left without if this officer goes (Osome stops the request; we warn the team). */
  const leaves = (p: CosecPerson, i: number): string | null => {
    const rest = now.filter((x) => x.i !== i).map((x) => x.p);
    const dirs = rest.filter((x) => /director/i.test(x.role) && !/alternate/i.test(x.role));
    if (/director/i.test(p.role) && !dirs.length) return "This is the only director. A company must have at least one director ordinarily resident in Singapore (s 145(1) Companies Act): appoint the replacement first.";
    if (/director/i.test(p.role) && p.resident === true && !dirs.some((x) => x.resident === true)) return "This is the only director recorded as resident in Singapore (s 145(1) Companies Act): check a resident director remains before filing.";
    if (/secretary/i.test(p.role) && !rest.some((x) => /secretary/i.test(x.role))) return "This is the only secretary. The office must not be left vacant for more than 6 months (s 171(4A) Companies Act).";
    return null;
  };

  return (
    <>
      <PageHead title="People and shares" desc={team ? "Officers and shareholders as on the register. Click a row to edit it." : "Your company’s officers and shareholders, as on the register."}>
        <ActionButton label="Add shareholder" variant="plain" render={(close) => <HolderForm title="Add a shareholder" submit="Add" onClose={close} change={(h) => (x) => addShareholder(x, h)} />} />
        <ActionButton label="Add officer" render={(close) => <PersonForm title="Add an officer" submit="Add" onClose={close} change={(p) => (x) => addPerson(x, p)} />} />
      </PageHead>

      <section className="cs-box">
        <div className="cs-box-h">
          <h3>Quick checks</h3>
          <span className="cs-note">{self ? "From what you have entered" : "From the file · the team confirms"}</span>
        </div>
        <ul className="cs-checks">
          {checks.map((k) => (
            <li key={k.label} className={k.ok === true ? "ok" : k.ok === false ? "bad" : "warn"}>
              <span className="cs-checkic">
                <Icon name={k.ok === true ? "check" : k.ok === false ? "alert" : "info"} size={14} />
              </span>
              <span>
                <b>{k.label}</b>
                <span className="cs-sub">
                  {k.detail ? `${k.detail} · ` : ""}
                  {k.rule}
                </span>
              </span>
            </li>
          ))}
        </ul>
      </section>

      <section className="cs-box flush">
        <div className="cs-box-h">
          <h3>Officers</h3>
          <span className="cs-note">{now.length} current</span>
        </div>
        {now.length ? (
          <div className="cs-table">
            <table>
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Role</th>
                  <th>Appointed</th>
                  <th className="cs-rule">Resident in SG</th>
                  <th className="act" aria-label="Actions" />
                </tr>
              </thead>
              <tbody>
                {now.map(({ p, i }) => (
                  <tr key={`${p.role}-${p.name}-${i}`} className={team ? "click" : undefined} onClick={team ? () => setEdit(i) : undefined}>
                    <td>
                      <span className="cs-person">
                        <span className="cs-av sm">{initials(p.name)}</span>
                        <b>{p.name}</b>
                      </span>
                    </td>
                    <td>{p.role}</td>
                    <td className="nowrap">{day(p.appointed)}</td>
                    <td className="cs-rule">{p.resident === true ? "Yes" : p.resident === false ? "No" : "—"}</td>
                    <td className="act">
                      <RowMenu
                        primary={{ label: "Edit", icon: "edit", render: (close) => <PersonForm p={p} title={`Edit ${p.name}`} submit="Save" onClose={close} change={(np) => (x) => updatePerson(x, i, np)} /> }}
                        items={[
                          {
                            label: "Ceased (resigned / removed)",
                            icon: "archive",
                            render: (close) => (
                              <FormModal
                                title={`${p.name} ceased as ${p.role.toLowerCase()}`}
                                intro={
                                  <>
                                    They stay on the file under Former officers, and a line is added to the history.
                                    {leaves(p, i) && (
                                      <span className="cs-warnbox">
                                        <Icon name="alert" size={14} /> {leaves(p, i)}
                                      </span>
                                    )}
                                  </>
                                }
                                submit="Save"
                                onClose={close}
                                change={(f) => (x) => ceasePerson(x, i, str(f, "date"))}
                              >
                                <Field label="Left office on" name="date" type="date" value={today} required />
                              </FormModal>
                            ),
                          },
                          {
                            label: "Remove (entered by mistake)",
                            icon: "trash",
                            danger: true,
                            render: (close) => <FormModal title={`Remove ${p.name}?`} intro="Only for an entry made by mistake. For a resignation, use “Ceased” instead." submit="Remove" danger onClose={close} change={() => (x) => removePerson(x, i)} />,
                          },
                        ]}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty icon="users" title="No officers on the file yet" />
        )}
        {former.length > 0 && (
          <details className="cs-former">
            <summary>Former officers ({former.length})</summary>
            <ul>
              {former.map(({ p, i }) => (
                <li key={`${p.name}-${i}`}>
                  <b>{p.name}</b> · {p.role} · {day(p.appointed)} – {p.ceased ? day(p.ceased) : "date not on file"}
                </li>
              ))}
            </ul>
          </details>
        )}
      </section>

      <section className="cs-box flush">
        <div className="cs-box-h">
          <h3>Shareholders</h3>
          <span className="cs-note">
            {c.data.shares ? `${sharesText(c.data.shares)} issued` : "Share capital not recorded"}
          </span>
        </div>
        {holders.length ? (
          <div className="cs-table">
            <table>
              <thead>
                <tr>
                  <th>Name</th>
                  <th className="num">Shares</th>
                  <th className="num">Holding</th>
                  <th className="cs-rule">Class</th>
                  <th className="act" aria-label="Actions" />
                </tr>
              </thead>
              <tbody>
                {holders.map((h, i) => {
                  const pct = issued ? (h.shares / issued) * 100 : 0;
                  return (
                    <tr key={`${h.name}-${i}`} className={team ? "click" : undefined} onClick={team ? () => setEditH(i) : undefined}>
                      <td>
                        <span className="cs-person">
                          <span className="cs-av sm">{initials(h.name)}</span>
                          <b>{h.name}</b>
                        </span>
                      </td>
                      <td className="num nowrap">{h.shares.toLocaleString("en-SG")}</td>
                      <td className="num">
                        <span className="cs-bar" aria-hidden>
                          <i style={{ width: `${Math.min(100, pct)}%` }} />
                        </span>
                        {pct.toFixed(pct % 1 ? 2 : 0)}%
                      </td>
                      <td className="cs-rule">{h.class ?? "Ordinary"}</td>
                      <td className="act">
                        <RowMenu
                          primary={{ label: "Edit", icon: "edit", render: (close) => <HolderForm h={h} title={`Edit ${h.name}`} submit="Save" onClose={close} change={(nh) => (x) => updateShareholder(x, i, nh)} /> }}
                          items={[{ label: "Remove", icon: "trash", danger: true, render: (close) => <FormModal title={`Remove ${h.name}?`} intro="A line is added to the history." submit="Remove" danger onClose={close} change={() => (x) => removeShareholder(x, i)} /> }]}
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty icon="coins" title="No shareholders on the file yet" />
        )}
      </section>

      {edit !== null && c.data.people?.[edit] && <PersonForm p={c.data.people[edit]} title={`Edit ${c.data.people[edit].name}`} submit="Save" onClose={() => setEdit(null)} change={(np) => (x) => updatePerson(x, edit, np)} />}
      {editH !== null && c.data.shareholders?.[editH] && <HolderForm h={c.data.shareholders[editH]} title={`Edit ${c.data.shareholders[editH].name}`} submit="Save" onClose={() => setEditH(null)} change={(nh) => (x) => updateShareholder(x, editH, nh)} />}
    </>
  );
}
