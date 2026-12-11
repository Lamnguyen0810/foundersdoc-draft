"use client";

import { useState } from "react";
import { companyFromBizfile, type BizfileResult } from "@/lib/cosec/bizfile";
import Icon from "../ui/Icon";

/**
 * The sign-up form for your own company dashboard (0375): the company's name
 * and financial year end are enough; the ACRA Business Profile fills in the
 * rest if you have it. Nothing is saved until "Create my dashboard".
 */

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const lastDay = (m: number) => new Date(Date.UTC(2001, m, 0)).getUTCDate();

export default function StartForm({ preview }: { preview: boolean }) {
  const [busy, setBusy] = useState<"read" | "save" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [b, setB] = useState<BizfileResult | null>(null);
  const [name, setName] = useState("");
  const [uen, setUen] = useState("");
  const [inc, setInc] = useState("");
  const [month, setMonth] = useState(12);
  const [day, setDay] = useState(31);
  const [agree, setAgree] = useState(false);

  async function read(file: File) {
    setBusy("read");
    setError(null);
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await fetch("/api/cosec/bizfile", { method: "POST", body: form });
      const j = (await res.json().catch(() => null)) as { result?: BizfileResult; error?: string } | null;
      if (!res.ok || !j?.result) throw new Error(j?.error ?? "That file could not be read.");
      setB(j.result);
      setName(j.result.company.name);
      setUen(j.result.company.uen ?? "");
      setInc(j.result.company.incorporated ?? "");
      if (j.result.company.fye) {
        const [m, d] = j.result.company.fye.split("-").map(Number);
        setMonth(m);
        setDay(d);
      }
    } catch (e) {
      setError(e instanceof Error ? `${e.message} You can type the details in instead.` : "That file could not be read. You can type the details in instead.");
    } finally {
      setBusy(null);
    }
  }

  async function save() {
    setBusy("save");
    setError(null);
    const fye = `${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    const from = b ? companyFromBizfile(b, fye) : null;
    try {
      const res = await fetch("/api/cosec/start", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name: name.trim(), fye, uen: uen.trim() || undefined, incorporated: inc || undefined, companyType: from?.companyType, registeredOffice: from?.registeredOffice, data: from?.data, agree }),
      });
      const j = (await res.json().catch(() => null)) as { slug?: string; error?: string; have?: boolean } | null;
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      if (j?.have) return window.location.assign("/cosec");
      if (!res.ok || !j?.slug) throw new Error(j?.error ?? "Your dashboard could not be made. Please try again.");
      /* A full page load, so the new dashboard is read fresh. */
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.assign(`/cosec/${j.slug}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Your dashboard could not be made. Please try again.");
      setBusy(null);
    }
  }

  return (
    <>
      <section className="cs-box">
        <div className="cs-box-h">
          <h3>1. Your ACRA Business Profile (optional)</h3>
        </div>
        <p className="cs-note">Upload your latest Bizfile as a PDF and we fill in the company, its officers, shareholders and share capital for you. The file is read once and not kept. ID numbers and home addresses are not kept.</p>
        <div className="cs-actions">
          <label className={`cs-btn cs-upload${busy ? " off" : ""}`}>
            <Icon name="file" /> {busy === "read" ? "Reading…" : b ? "Use a different file" : "Choose the PDF"}
            <input type="file" accept="application/pdf" hidden disabled={!!busy} onChange={(e) => e.target.files?.[0] && void read(e.target.files[0])} />
          </label>
          {b && (
            <span className="cs-pill ok">
              <Icon name="check" size={12} /> Read: {b.people.length} officer{b.people.length === 1 ? "" : "s"}, {b.shareholders.length} shareholder{b.shareholders.length === 1 ? "" : "s"}
            </span>
          )}
        </div>
      </section>

      <section className="cs-box">
        <div className="cs-box-h">
          <h3>2. Your company</h3>
        </div>
        <div className="cs-form">
          <label className="full">
            <span>
              Company name <i>*</i>
            </span>
            <input value={name} maxLength={160} placeholder="e.g. Sample Trading Pte. Ltd." onChange={(e) => setName(e.target.value)} />
          </label>
          <label>
            <span>UEN</span>
            <input value={uen} maxLength={12} placeholder="e.g. 202512345A" onChange={(e) => setUen(e.target.value.toUpperCase().replace(/[^0-9A-Z]/g, ""))} />
          </label>
          <label>
            <span>Date of incorporation</span>
            <input type="date" value={inc} onChange={(e) => setInc(e.target.value)} />
            <small>Used to work out your first financial year.</small>
          </label>
          <label className="full">
            <span>
              Financial year end <i>*</i>
            </span>
            <span className="cs-fye">
              <select aria-label="Day" value={day} onChange={(e) => setDay(Number(e.target.value))}>
                {Array.from({ length: lastDay(month) }, (_, k) => k + 1).map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
              <select
                aria-label="Month"
                value={month}
                onChange={(e) => {
                  const m = Number(e.target.value);
                  setMonth(m);
                  setDay((d) => Math.min(d, lastDay(m)));
                }}
              >
                {MONTHS.map((m, k) => (
                  <option key={m} value={k + 1}>
                    {m}
                  </option>
                ))}
              </select>
            </span>
            <small>Your AGM, annual return and tax filing dates are worked out from this date.</small>
          </label>
        </div>

        <label className="cs-agree">
          <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
          <span>I understand that this dashboard is a tool for keeping track of my company. Founders Doc is not my company secretary and does not file anything for me unless I engage Founders Doc to do so.</span>
        </label>

        {error && (
          <p className="cs-err" role="alert">
            <Icon name="alert" /> {error}
          </p>
        )}
        <div className="cs-actions">
          <button type="button" className="cs-btn gold" disabled={!!busy || name.trim().length < 2 || !agree} onClick={() => void save()}>
            {busy === "save" ? "Creating…" : "Create my dashboard"}
          </button>
          {preview && <span className="cs-note">Preview: kept on this computer only.</span>}
        </div>
      </section>
    </>
  );
}
