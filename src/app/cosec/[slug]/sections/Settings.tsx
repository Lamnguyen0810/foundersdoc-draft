"use client";

import { useState } from "react";
import { setArchived, setClientEmails, setEsopCard, setPromos, setRules, setShortName, updateDetails, type Details } from "@/lib/cosec/edit";
import { cosecTag } from "@/lib/cosec/access-email";
import type { CosecCompany } from "@/lib/cosec/types";
import { PageHead } from "../../ui/Shell";
import Icon from "../../ui/Icon";
import { Empty, Field, FormModal, Select, TextArea, str, useFile } from "../../ui/kit";
import { MONTH_NAMES, day, fyeLabel } from "../../ui/format";
import ClientAccess from "./ClientAccess";

/**
 * Settings (0368, team only): the company's details and FYE, the retainer,
 * the client's email addresses and the ESOP card (0374), the client's access
 * (0383: who can log in, and the access email), and archiving. A client can log
 * in only once an address is added under Client access.
 */

const pad = (n: number) => String(n).padStart(2, "0");
const lastDay = (m: number) => new Date(Date.UTC(2001, m, 0)).getUTCDate();
const detailsOf = (c: CosecCompany): Details => ({ name: c.name, uen: c.uen, incorporated: c.incorporated, companyType: c.companyType, registeredOffice: c.registeredOffice, fye: c.fye, status: c.status, tag: c.tag, retainer: c.data.retainer });

function Row({ k, v }: { k: string; v?: string }) {
  return (
    <div>
      <dt>{k}</dt>
      <dd>{v || "—"}</dd>
    </div>
  );
}

type Panel = "company" | "fye" | "rules" | "retainer" | "emails" | "esop" | "promos" | "short" | "archive" | null;

