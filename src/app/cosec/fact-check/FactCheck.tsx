"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { FC_MAX, FC_PICKS, fcDocHref, fcProgress, type FcAnswer, type FcFile, type FcPick, type FcQuestion, type FcView } from "@/lib/cosec/factcheck-core";
import Icon from "../ui/Icon";

/**
 * 0413: one card per question: what we found, the question, links to the related documents on the client's
 * dashboard, and the answer (text, a pick and date for filings, files). Submit, edit and delete; a progress bar
 * on top moves as answers come in.
 * 0434: a panel on the right tracks every question (answered, to follow up, open) with who answered; pressing
 * one goes straight to its card, and "Next open question" walks through what is left. On a phone it folds into
 * a list above the questions.
 */

type Draft = { answer: string; pick: FcPick | null; doneOn: string; filedBy: string; files: FcFile[] };
const blank = (a?: FcAnswer): Draft => ({ answer: a?.answer ?? "", pick: a?.pick ?? null, doneOn: a?.doneOn ?? "", filedBy: a?.filedBy ?? "", files: [...(a?.files ?? [])] });
const size = (n: number) => (n > 1_048_576 ? `${(n / 1_048_576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
const when = (t: string) => new Date(t).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Singapore" });
const dateOf = (d: string) => new Date(`${d}T00:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });

async function post(token: string, body: Record<string, unknown>) {
  const r = await fetch("/api/cosec/factcheck", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...body, t: token }) });
  const j = (await r.json().catch(() => ({}))) as Record<string, string>;
  if (!r.ok) throw new Error(j.error || "Something went wrong.");
  return j;
}

export default function FactCheck({ token }: { token: string }) {
  const [v, setV] = useState<FcView | null>(null);
  const [err, setErr] = useState("");
  const [client, setClient] = useState("All");
  const [kinds, setKinds] = useState({ q: true, f: true });
  const [open, setOpen] = useState(false);
  const [s, setS] = useState("");

  const load = useCallback(async () => {
    const r = await fetch(`/api/cosec/factcheck?t=${encodeURIComponent(token)}`, { cache: "no-store" });
    const j = (await r.json().catch(() => ({}))) as FcView & { error?: string };
    if (!r.ok) return setErr(j.error || "The fact-check page could not be opened.");
    setErr("");
    setV(j);
  }, [token]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- first load
    void load();
  }, [load]);

  const qs = useMemo(() => v?.questions ?? [], [v]);
  const answers = useMemo(() => v?.answers ?? {}, [v]);
  const clients = useMemo(() => ["All", ...Array.from(new Set(qs.filter((q) => q.kind !== "a").map((q) => q.client)))], [qs]);
  const prog = fcProgress(qs, answers);
  const shown = qs.filter((q) => {
    if (q.kind === "a") return false;
    if (client !== "All" && q.client !== client) return false;
    if ((q.kind === "q" && !kinds.q) || (q.kind === "f" && !kinds.f)) return false;
    if (open && (answers[q.id] || q.info)) return false;
    if (s && !`${q.client} ${q.company ?? ""} ${q.area} ${q.found} ${q.ask} ${q.docs.join(" ")}`.toLowerCase().includes(s.toLowerCase())) return false;
    return true;
  });
  const accepted = qs.filter((q) => q.kind === "a" && (client === "All" || q.client === client));

  if (err && !v) return <div className="cs-box"><p className="cs-note">{err}</p></div>;
  if (!v) return <p className="cs-note">Loading the questions…</p>;
  if (!v.ready) return <div className="cs-box"><p className="cs-note">SUPABASE_SECRET_KEY is needed in Vercel.</p></div>;

  /* 0434: go to a question's card, clearing any filter that hides it */
  const goTo = (id: string) => {
    const q = qs.find((x) => x.id === id);
    if (q && !shown.some((x) => x.id === id)) {
      setClient("All");
      setKinds({ q: true, f: true });
      setOpen(false);
      setS("");
    }
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        const el = document.getElementById(id);
        if (!el) return;
        el.scrollIntoView({ behavior: "smooth", block: "start" });
        document.querySelectorAll(".fc-flash").forEach((x) => x.classList.remove("fc-flash"));
        void el.offsetWidth;
        el.classList.add("fc-flash");
      }),
    );
  };
  const todo = qs.filter((q) => q.kind !== "a" && !q.info && !answers[q.id]);

  return (
    <div className="fc-layout">
    <div className="fc-col">
      <section className="cs-box fc-prog" aria-label="Progress">
        <div className="fc-prog-top">
          <div>
            <b className="fc-big">{prog.done}</b>
            <span className="fc-of"> of {prog.total} answered</span>
          </div>
          <span className="fc-pct">{prog.pct}%</span>
        </div>
        <div className="fc-bar" role="progressbar" aria-valuemin={0} aria-valuemax={prog.total} aria-valuenow={prog.done} aria-label="Answered">
          <i style={{ width: `${prog.pct}%` }} />
        </div>
        <div className="fc-per">
          {clients.slice(1).map((c) => {
            const p = fcProgress(qs.filter((q) => q.client === c), answers);
            return (
              <div key={c} className="fc-per-row">
                <span>{c}</span>
                <span className="fc-mini"><i style={{ width: `${p.pct}%` }} /></span>
                <span className="cs-note">{p.done}/{p.total}</span>
              </div>
            );
          })}
        </div>
      </section>

      <div className="fc-tools">
        <div className="fc-row" role="group" aria-label="Client">
          {clients.map((c) => (
            <button key={c} type="button" className={`fc-chip${client === c ? " on" : ""}`} aria-pressed={client === c} onClick={() => setClient(c)}>
              {c}
            </button>
          ))}
        </div>
        <div className="fc-row">
          <button type="button" className={`fc-chip${kinds.q ? " on" : ""}`} aria-pressed={kinds.q} onClick={() => setKinds((k) => ({ ...k, q: !k.q }))}>Questions</button>
          <button type="button" className={`fc-chip${kinds.f ? " on" : ""}`} aria-pressed={kinds.f} onClick={() => setKinds((k) => ({ ...k, f: !k.f }))}>Filings</button>
          <button type="button" className={`fc-chip${open ? " on" : ""}`} aria-pressed={open} onClick={() => setOpen((o) => !o)}>Unanswered only</button>
          <label className="cs-search fc-search">
            <Icon name="search" />
            <input value={s} onChange={(e) => setS(e.target.value)} placeholder="Search questions and documents" aria-label="Search" />
          </label>
        </div>
      </div>

      {clients.slice(1).flatMap((c) =>
        (["q", "f"] as const).map((k) => {
          const g = shown.filter((q) => q.client === c && q.kind === k);
          if (!g.length) return null;
          return (
            <section key={`${c}-${k}`} className="fc-group">
              <h2>
                {c} · {k === "q" ? "Questions" : "Filings to confirm"} <small>{g.filter((q) => answers[q.id]).length} of {g.length} answered</small>
              </h2>
              {k === "f" && <p className="cs-note">One row per filing. Pick an answer, add the date if it was done, and anything else that helps.</p>}
              {g.map((q) => (
                <Card key={q.id} q={q} a={answers[q.id]} reload={load} token={token} />
              ))}
            </section>
          );
        }),
      )}
      {!shown.length && <div className="cs-box"><p className="cs-note">Nothing matches these filters.</p></div>}

      {accepted.length > 0 && (
        <details className="cs-box fc-acc">
          <summary>Accepted, no action needed ({accepted.length})</summary>
          {accepted.map((q) => (
            <div key={q.id} className="fc-acc-row">
              <b>{q.client} · {q.area}</b>
              <p>{q.found}</p>
              <p className="cs-note">{q.ask}</p>
            </div>
          ))}
        </details>
      )}
    </div>
    <Tracker qs={qs} answers={answers} todo={todo} goTo={goTo} />
    </div>
  );
}

