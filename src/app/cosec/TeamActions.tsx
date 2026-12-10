"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { Deadline } from "@/lib/cosec/deadlines";
import type { CosecCompany, CosecDocument, CosecInvoice } from "@/lib/cosec/types";

/**
 * The team's buttons on a client's file (0366): mark a filing done, add a
 * document, add an invoice or mark one paid, add a line to the history.
 * Each saves the whole file (api/cosec/companies/<slug>) and adds a history
 * line, then the page reloads. Founders Doc admins only.
 */

type Action = "filing" | "document" | "invoice" | "paid" | "note" | null;
const todayIso = () => new Date(Date.now() + 8 * 3_600_000).toISOString().slice(0, 10);

export default function TeamActions({ company, open, preview }: { company: CosecCompany; open: Deadline[]; preview: boolean }) {
  const router = useRouter();
  const [action, setAction] = useState<Action>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [f, setF] = useState<Record<string, string>>({});
  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF((x) => ({ ...x, [k]: e.target.value }));
  const unpaid = (company.data.invoices ?? []).filter((i) => !i.paid);

  async function save(next: CosecCompany) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/cosec/companies/${company.slug}`, { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(next) });
      const j = (await res.json().catch(() => null)) as { error?: string } | null;
      if (!res.ok) throw new Error(j?.error ?? "Could not save.");
      setAction(null);
      setF({});
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save.");
    } finally {
      setBusy(false);
    }
  }

  const withHistory = (data: CosecCompany["data"], text: string, date = todayIso()) => ({ ...data, history: [...(data.history ?? []), { date, text }] });

  function submit() {
    const d = company.data;
    if (action === "filing") {
      const target = open.find((x) => `${x.fye}|${x.kind}` === f.which);
      if (!target) return setError("Choose the filing.");
      const done = f.date || todayIso();
      const filings = [...(d.filings ?? []).filter((x) => !(x.fye === target.fye && x.kind === target.kind)), { fye: target.fye, kind: target.kind, done, note: f.note || undefined }];
      return void save({ ...company, data: withHistory({ ...d, filings }, `${target.title} done`, done) });
    }
    if (action === "document") {
      if (!f.title?.trim()) return setError("Add the document's name.");
      const doc: CosecDocument = { title: f.title.trim(), folder: f.folder?.trim() || "Other", date: f.date || todayIso(), href: f.href?.trim() || undefined, signed: f.signed === "yes" || undefined };
      if (doc.href && !/^https:\/\//.test(doc.href)) return setError("The link must start with https://");
      return void save({ ...company, data: withHistory({ ...d, documents: [...(d.documents ?? []), doc] }, `Document added: ${doc.title}`) });
    }
    if (action === "invoice") {
      const amount = Number((f.amount ?? "").replace(/[^\d.]/g, ""));
      if (!f.number?.trim() || !amount || !f.due) return setError("Add the invoice number, amount and due date.");
      const inv: CosecInvoice = { number: f.number.trim(), description: f.description?.trim() || "Cosec services", amount, currency: "SGD", issued: f.issued || todayIso(), due: f.due };
      return void save({ ...company, data: withHistory({ ...d, invoices: [...(d.invoices ?? []), inv] }, `Invoice ${inv.number} sent`, inv.issued) });
    }
    if (action === "paid") {
      if (!f.which) return setError("Choose the invoice.");
      const paid = f.date || todayIso();
      const invoices = (d.invoices ?? []).map((i) => (i.number === f.which ? { ...i, paid } : i));
      return void save({ ...company, data: withHistory({ ...d, invoices }, `Invoice ${f.which} paid`, paid) });
    }
    if (action === "note") {
      if (!f.text?.trim()) return setError("Write the note.");
      return void save({ ...company, data: withHistory(d, f.text.trim(), f.date || todayIso()) });
    }
  }

  return (
    <section className="cs-box cs-team-actions">
      <h2>Team actions</h2>
      <div className="cs-actions">
        <button type="button" className={`cs-btn${action === "filing" ? " on" : ""}`} onClick={() => setAction("filing")}>Mark a filing done</button>
        <button type="button" className={`cs-btn${action === "document" ? " on" : ""}`} onClick={() => setAction("document")}>Add a document</button>
        <button type="button" className={`cs-btn${action === "invoice" ? " on" : ""}`} onClick={() => setAction("invoice")}>Add an invoice</button>
        {unpaid.length > 0 && <button type="button" className={`cs-btn${action === "paid" ? " on" : ""}`} onClick={() => setAction("paid")}>Mark an invoice paid</button>}
        <button type="button" className={`cs-btn${action === "note" ? " on" : ""}`} onClick={() => setAction("note")}>Add to history</button>
      </div>

      {action && (
        <div className="cs-form">
          {action === "filing" && (
            <>
              <label>Filing<select value={f.which ?? ""} onChange={set("which")}><option value="">Choose…</option>{open.map((x) => <option key={`${x.fye}|${x.kind}`} value={`${x.fye}|${x.kind}`}>{x.title} (due {x.due})</option>)}</select></label>
              <label>Done on<input type="date" value={f.date ?? ""} onChange={set("date")} /></label>
              <label>Note (optional)<input value={f.note ?? ""} onChange={set("note")} placeholder="e.g. Filed with ACRA" /></label>
            </>
          )}
          {action === "document" && (
            <>
              <label>Name<input value={f.title ?? ""} onChange={set("title")} placeholder="e.g. AGM 2027 – resolutions" /></label>
              <label>Folder<input value={f.folder ?? ""} onChange={set("folder")} list="cs-folders" placeholder="e.g. AGM" /></label>
              <datalist id="cs-folders">{["Bizfile", "AGM", "Financial statements", "Tax", "ESOP", "Engagement", "Resolutions", "Registers"].map((x) => <option key={x} value={x} />)}</datalist>
              <label>Date<input type="date" value={f.date ?? ""} onChange={set("date")} /></label>
              <label>Link (Drive or FD Sign, optional)<input value={f.href ?? ""} onChange={set("href")} placeholder="https://…" /></label>
              <label>Signed?<select value={f.signed ?? ""} onChange={set("signed")}><option value="">No</option><option value="yes">Yes</option></select></label>
            </>
          )}
          {action === "invoice" && (
            <>
              <label>Invoice number<input value={f.number ?? ""} onChange={set("number")} placeholder="e.g. INV-1300" /></label>
              <label>What<input value={f.description ?? ""} onChange={set("description")} placeholder="e.g. Annual cosec renewal fee (2027–2028)" /></label>
              <label>Amount (S$)<input value={f.amount ?? ""} onChange={set("amount")} inputMode="decimal" placeholder="980" /></label>
              <label>Issued<input type="date" value={f.issued ?? ""} onChange={set("issued")} /></label>
              <label>Due<input type="date" value={f.due ?? ""} onChange={set("due")} /></label>
            </>
          )}
          {action === "paid" && (
            <>
              <label>Invoice<select value={f.which ?? ""} onChange={set("which")}><option value="">Choose…</option>{unpaid.map((i) => <option key={i.number} value={i.number}>{i.number} – S${i.amount}</option>)}</select></label>
              <label>Paid on<input type="date" value={f.date ?? ""} onChange={set("date")} /></label>
            </>
          )}
          {action === "note" && (
            <>
              <label>What happened<input value={f.text ?? ""} onChange={set("text")} placeholder="e.g. Reminder sent for the FY2027 accounts" /></label>
              <label>Date<input type="date" value={f.date ?? ""} onChange={set("date")} /></label>
            </>
          )}
          <div className="cs-actions">
            <button type="button" className="cs-btn gold" disabled={busy} onClick={submit}>{busy ? "Saving…" : "Save"}</button>
            <button type="button" className="cs-btn" disabled={busy} onClick={() => { setAction(null); setError(null); setF({}); }}>Cancel</button>
            {preview && <span className="cs-note">Preview: saving needs the database.</span>}
          </div>
          {error && <p className="cs-err" role="alert">{error}</p>}
        </div>
      )}
    </section>
  );
}
