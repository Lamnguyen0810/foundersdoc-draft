"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { KYC_KINDS, KYC_MAX, kindFromName, type KycKind } from "@/lib/cosec/kyc-core";
import type { KycView } from "@/lib/cosec/kyc";
import { PageHead } from "../../ui/Shell";
import Icon from "../../ui/Icon";
import { Empty, useFile } from "../../ui/kit";
import { day } from "../../ui/format";

/**
 * KYC (locked) (0412, huddle of 15 Dec 2026): passports, NRICs, proof of address, registers of controllers,
 * consents to act and anything carrying ID numbers or dates of birth. The team sees how many there are;
 * only people with KYC access see, add, open or delete them, and each of those is logged below.
 */

type Pending = { file: File; kind: KycKind; person: string; state: "ready" | "sending" | "done" | "error"; error?: string };
const size = (n: number | null) => (n ? (n > 1_048_576 ? `${(n / 1_048_576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`) : "—");
const ACTION = { add: "added", view: "opened", delete: "deleted" } as const;

export default function Kyc() {
  const { company: c, preview } = useFile();
  const [v, setV] = useState<KycView | null>(null);
  const [err, setErr] = useState("");
  const [pending, setPending] = useState<Pending[]>([]);
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    const r = await fetch(`/api/cosec/kyc?slug=${encodeURIComponent(c.slug)}`, { cache: "no-store" });
    const j = (await r.json().catch(() => ({}))) as KycView & { error?: string };
    if (!r.ok) return setErr(j.error || "The KYC section could not be opened.");
    setErr("");
    setV(j);
  }, [c.slug]);
  useEffect(() => {
    void load();
  }, [load]);

  const post = async (body: Record<string, unknown>) => {
    const r = await fetch("/api/cosec/kyc", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ slug: c.slug, ...body }) });
    const j = (await r.json().catch(() => ({}))) as Record<string, string>;
    if (!r.ok) throw new Error(j.error || "Something went wrong.");
    return j;
  };

  const pick = (files: FileList | null) => {
    if (!files) return;
    const list = Array.from(files); // read now: the picker is cleared straight after
    setPending((p) => [...p, ...list.map((file) => ({ file, kind: kindFromName(file.name), person: "", state: file.size > KYC_MAX ? ("error" as const) : ("ready" as const), error: file.size > KYC_MAX ? "Over 25 MB" : undefined }))]);
  };

  async function sendAll() {
    setBusy(true);
    for (let k = 0; k < pending.length; k++) {
      const p = pending[k];
      if (p.state !== "ready") continue;
      setPending((l) => l.map((x, i) => (i === k ? { ...x, state: "sending" } : x)));
      try {
        const s = await post({ action: "start", name: p.file.name, size: p.file.size });
        const fd = new FormData();
        fd.append("cacheControl", "3600");
        fd.append("", p.file, p.file.name);
        const up = await fetch(s.uploadUrl, { method: "PUT", headers: { "x-upsert": "false" }, body: fd });
        if (!up.ok) throw new Error("The upload did not go through.");
        await post({ action: "finish", path: s.path, name: s.name, kind: p.kind, person: p.person, size: p.file.size });
        setPending((l) => l.map((x, i) => (i === k ? { ...x, state: "done" } : x)));
      } catch (e) {
        setPending((l) => l.map((x, i) => (i === k ? { ...x, state: "error", error: e instanceof Error ? e.message : "Failed" } : x)));
      }
    }
    setBusy(false);
    await load();
  }

  async function open(id: string) {
    try {
      const j = await post({ action: "open", id });
      window.open(j.url, "_blank", "noopener");
      void load();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Could not open it.");
    }
  }
  async function remove(id: string, name: string) {
    if (!confirm(`Delete "${name}" for good? This cannot be undone.`)) return;
    try {
      await post({ action: "delete", id });
      void load();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Could not delete it.");
    }
  }

  const desc = "Passports, NRICs, proof of address, registers of controllers and anything else with ID numbers or dates of birth. Clients never see this page.";
  if (preview) return (<><PageHead title="KYC (locked)" desc={desc} /><Empty icon="lock" title="Not in the preview">The locked KYC section works on the live site only.</Empty></>);
  if (err && !v) return (<><PageHead title="KYC (locked)" desc={desc} /><div className="cs-box"><p className="cs-note">{err}</p></div></>);
  if (!v) return <PageHead title="KYC (locked)" desc={desc} />;
  if (!v.ready) return (<><PageHead title="KYC (locked)" desc={desc} /><Empty icon="lock" title="Not set up">SUPABASE_SECRET_KEY is needed in Vercel.</Empty></>);
  if (!v.access)
    return (
      <>
        <PageHead title="KYC (locked)" desc={desc} />
        <Empty icon="lock" title={`${v.count} KYC file${v.count === 1 ? "" : "s"} · locked`}>
          These hold personal data, so only people with KYC access can open them.
        </Empty>
      </>
    );

  const files = v.files ?? [];
  return (
    <>
      <PageHead title="KYC (locked)" desc={desc}>
        <button type="button" className="cs-btn gold" onClick={() => input.current?.click()}>
          <Icon name="plus" /> Add files
        </button>
        <input ref={input} type="file" multiple hidden accept=".pdf,.jpg,.jpeg,.png,.heic,.webp,.doc,.docx" onChange={(e) => (pick(e.target.files), (e.target.value = ""))} />
      </PageHead>
      {err && <div className="cs-box"><p className="cs-note">{err}</p></div>}

      {pending.length > 0 && (
        <section className="cs-box flush">
          <div className="cs-box-h">
            <h3>To add ({pending.filter((p) => p.state === "ready").length})</h3>
            <span className="cs-note">Check the kind and whose it is, then add. File names never keep ID numbers.</span>
          </div>
          <div className="cs-table">
            <table>
              <thead>
                <tr>
                  <th>File</th>
                  <th>Kind</th>
                  <th>Whose (name only)</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {pending.map((p, i) => (
                  <tr key={i}>
                    <td>
                      <b>{p.file.name}</b> <span className="cs-note">{size(p.file.size)}</span>
                    </td>
                    <td>
                      <select className="cs-input" value={p.kind} disabled={p.state !== "ready"} onChange={(e) => setPending((l) => l.map((x, k) => (k === i ? { ...x, kind: e.target.value as KycKind } : x)))}>
                        {(Object.keys(KYC_KINDS) as KycKind[]).map((k) => (
                          <option key={k} value={k}>
                            {KYC_KINDS[k]}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td>
                      <input className="cs-input" value={p.person} maxLength={160} placeholder="e.g. Jan Gruber" disabled={p.state !== "ready"} onChange={(e) => setPending((l) => l.map((x, k) => (k === i ? { ...x, person: e.target.value } : x)))} />
                    </td>
                    <td>{p.state === "done" ? <span className="cs-pill ok">Added</span> : p.state === "sending" ? "Adding…" : p.state === "error" ? <span className="cs-pill bad">{p.error}</span> : "Ready"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="cs-box-h">
            <button type="button" className="cs-btn" disabled={busy} onClick={() => setPending([])}>
              Clear
            </button>
            <button type="button" className="cs-btn gold" disabled={busy || !pending.some((p) => p.state === "ready")} onClick={() => void sendAll()}>
              {busy ? "Adding…" : "Add to KYC"}
            </button>
          </div>
        </section>
      )}

      <section className="cs-box flush">
        <div className="cs-box-h">
          <h3>
            <Icon name="lock" size={16} /> KYC files
          </h3>
          <span className="cs-note">{files.length} in total · every opening is logged</span>
        </div>
        {files.length ? (
          <div className="cs-table">
            <table>
              <thead>
                <tr>
                  <th>File</th>
                  <th>Kind</th>
                  <th>Whose</th>
                  <th>Added</th>
                  <th className="act" aria-label="Actions" />
                </tr>
              </thead>
              <tbody>
                {files.map((f) => (
                  <tr key={f.id}>
                    <td>
                      <b>{f.name}</b> <span className="cs-note">{size(f.size)}</span>
                    </td>
                    <td>{KYC_KINDS[f.kind]}</td>
                    <td>{f.person ?? "—"}</td>
                    <td className="nowrap">
                      {day(f.addedAt.slice(0, 10))}
                      {f.addedBy ? <span className="cs-note"> · {f.addedBy.split("@")[0]}</span> : null}
                    </td>
                    <td className="act nowrap">
                      <button type="button" className="cs-btn sm" onClick={() => void open(f.id)}>
                        Open
                      </button>{" "}
                      <button type="button" className="cs-btn sm" aria-label={`Delete ${f.name}`} onClick={() => void remove(f.id, f.name)}>
                        <Icon name="trash" size={14} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty icon="lock" title="No KYC files yet">Add passports, NRICs, proof of address and other personal-data files here, not in Documents.</Empty>
        )}
      </section>

      <section className="cs-box flush">
        <div className="cs-box-h">
          <h3>Who did what</h3>
          <span className="cs-note">The last 50 adds, openings and deletions</span>
        </div>
        {v.log?.length ? (
          <ul className="cs-kyc-log">
            {v.log.map((l, i) => (
              <li key={i}>
                <span className="cs-note">{new Date(l.at).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Singapore" })}</span> · <b>{l.userEmail?.split("@")[0] ?? "—"}</b> {ACTION[l.action]} {l.fileName ?? "a file"}
              </li>
            ))}
          </ul>
        ) : (
          <p className="cs-note" style={{ padding: "0 16px 16px" }}>Nothing yet.</p>
        )}
      </section>
    </>
  );
}