/** 0434: where each question stands, on the right; press one to go to it. */
const state = (q: FcQuestion, a?: FcAnswer): { cls: string; label: string } =>
  q.info ? { cls: "info", label: "For information" } : !a ? { cls: "open", label: "Open" } : a.pick === "Don't know" || a.pick === "Not done yet" ? { cls: "follow", label: a.pick } : { cls: "done", label: "Answered" };

function Tracker({ qs, answers, todo, goTo }: { qs: FcQuestion[]; answers: Record<string, FcAnswer>; todo: FcQuestion[]; goTo: (id: string) => void }) {
  const [onlyOpen, setOnlyOpen] = useState(false);
  const list = qs.filter((q) => q.kind !== "a");
  const groups = Array.from(new Set(list.map((q) => q.client)));
  const follow = list.filter((q) => state(q, answers[q.id]).cls === "follow").length;
  const body = (
    <>
      <div className="fc-trk-sum">
        <span><i className="fc-dot done" /> {list.filter((q) => state(q, answers[q.id]).cls === "done").length} answered</span>
        <span><i className="fc-dot follow" /> {follow} to follow up</span>
        <span><i className="fc-dot open" /> {todo.length} open</span>
      </div>
      <div className="fc-trk-act">
        <button type="button" className="cs-btn sm gold" disabled={!todo.length} onClick={() => todo[0] && goTo(todo[0].id)}>
          {todo.length ? "Next open question" : "All answered"} <Icon name="arrow" size={13} />
        </button>
        <label className="fc-trk-only">
          <input type="checkbox" checked={onlyOpen} onChange={(e) => setOnlyOpen(e.target.checked)} /> Open only
        </label>
      </div>
      <div className="fc-trk-list">
        {groups.map((g) => {
          const items = list.filter((q) => q.client === g && (!onlyOpen || !answers[q.id]));
          if (!items.length) return null;
          return (
            <div key={g} className="fc-trk-g">
              <b>{g}</b>
              {items.map((q) => {
                const a = answers[q.id];
                const st = state(q, a);
                return (
                  <button key={q.id} type="button" className={`fc-trk-q ${st.cls}`} onClick={() => goTo(q.id)} title={`${st.label}${a?.answeredBy ? ` · ${a.answeredBy}` : ""}`}>
                    <i className={`fc-dot ${st.cls}`} />
                    <span>
                      {q.num ? `${q.kind === "f" ? "F" : "Q"}${q.num} · ` : ""}
                      {q.area}
                      {a?.answeredBy && <small>{st.label} by {a.answeredBy}</small>}
                    </span>
                  </button>
                );
              })}
            </div>
          );
        })}
      </div>
    </>
  );
  return (
    <aside className="fc-trk" aria-label="All questions">
      <details className="fc-trk-box cs-box" open>
        <summary>All questions</summary>
        {body}
      </details>
    </aside>
  );
}

