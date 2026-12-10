"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { companyFromBizfile, slugFor, type BizfileResult } from "@/lib/cosec/bizfile";

/**
 * Add a cosec client from their ACRA Business Profile (0366): upload the PDF,
 * check what it says, choose the FYE if the profile has none yet, save.
 */

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const lastDay = (m: number) => new Date(Date.UTC(2001, m, 0)).getUTCDate();
const nice = (iso?: string) => {
  if (!iso) return "—";
  const [y, m, d] = iso.split("-").map(Number);
  return `${d} ${MONTHS[m - 1].slice(0, 3)} ${y}`;
};

export default function NewClient({ preview }: { preview: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [b, setB] = useState<BizfileResult | null>(null);
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [month, setMonth] = useState(12);
  const [day, setDay] = useState(31);
  const [tag, setTag] = useState("");

  async function read(file: File) {
    setBusy(true);
    setError(null);
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await fetch("/api/cosec/bizfile", { method: "POST", body: form });
      const j = (await res.json().catch(() => null)) as { result?: BizfileResult; error?: string } | null;
      if (!res.ok || !j?.result) throw new Error(j?.error ?? "That file could not be read.");
      setB(j.result);
      setName(j.result.company.name);
      setSlug(j.result.company.slug);
      if (j.result.company.fye) {
        const [m, d] = j.result.company.fye.split("-").map(Number);
        setMonth(m);
        setDay(d);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "That file could not be read.");
    } finally {
      setBusy(false);
    }
  }

  async function save() {
    if (!b) return;
    setBusy(true);
    setError(null);
    const fye = `${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    const company = { ...companyFromBizfile(b, fye), name: name.trim(), slug, tag: tag.trim() || undefined };
    try {
      const res = await fetch("/api/cosec/companies", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(company) });
      const j = (await res.json().catch(() => null)) as { slug?: string; error?: string } | null;
      if (!res.ok || !j?.slug) throw new Error(j?.error ?? "Could not save.");
      router.push(`/cosec/${j.slug}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save.");
      setBusy(false);
    }
  }

  return (
    <section className="cs-box">
      <h2>1. Upload the client&apos;s ACRA Business Profile</h2>
      <p className="cs-note">The PDF the client sends (Bizfile). The company, officers, shareholders, share capital and last AGM / annual return fill in below. ID numbers and home addresses are not kept.</p>
      <label className="cs-btn cs-upload">
        {busy && !b ? "Reading…" : b ? "Upload a different profile" : "Choose the PDF"}
        <input type="file" accept="application/pdf" hidden onChange={(e) => e.target.files?.[0] && void read(e.target.files[0])} />
      </label>
      {error && <p className="cs-err" role="alert">{error}</p>}

      {b && (
        <div className="cs-new">
          <h2>2. Check and save</h2>
          <div className="cs-form">
            <label>Company name<input value={name} onChange={(e) => { setName(e.target.value); setSlug(slugFor(e.target.value)); }} /></label>
            <label>Page address<span className="cs-addr">foundersdoc.com/cosec/<input value={slug} onChange={(e) => setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""))} /></span></label>
            <label>
              Financial year end{!b.company.fye && <span className="cs-warn"> – not on the profile yet: choose it</span>}
              <span className="cs-fye">
                <select value={day} onChange={(e) => setDay(Number(e.target.value))}>
                  {Array.from({ length: lastDay(month) }, (_, k) => k + 1).map((d) => <option key={d} value={d}>{d}</option>)}
                </select>
                <select value={month} onChange={(e) => { const m = Number(e.target.value); setMonth(m); setDay((d) => Math.min(d, lastDay(m))); }}>
                  {MONTHS.map((m, k) => <option key={m} value={k + 1}>{m}</option>)}
                </select>
              </span>
            </label>
            <label>Short note (optional)<input value={tag} placeholder="e.g. ESOP holding company" onChange={(e) => setTag(e.target.value)} /></label>
          </div>
          <dl className="cs-dl">
            <div><dt>UEN</dt><dd>{b.company.uen ?? "—"}</dd></div>
            <div><dt>Incorporated</dt><dd>{nice(b.company.incorporated)}</dd></div>
            <div><dt>Company type</dt><dd>{b.company.companyType ?? "—"}</dd></div>
            <div><dt>Registered office</dt><dd>{b.company.registeredOffice ?? "—"}</dd></div>
            <div><dt>Share capital</dt><dd>{b.shares ? `${b.shares.issued.toLocaleString("en-SG")} ${b.shares.class ?? ""} shares` : "—"}</dd></div>
            <div><dt>Last AGM / annual return</dt><dd>{nice(b.lastAgm)} / {nice(b.lastAr)}</dd></div>
            <div><dt>Officers</dt><dd>{b.people.map((p) => `${p.name} (${p.role})`).join(", ") || "—"}</dd></div>
            <div><dt>Shareholders</dt><dd>{b.shareholders.map((s) => `${s.name} (${s.shares.toLocaleString("en-SG")})`).join(", ") || "—"}</dd></div>
          </dl>
          <div className="cs-actions">
            <button type="button" className="cs-btn gold" disabled={busy || !name.trim() || slug.length < 2} onClick={() => void save()}>
              {busy ? "Saving…" : "Save client"}
            </button>
            {preview && <span className="cs-note">Preview: saving needs the database.</span>}
          </div>
        </div>
      )}
    </section>
  );
}
