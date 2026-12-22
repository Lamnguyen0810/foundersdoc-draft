"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { Values } from "@/lib/cosec/generate";
import type { PrecedentDef } from "@/lib/cosec/precedents";
import { PageHead } from "../../ui/Shell";
import Icon from "../../ui/Icon";
import { useFile } from "../../ui/kit";

/**
 * A precedent (0426): the Word file is filled in on the server (the template never leaves it), shown here as
 * it is, and downloaded unchanged. The preview is the file itself, drawn in the browser, so what the team
 * sees is what they download.
 */

export default function PrecedentDoc({ def, onBack }: { def: PrecedentDef; onBack: () => void }) {
  const { company: c, today } = useFile();
  const [values, setValues] = useState<Values>(() => def.defaults(c, today));
  const [file, setFile] = useState<{ blob: Blob; name: string } | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [err, setErr] = useState("");
  const box = useRef<HTMLDivElement>(null);
  const checks = useMemo(() => (def.checks ? def.checks(c, values) : []), [def, c, values]);
  const inputs = def.inputs(c);

  /* fill the precedent a moment after the last keystroke, then draw the file */
  useEffect(() => {
    let live = true;
    const t = setTimeout(async () => {
      setState("loading");
      try {
        const r = await fetch("/api/cosec/generate", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ slug: c.slug, id: def.id, values }) });
        if (!r.ok) throw new Error(((await r.json().catch(() => ({}))) as { error?: string }).error || "The document could not be made.");
        const blob = await r.blob();
        const name = decodeURIComponent(r.headers.get("x-file-name") || `${def.id}.docx`);
        if (!live) return;
        setFile({ blob, name });
        if (box.current) {
          const { renderAsync } = await import("docx-preview");
          box.current.innerHTML = "";
          await renderAsync(blob, box.current, undefined, { inWrapper: true, breakPages: true, renderHeaders: true, renderFooters: true, ignoreLastRenderedPageBreak: false, experimental: true });
        }
        if (live) {
          setErr("");
          setState("ready");
        }
      } catch (e) {
        if (!live) return;
        setErr(e instanceof Error ? e.message : "The document could not be made.");
        setState("error");
      }
    }, 450);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [c.slug, def.id, values]);

  function download() {
    if (!file) return;
    const url = URL.createObjectURL(file.blob);
    Object.assign(document.createElement("a"), { href: url, download: file.name }).click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return (
    <>
      <PageHead title={def.title} desc={def.about}>
        <button type="button" className="cs-btn" onClick={onBack}>
          <Icon name="back" /> All documents
        </button>
        <button type="button" className="cs-btn gold" onClick={download} disabled={state !== "ready"}>
          <Icon name="download" /> {state === "loading" ? "Preparing…" : "Download Word"}
        </button>
      </PageHead>

      <div className="g-split">
        <div className="g-side">
          <section className="cs-box">
            <h3 className="g-sub">
              <Icon name="check" size={15} /> Precedent format
            </h3>
            <p className="cs-note">
              Laid out exactly as the {def.source}. Only the wording for this client changes. The preview is the Word file itself, and the download is that same file.
            </p>
            <dl className="g-from">
              <dt>Company</dt>
              <dd>{c.name}</dd>
              <dt>UEN</dt>
              <dd>{c.uen || <i>Not on file</i>}</dd>
              <dt>Signs</dt>
              <dd>{def.signs}</dd>
            </dl>
          </section>

          <section className="cs-box">
            <h3 className="g-sub">Fill in</h3>
            <div className="cs-form g-form">
              {inputs.map((x) => (
                <label key={x.key} className={x.full ? "full" : undefined}>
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
                  ) : (
                    <input type={x.kind === "date" ? "date" : "text"} value={values[x.key] ?? ""} maxLength={300} onChange={(e) => setValues({ ...values, [x.key]: e.target.value })} />
                  )}
                  {x.hint && <small>{x.hint}</small>}
                </label>
              ))}
            </div>
            <p className="cs-note g-blank">The company, directors and shareholders come from People and shares. Anything left empty prints as a line to fill in by hand.</p>
          </section>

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
          </section>
        </div>

        <div className="g-paper g-docx" aria-label="Preview of the Word file" aria-busy={state === "loading"}>
          {state === "loading" && <p className="g-wait">Preparing the Word file…</p>}
          <div ref={box} />
          <p className="cs-note g-note">This is the Word file itself. In Word the pages break where the precedent&apos;s do; the browser may break them in other places.</p>
        </div>
      </div>
    </>
  );
}