function Card({ q, a, reload, token }: { q: FcQuestion; a?: FcAnswer; reload: () => Promise<void>; token: string }) {
  const [editing, setEditing] = useState(!a);
  const [d, setD] = useState<Draft>(() => blank(a));
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");
  const [sure, setSure] = useState(false);
  const [over, setOver] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const isNew = !a;
  /* when an answer arrives or goes, the card follows (unless someone is typing in it) */
  useEffect(() => {
    if (busy) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- follow the saved answer
    setEditing(!a);
    setD(blank(a));
  }, [a]); // eslint-disable-line react-hooks/exhaustive-deps

  async function addFiles(list: File[]) {
    setErr("");
    for (let i = 0; i < list.length; i++) {
      const f = list[i];
      if (f.size > FC_MAX) {
        setErr(`${f.name} is over 25 MB.`);
        continue;
      }
      try {
        setBusy(`Uploading ${i + 1} of ${list.length}…`);
        const st = await post(token, { action: "upload", id: q.id, name: f.name, size: f.size });
        const fd = new FormData();
        fd.append("cacheControl", "3600");
        fd.append("", f, f.name);
        const up = await fetch(st.uploadUrl, { method: "PUT", headers: { "x-upsert": "false" }, body: fd });
        if (!up.ok) throw new Error(`${f.name} did not upload.`);
        setD((x) => ({ ...x, files: [...x.files, { path: st.path, name: st.name, size: f.size, type: f.type }] }));
      } catch (e) {
        setErr(e instanceof Error ? e.message : "Upload failed.");
      }
    }
    setBusy("");
  }
  async function save(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    try {
      setBusy("Saving…");
      await post(token, { action: "save", id: q.id, answer: d.answer, pick: d.pick, doneOn: d.doneOn, filedBy: d.filedBy, files: d.files });
      setBusy("");
      await reload();
    } catch (x) {
      setBusy("");
      setErr(x instanceof Error ? x.message : "Could not save.");
    }
  }
  async function remove() {
    if (!sure) return setSure(true);
    try {
      setBusy("Deleting…");
      await post(token, { action: "delete", id: q.id });
      setBusy("");
      setSure(false);
      await reload();
    } catch (x) {
      setBusy("");
      setErr(x instanceof Error ? x.message : "Could not delete.");
    }
  }
  async function openFile(path: string) {
    try {
      const j = await post(token, { action: "open", path });
      window.open(j.url, "_blank", "noopener");
    } catch (x) {
      setErr(x instanceof Error ? x.message : "Could not open the file.");
    }
  }

  return (
    <article className={`cs-box fc-card${a ? " done" : ""}`} id={q.id}>
      <div className="fc-top">
        <span className="fc-tag">{q.client}</span>
        {q.company && <span className="fc-tag co">{q.company}</span>}
        <span className="fc-area">{q.num ? `${q.num}. ` : ""}{q.area}</span>
        {a ? <span className="fc-tag ok">Answered</span> : q.info ? <span className="fc-tag co">For information</span> : null}
        <span className="fc-right">
          {q.due && <span className="cs-note">Due {q.due}</span>}
          {q.slug && <Link href={`/cosec/${q.slug}`} target="_blank" className="fc-link">Open dashboard ↗</Link>}
        </span>
      </div>
      <div className="fc-lbl">What we found</div>
      <p className="fc-found">{q.found}</p>
      <div className="fc-lbl">Question</div>
      <p className="fc-ask">{q.ask}</p>
      <div className="fc-lbl">Related documents</div>
      <div className="fc-docs">
        {q.docs.map((doc) => {
          const href = fcDocHref(q.slug, doc);
          return href ? (
            <Link key={doc} href={href} target="_blank" className="fc-doc">
              <Icon name="file" size={14} /> {doc} ↗
            </Link>
          ) : (
            <span key={doc} className="fc-doc off"><Icon name="file" size={14} /> {doc}</span>
          );
        })}
        {q.slug && (
          <Link href={`/cosec/${q.slug}/documents`} target="_blank" className="fc-doc">
            <Icon name="folder" size={14} /> All documents ↗
          </Link>
        )}
      </div>

      {a && !editing ? (
        <div className="fc-ans">
          {a.pick && (
            <p>
              <span className="fc-tag ok">{a.pick}</span>
              {a.doneOn && <span className="cs-note"> on {dateOf(a.doneOn)}</span>}
              {a.filedBy && <span className="cs-note"> · filed by {a.filedBy}</span>}
            </p>
          )}
          {a.answer && <p className="fc-text">{a.answer}</p>}
          {a.files.length > 0 && (
            <div className="fc-files">
              {a.files.map((f) => (
                <button key={f.path} type="button" className="fc-file" onClick={() => void openFile(f.path)}>
                  <Icon name="file" size={14} /> {f.name} <small>{size(f.size)}</small>
                </button>
              ))}
            </div>
          )}
          <div className="fc-acts">
            <button type="button" className="cs-btn" onClick={() => setEditing(true)}><Icon name="edit" size={14} /> Edit</button>
            <button type="button" className="cs-btn" onClick={() => void remove()} disabled={!!busy}>{busy || (sure ? "Delete for sure?" : "Delete")}</button>
            <span className="cs-note">{a.answeredBy ? `${a.answeredBy} · ` : ""}{when(a.updatedAt)}</span>
          </div>
          {err && <p className="fc-err">{err}</p>}
        </div>
      ) : (
        <form className="fc-ans" onSubmit={(e) => void save(e)}>
          {q.kind === "f" && (
            <>
              <div className="fc-lbl">Answer</div>
              <div className="fc-row">
                {FC_PICKS.map((p) => (
                  <button key={p} type="button" className={`fc-pick${d.pick === p ? " on" : ""}`} aria-pressed={d.pick === p} onClick={() => setD((x) => ({ ...x, pick: x.pick === p ? null : p }))}>
                    {p}
                  </button>
                ))}
              </div>
              <div className="fc-two">
                <label>
                  <span className="fc-lbl">Date done</span>
                  <input className="cs-input" type="date" value={d.doneOn} onChange={(e) => setD((x) => ({ ...x, doneOn: e.target.value }))} />
                </label>
                <label>
                  <span className="fc-lbl">Filed by</span>
                  <input className="cs-input" value={d.filedBy} maxLength={300} placeholder="e.g. the secretary provider" onChange={(e) => setD((x) => ({ ...x, filedBy: e.target.value }))} />
                </label>
              </div>
            </>
          )}
          <label>
            <span className="fc-lbl">{q.kind === "f" ? "Anything else" : "Your answer"}</span>
            <textarea className="cs-input fc-area-in" value={d.answer} placeholder="Type your answer" onChange={(e) => setD((x) => ({ ...x, answer: e.target.value }))} />
          </label>
          <div
            className={`fc-drop${over ? " over" : ""}`}
            onDragOver={(e) => {
              e.preventDefault();
              setOver(true);
            }}
            onDragLeave={() => setOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setOver(false);
              void addFiles(Array.from(e.dataTransfer.files));
            }}
          >
            <Icon name="plus" size={16} />
            <span>Add documents or pictures:</span>
            <button type="button" className="fc-link" onClick={() => input.current?.click()}>Choose files</button>
            <span>or drop them here</span>
            <input ref={input} type="file" multiple hidden onChange={(e) => (void addFiles(Array.from(e.target.files ?? [])), (e.target.value = ""))} />
          </div>
          {d.files.length > 0 && (
            <div className="fc-files">
              {d.files.map((f, i) => (
                <span key={f.path} className="fc-file">
                  <Icon name="file" size={14} /> {f.name} <small>{size(f.size)}</small>
                  <button type="button" aria-label={`Remove ${f.name}`} onClick={() => setD((x) => ({ ...x, files: x.files.filter((_, k) => k !== i) }))}>×</button>
                </span>
              ))}
            </div>
          )}
          <div className="fc-acts">
            <button type="submit" className="cs-btn gold" disabled={!!busy}>{busy || "Submit"}</button>
            {!isNew && <button type="button" className="cs-btn" onClick={() => (setEditing(false), setD(blank(a)), setErr(""))}>Cancel</button>}
          </div>
          {err && <p className="fc-err">{err}</p>}
        </form>
      )}
    </article>
  );
}
