"use client";

import { Fragment, useMemo, useState } from "react";
import { DOCS, GOES_WITH, GROUPS, docById, type Block, type DocDef, type GenDoc, type GroupKey, type Values } from "@/lib/cosec/generate";
import { PageHead } from "../../ui/Shell";
import Icon from "../../ui/Icon";
import { useFile } from "../../ui/kit";
import { PRECEDENTS, precedentById } from "@/lib/cosec/precedents";
import PrecedentDoc from "./PrecedentDoc";
import AgmMethod from "./AgmMethod";
import type { CosecDocument } from "@/lib/cosec/types";
import { isFormer } from "@/lib/cosec/checks";
import type { Storage } from "../../ui/upload";

/**
 * Generate document (0424): pick a paper, check what the file fills in, type the rest, look at the
 * preview and download the Word file. Then send it for signing in FD Sign. Nothing typed here is saved,
 * and ID numbers, people's addresses and dates of birth are always left blank.
 */

/** Inputs that take a person or company: they suggest the names on the file. */
const NAME_KEYS = new Set(["person", "allottee", "to", "holder", "reelect"]);
/** A line to fill in by hand: set left, as justifying would stretch the words apart (as in the Word file). */
const FILL = /_{8}/;
const ROMAN = ["i", "ii", "iii", "iv", "v", "vi", "vii", "viii", "ix", "x"];