export default function Settings() {
  const { company: c, team, edit, self } = useFile();
  const [panel, setPanel] = useState<Panel>(null);
  const close = () => setPanel(null);
  if (!edit) return <Empty icon="settings" title="Settings are for the Founders Doc team" />;
  const d = detailsOf(c);
  const archived = /archiv/i.test(c.status ?? "");
  const [fm, fd] = c.fye.split("-").map(Number);

  return (
    <>
      <PageHead title="Settings" desc={team ? "The company's details, its financial year end, the retainer and who can see this dashboard." : "Your company's details, its financial year end and which filings it makes."} />
      {team && self && (
        <p className="cs-banner">
          <Icon name="info" />
          <span>
            <b>Self sign-up.</b> The owner made this dashboard and keeps it themselves. Founders Doc is not the company secretary unless engaged.
          </span>
        </p>
      )}

      <section className="cs-box">
        <div className="cs-box-h">
          <h3>Company details</h3>
          <button type="button" className="cs-btn sm" onClick={() => setPanel("company")}>
            <Icon name="edit" /> Edit
          </button>
        </div>
        <dl className="cs-dl">
          <Row k="Name" v={c.name} />
          <Row k="UEN" v={c.uen} />
          <Row k="Company type" v={c.companyType} />
          <Row k="Incorporated" v={day(c.incorporated)} />
          <Row k="Registered office" v={c.registeredOffice} />
          <Row k="Short note" v={c.tag} />
          <Row k="Status" v={c.status} />
        </dl>
      </section>

      <section className="cs-box">
        <div className="cs-box-h">
          <h3>Financial year end</h3>
          <button type="button" className="cs-btn sm" onClick={() => setPanel("fye")}>
            <Icon name="edit" /> Change
          </button>
        </div>
        <p className="cs-big">{fyeLabel(c.fye)}</p>
        <p className="cs-note">Every deadline is worked out from this date. Change it only after the change of FYE is lodged with ACRA.</p>
      </section>


      <section className="cs-box">
        <div className="cs-box-h">
          <h3>Filing rules</h3>
          <button type="button" className="cs-btn sm" onClick={() => setPanel("rules")}>
            <Icon name="edit" /> Edit
          </button>
        </div>
        <dl className="cs-dl">
          <Row k="AGM" v={c.data.rules?.noAgm ? "Not held (s 175A Companies Act)" : "Held every year"} />
          <Row k="ECI" v={c.data.rules?.noEci ? "Not filed (IRAS waiver)" : "Filed every year"} />
        </dl>
        <p className="cs-note" style={{ marginTop: 10 }}>
          A filing the company does not make shows as “Not required” every year, so it is never flagged overdue. The annual return and Form C-S / C always stay.
        </p>
      </section>

      {team && (
        <>
        <section className="cs-box">
          <div className="cs-box-h">
            <h3>Retainer</h3>
            <button type="button" className="cs-btn sm" onClick={() => setPanel("retainer")}>
              <Icon name="edit" /> Edit
            </button>
          </div>
          <dl className="cs-dl">
            <Row k="Period" v={c.data.retainer?.period} />
            <Row k="Renews" v={c.data.retainer?.renews ? day(c.data.retainer.renews) : undefined} />
            <Row k="Yearly fee" v={c.data.retainer?.fee !== undefined ? `S$${c.data.retainer.fee.toLocaleString("en-SG")}` : undefined} />
            <Row k="Next billing" v={c.data.retainer?.nextBilling ? day(c.data.retainer.nextBilling) : undefined} />
            <Row k="Last billed" v={c.data.retainer?.lastBilled ? day(c.data.retainer.lastBilled) : undefined} />
            <div className="full">
              <dt>Covers</dt>
              <dd>{c.data.retainer?.covers?.join(" · ") || "—"}</dd>
            </div>
          </dl>
        </section>

        <section className="cs-box">
          <div className="cs-box-h">
            <h3>Client emails</h3>
            <button type="button" className="cs-btn sm" onClick={() => setPanel("emails")}>
              <Icon name="edit" /> Edit
            </button>
          </div>
          {(c.data.clientEmails ?? []).length ? (
            <ul className="cs-list">
              {(c.data.clientEmails ?? []).map((x) => (
                <li key={x}>{x}</li>
              ))}
            </ul>
          ) : (
            <p className="cs-big" style={{ fontSize: 15 }}>
              Not set
            </p>
          )}
          <p className="cs-note" style={{ marginTop: 10 }}>
            The client&apos;s own addresses or domains. An email is shown to the client only when everyone on it is Founders Doc or one of these; anything else stays with the team. After changing it, press “Check again” on the Emails page to sort the emails already added.
          </p>
        </section>

        <section className="cs-box">
          <div className="cs-box-h">
            <h3>ESOP card on the Overview</h3>
            <span className="cs-head-act">
              <span className={`cs-pill ${c.data.esopCard ? "ok" : "mute"}`}>{c.data.esopCard ? "On" : "Off"}</span>
              <button type="button" className="cs-btn sm" onClick={() => setPanel("esop")}>
                <Icon name="edit" /> Change
              </button>
            </span>
          </div>
          <p className="cs-note">For a client with an option plan: a short card on the Overview that introduces the Founders Doc ESOP dashboard. No prices or offers are shown.</p>
        </section>

        <section className="cs-box">
          <div className="cs-box-h">
            <h3>More from Founders Doc on the Overview</h3>
            <span className="cs-head-act">
              <span className={`cs-pill ${c.data.promos === false ? "mute" : "ok"}`}>{c.data.promos === false ? "Off" : "On"}</span>
              <button type="button" className="cs-btn sm" onClick={() => setPanel("promos")}>
                <Icon name="edit" /> Change
              </button>
            </span>
          </div>
          <p className="cs-note">FD Sign, FD ESOP, FD AI and FD Consult: a line each and a link to its page, and a “sign it with FD Sign” link on Documents. No prices are shown.</p>
        </section>

        <ClientAccess slug={c.slug} />

        <section className="cs-box">
          <div className="cs-box-h">
            <h3>Name in email subjects</h3>
            <button type="button" className="cs-btn sm" onClick={() => setPanel("short")}>
              <Icon name="edit" /> {c.data.shortName ? "Change" : "Set"}
            </button>
          </div>
          <p className="cs-big" style={{ fontSize: 15 }}>
            {cosecTag(c.data.shortName)}
          </p>
          <p className="cs-note" style={{ marginTop: 10 }}>
            The name the client is known by, for the subject of the access email, e.g. “{cosecTag(c.data.shortName)}: Your Dashboard Access”. The registered name is used inside the email.
          </p>
        </section>

        <section className="cs-box danger-zone">
          <div className="cs-box-h">
            <h3>{archived ? "Archived" : "Archive this client"}</h3>
            <button type="button" className={`cs-btn sm${archived ? "" : " danger-line"}`} onClick={() => setPanel("archive")}>
              <Icon name={archived ? "undo" : "archive"} /> {archived ? "Make live again" : "Archive"}
            </button>
          </div>
          <p className="cs-note">{archived ? "This client is archived: it stays on file but is listed at the bottom." : "When Founders Doc stops acting as secretary. Nothing is deleted; the file stays for the record."}</p>
        </section>
        </>
      )}

      {panel === "company" && (
        <FormModal
          title="Edit company details"
          wide
          onClose={close}
          change={(f) => (x) => updateDetails(x, { ...d, name: str(f, "name"), uen: str(f, "uen") || undefined, companyType: str(f, "companyType") || undefined, incorporated: str(f, "incorporated") || undefined, registeredOffice: str(f, "registeredOffice") || undefined, tag: str(f, "tag") || undefined, status: team ? str(f, "status") || undefined : c.status })}
        >
          <Field label="Company name" name="name" value={c.name} required full />
          <Field label="UEN" name="uen" value={c.uen} />
          <Field label="Incorporated" name="incorporated" type="date" value={c.incorporated} />
          <Field label="Company type" name="companyType" value={c.companyType} full />
          <TextArea label="Registered office" name="registeredOffice" value={c.registeredOffice} />
          <Field label="Short note" name="tag" value={c.tag} placeholder="e.g. ESOP holding company" />
          {team && <Select label="Status" name="status" value={c.status ?? "Live"} options={Array.from(new Set([c.status ?? "Live", "Live", "Archived"]))} />}
        </FormModal>
      )}
      {panel === "fye" && (
        <FormModal
          title="Change the financial year end"
          intro="The deadlines are worked out again from the new date. A line is added to the history."
          onClose={close}
          change={(f) => {
            const m = Number(str(f, "month"));
            const dd = Math.min(Number(str(f, "day")), lastDay(m));
            return (x) => updateDetails(x, { ...d, fye: `${pad(m)}-${pad(dd)}` });
          }}
        >
          <Select label="Day" name="day" value={String(fd)} options={Array.from({ length: 31 }, (_, k) => String(k + 1))} />
          <Select label="Month" name="month" value={String(fm)} options={MONTH_NAMES.map((n, k) => [String(k + 1), n] as [string, string])} />
        </FormModal>
      )}
      {panel === "rules" && (
        <FormModal title="Filing rules" intro="Change these only once you have checked the company qualifies. A line is added to the history." onClose={close} change={(f) => (x) => setRules(x, { noAgm: str(f, "agm") === "no", noEci: str(f, "eci") === "no" })}>
          <Select
            label="AGM"
            name="agm"
            value={c.data.rules?.noAgm ? "no" : "yes"}
            options={[
              ["yes", "Held every year"],
              ["no", "Not held (s 175A)"],
            ]}
            hint="s 175A: a private company that has dispensed with AGMs, or sends its financial statements to members in time."
            full
          />
          <Select
            label="ECI"
            name="eci"
            value={c.data.rules?.noEci ? "no" : "yes"}
            options={[
              ["yes", "Filed every year"],
              ["no", "Not filed (IRAS waiver)"],
            ]}
            hint="Check each year that the waiver still applies."
            full
          />
        </FormModal>
      )}
      {panel === "retainer" && (
        <FormModal
          title="Edit the retainer"
          onClose={close}
          change={(f) => (x) =>
            updateDetails(x, {
              ...d,
              retainer: {
                period: str(f, "period"),
                renews: str(f, "renews") || undefined,
                /* 0411: Founders Doc's yearly fee and when to bill it */
                fee: str(f, "fee") ? Number(str(f, "fee").replace(/[^\d.]/g, "")) : undefined,
                nextBilling: str(f, "nextBilling") || undefined,
                lastBilled: c.data.retainer?.lastBilled,
                covers: str(f, "covers")
                  .split(/\n|·/)
                  .map((s) => s.trim())
                  .filter(Boolean),
              },
            })
          }
        >
          <Field label="Period" name="period" value={c.data.retainer?.period} placeholder="e.g. 2026–2027" hint="Leave empty for no retainer." />
          <Field label="Renews (month)" name="renews" type="month" value={c.data.retainer?.renews?.slice(0, 7)} />
          <Field label="Yearly fee (S$)" name="fee" value={c.data.retainer?.fee} inputMode="decimal" placeholder="980" hint="Founders Doc's fee, no GST." />
          <Field label="Next billing date" name="nextBilling" type="date" value={c.data.retainer?.nextBilling} hint="Shows under To bill 30 days before. Moves on a year when the invoice is issued." />
          <TextArea label="Covers (one per line)" name="covers" value={c.data.retainer?.covers?.join("\n")} placeholder={"AGM documents\nAnnual return filing"} />
        </FormModal>
      )}
      {panel === "emails" && (
        <FormModal
          title="Client email addresses"
          intro="One per line: a full address (name@client.com) or a whole domain (@client.com). For a personal address such as Gmail, add the full address."
          onClose={close}
          change={(f) => (x) => setClientEmails(x, str(f, "emails").split(/[\n,;]+/))}
        >
          <TextArea label="Addresses or domains" name="emails" value={(c.data.clientEmails ?? []).join("\n")} placeholder={"@client.com\nfounder@gmail.com"} />
        </FormModal>
      )}
      {panel === "short" && (
        <FormModal title="Name in email subjects" intro="The short name the client is known by. Leave it empty to use “Founders Doc Cosec”." onClose={close} change={(f) => (x) => setShortName(x, str(f, "shortName"))}>
          <Field label="Short name" name="shortName" value={c.data.shortName} placeholder="e.g. Acme" full />
        </FormModal>
      )}
      {panel === "esop" && (
        <FormModal title="ESOP card on the Overview" intro="Shown to the client on their Overview once client login is on. The team sees it now, as the client will." onClose={close} change={(f) => (x) => setEsopCard(x, str(f, "on") === "yes")}>
          <Select
            label="Show the card"
            name="on"
            value={c.data.esopCard ? "yes" : "no"}
            options={[
              ["yes", "Yes"],
              ["no", "No"],
            ]}
            full
          />
        </FormModal>
      )}
      {panel === "promos" && (
        <FormModal title="More from Founders Doc" intro="A short section on the Overview that introduces our other products, and a link to FD Sign on Documents." onClose={close} change={(f) => (x) => setPromos(x, str(f, "on") === "yes")}>
          <Select
            label="Show it on this dashboard"
            name="on"
            value={c.data.promos === false ? "no" : "yes"}
            options={[
              ["yes", "Yes"],
              ["no", "No"],
            ]}
            full
          />
        </FormModal>
      )}
      {panel === "archive" && (
        <FormModal
          title={archived ? "Make this client live again?" : `Archive ${c.name}?`}
          intro={archived ? "It goes back on the list with its deadlines." : "It stays on file for the record and moves to the bottom of the list. You can make it live again at any time."}
          submit={archived ? "Make live" : "Archive"}
          danger={!archived}
          onClose={close}
          change={() => (x) => setArchived(x, !archived)}
        />
      )}
    </>
  );
}