function Preview({ doc }: { doc: GenDoc }) {
  const b = (x: Block, k: number) => {
    switch (x.t) {
      case "title":
        return <p key={k} className="g-title">{x.text}</p>;
      case "h":
        return <p key={k} className="g-h">{x.text}</p>;
      case "p":
        return <p key={k} className={`${x.center ? "c" : FILL.test(x.text) ? "l" : ""}${x.small ? " s" : ""}${x.bold ? " b" : ""}`}>{x.text}</p>;
      case "res":
        return (
          <div key={k} className={`g-res${x.n ? "" : " flat"}`}>
            {x.title && (
              <p className="g-rt">
                {x.n && <span>{x.n}.</span>}
                {x.title.toUpperCase()}
              </p>
            )}
            {x.text.map((t, i) => (
              <p key={i} className={FILL.test(t) ? "l" : undefined}>
                {t}
              </p>
            ))}
          </div>
        );
      case "items":
        return (
          <ol key={k} className="g-items">
            {x.items.map((t, i) => (
              <li key={i}>
                <span>({ROMAN[i] ?? i + 1})</span>
                {t}
              </li>
            ))}
          </ol>
        );
      case "lines":
        return (
          <dl key={k} className="g-lines">
            {x.rows.map(([a, v], i) => (
              <Fragment key={i}>
                <dt>{a}</dt>
                <dd>: {v}</dd>
              </Fragment>
            ))}
          </dl>
        );
      case "table":
        return (
          <div key={k} className="g-table">
            <table>
              <thead>
                <tr>
                  {x.columns.map((col) => (
                    <th key={col}>{col}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {x.rows.map((r, i) => (
                  <tr key={i}>
                    {r.map((v, j) => (
                      <td key={j}>{v}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );
      case "sign":
        return (
          <div key={k}>
            <div className="g-sign">
              {x.signers.map((s, i) => (
                <div key={i}>
                  <span className="g-line" />
                  <b>{s.name}</b>
                  <small>{s.cap}</small>
                </div>
              ))}
            </div>
            {x.date && <p>Dated: ______________________</p>}
          </div>
        );
    }
  };
  return (
    <div className="g-paper" aria-label="Preview">
      {doc.pages.map((p, i) => (
        <div key={i} className="g-page">
          {p.header !== "none" && (
            <div className="g-head">
              <b>{doc.company.name.toUpperCase()}</b>
              {doc.company.uen && <span>Company Registration No. {doc.company.uen}</span>}
              <span>Incorporated in the Republic of Singapore</span>
              <span>(the &ldquo;Company&rdquo;)</span>
              {(doc.company.extra ?? []).map((x) => (
                <span key={x}>{x}</span>
              ))}
            </div>
          )}
          {p.blocks.map(b)}
        </div>
      ))}
    </div>
  );
}

export default function Generate({ initial, teamDocs = [], storage = null }: { initial?: string; teamDocs?: CosecDocument[]; storage?: Storage }) {
  const { company: c, today } = useFile();
  const [id, setId] = useState<string | null>(initial && docById(initial) ? initial : null);
  /* 0426: a precedent (the secretary provider's own format), filled in on the server */
  const [pid, setPid] = useState<string | null>(initial && precedentById(initial) ? initial : null);
  const def = id ? docById(id) : undefined;
  const [values, setValues] = useState<Values>(() => (def ? def.defaults(c, today) : {}));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const doc = useMemo(() => (def ? def.build(c, values) : null), [def, c, values]);
  const checks = useMemo(() => (def?.checks ? def.checks(c, values) : []), [def, c, values]);
  const names = useMemo(() => Array.from(new Set([...(c.data.people ?? []).filter((p) => !isFormer(p)).map((p) => p.name), ...(c.data.shareholders ?? []).map((h) => h.name)])), [c]);

  function pick(d: DocDef) {
    setId(d.id);
    setValues(d.defaults(c, today));
    setErr("");
    const u = new URL(window.location.href);
    u.searchParams.set("doc", d.id);
    window.history.replaceState(null, "", u.toString());
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
  function pickPrecedent(p: string) {
    setPid(p);
    setId(null);
    const u = new URL(window.location.href);
    u.searchParams.set("doc", p);
    window.history.replaceState(null, "", u.toString());
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
  function back() {
    setId(null);
    setPid(null);
    const u = new URL(window.location.href);
    u.searchParams.delete("doc");
    window.history.replaceState(null, "", u.toString());
  }

  async function download() {
    if (!doc) return;
    setBusy(true);
    setErr("");
    try {
      const { docxBlob } = await import("@/lib/cosec/generate-word");
      const blob = await docxBlob(doc);
      const url = URL.createObjectURL(blob);
      Object.assign(document.createElement("a"), { href: url, download: doc.file }).click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      setErr("The Word file could not be made. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  const precedent = pid ? precedentById(pid) : undefined;
  if (precedent) return <PrecedentDoc key={precedent.id} def={precedent} onBack={back} />;

  if (!def || !doc) {
    return (
      <>
        <PageHead title="Generate document" desc="Company secretarial papers, filled in from this file. Pick one, check it, download the Word file, then send it for signing in FD Sign." />
        <p className="cs-note g-privacy">
          <Icon name="lock" size={14} /> ID numbers, people&apos;s addresses and dates of birth are always left blank to fill in by hand. Nothing you type here is saved.
        </p>
        <AgmMethod teamDocs={teamDocs} storage={storage} />
        <section className="cs-box g-group g-prec">
          <h3>
            <Icon name="check" size={15} /> Secretary provider&apos;s format
          </h3>
          <p className="cs-note">Laid out exactly as the secretary provider&apos;s own papers. Only the wording for this client changes, and the download is exactly the file shown.</p>
          <div className="g-list">
            {PRECEDENTS.map((d) => (
              <button key={d.id} type="button" className="g-card" onClick={() => pickPrecedent(d.id)}>
                <span className="g-n">
                  <Icon name="file" size={15} />
                </span>
                <span className="g-t">
                  <b>{d.title}</b>
                  <small>{d.about}</small>
                </span>
                <Icon name="arrow" size={16} />
              </button>
            ))}
          </div>
        </section>
        <p className="cs-note g-basic">The papers below are in Founders Doc&apos;s basic format until each is matched to its precedent.</p>
        {(Object.keys(GROUPS) as GroupKey[]).map((g) => (
          <section key={g} className="cs-box g-group">
            <h3>
              {g}. {GROUPS[g]}
            </h3>
            <div className="g-list">
              {DOCS.filter((d) => d.group === g).map((d) => (
                <button key={d.id} type="button" className="g-card" onClick={() => pick(d)}>
                  <span className="g-n">{d.n}</span>
                  <span className="g-t">
                    <b>{d.title}</b>
                    <small>{d.about}</small>
                  </span>
                  <Icon name="arrow" size={16} />
                </button>
              ))}
            </div>
          </section>
        ))}
      </>
    );
  }

  const inputs = def.inputs(c);
  const next = (GOES_WITH[def.id] ?? []).map(docById).filter((d): d is DocDef => !!d);

  return (
    <>
      <PageHead title={def.title} desc={def.about}>
        <button type="button" className="cs-btn" onClick={back}>
          <Icon name="back" /> All documents
        </button>
        <button type="button" className="cs-btn gold" onClick={() => void download()} disabled={busy}>
          <Icon name="download" /> {busy ? "Preparing…" : "Download Word"}
        </button>
      </PageHead>

      <div className="g-split">
        <div className="g-side">
          <section className="cs-box">
            <h3 className="g-sub">From this file</h3>
            <dl className="g-from">
              <dt>Company</dt>
              <dd>{c.name}</dd>
              <dt>UEN</dt>
              <dd>{c.uen || <i>Not on file</i>}</dd>
              <dt>Signs</dt>
              <dd>{def.signs}</dd>
            </dl>
            <p className="cs-note">Wrong name or missing person? Fix it on People and shares, and it comes through here.</p>
          </section>

          {inputs.length > 0 && (
            <section className="cs-box">
              <h3 className="g-sub">Fill in</h3>
              <div className="cs-form g-form">
                {inputs.map((x) => (
                  <label key={x.key} className={x.full || x.kind === "textarea" ? "full" : undefined}>
                    <span>{x.label}</span>
                    {x.kind === "select" ? (
                      <select value={values[x.key] ?? ""} onChange={(e) => setValues({ ...values, [x.key]: e.target.value })}>
                        {(x.options ?? []).length === 0 && <option value="">—</option>}
                        {(x.options ?? []).map(([v, l]) => (
                          <option key={v} value={v}>
                            {l}
                          </option>
                        ))}
                      </select>
                    ) : x.kind === "textarea" ? (
                      <textarea rows={3} value={values[x.key] ?? ""} onChange={(e) => setValues({ ...values, [x.key]: e.target.value })} />
                    ) : (
                      <input
                        type={x.kind === "date" ? "date" : "text"}
                        inputMode={x.kind === "number" ? "numeric" : undefined}
                        list={x.kind === "text" && NAME_KEYS.has(x.key) ? "g-names" : undefined}
                        value={values[x.key] ?? ""}
                        maxLength={300}
                        onChange={(e) => setValues({ ...values, [x.key]: e.target.value })}
                      />
                    )}
                    {x.hint && <small>{x.hint}</small>}
                  </label>
                ))}
                <datalist id="g-names">
                  {names.map((n) => (
                    <option key={n} value={n} />
                  ))}
                </datalist>
              </div>
              <p className="cs-note g-blank">Anything left empty prints as a line to fill in by hand.</p>
            </section>
          )}

          {checks.length > 0 && (
            <section className="cs-box g-checks" role="status">
              <h3 className="g-sub">
                <Icon name="alert" size={15} /> Check before sending
              </h3>
              <ul>
                {checks.map((x) => (
                  <li key={x}>{x}</li>
                ))}
              </ul>
            </section>
          )}

          <section className="cs-box">
            <h3 className="g-sub">Next</h3>
            <ol className="g-steps">
              <li>Download the Word file and read it through.</li>
              <li>
                Send it for signing in{" "}
                <a href="/fd-sign/new" target="_blank" rel="noopener">
                  FD Sign
                </a>
                .
              </li>
              <li>Once signed, add it to this client&apos;s Documents.</li>
            </ol>
            {err && (
              <p className="cs-err" role="alert">
                {err}
              </p>
            )}
            {next.length > 0 && (
              <>
                <p className="cs-note">Usually goes with:</p>
                <div className="g-next">
                  {next.map((d) => (
                    <button key={d.id} type="button" className="cs-btn" onClick={() => pick(d)}>
                      {d.n}. {d.title}
                    </button>
                  ))}
                </div>
              </>
            )}
          </section>
        </div>

        <Preview doc={doc} />
      </div>
    </>
  );
}
