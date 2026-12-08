"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import BoxEditor from "../../admin/sign/BoxEditor";
import { openPdf, readPdf, type PdfInfo } from "../../sign/PdfPages";
import { boxId, colour, type Box, type BoxKind } from "@/lib/sign/boxes";
import { formSpots } from "@/lib/sign/forms";
import {
  CLIENT,
  FD,
  okSlug,
  slugFrom,
  type Fill,
  type LinkField,
} from "@/lib/sign/links";
import { Ic } from "../ui";

/**
 * 0348: make or change an FD Sign link (our own PowerForm): the document, the details, the boxes
 * for the person signing (and Founders Doc's signature, signed once), then the link to share.
 */
const STEPS = ["Document", "Details", "Fields", "Create"];
const MAX = 10 * 1024 * 1024;

type Tool = {
  kind: BoxKind;
  fill?: Fill;
  label: string;
  icon: string;
  hint?: string;
};
const CLIENT_TOOLS: Tool[] = [
  { kind: "signature", label: "Signature", icon: "pen" },
  { kind: "date", label: "Date signed", icon: "cal", hint: "fills itself" },
  {
    kind: "text",
    fill: "name",
    label: "Their name",
    icon: "user",
    hint: "from the form",
  },
  {
    kind: "text",
    fill: "company",
    label: "Their company",
    icon: "users",
    hint: "from the form",
  },
  {
    kind: "text",
    fill: "email",
    label: "Their email",
    icon: "mail",
    hint: "from the form",
  },
  { kind: "text", label: "Text box", icon: "textbox", hint: "they type it" },
  { kind: "checkbox", label: "Checkbox", icon: "box", hint: "they tick it" },
  { kind: "initials", label: "Initials", icon: "type" },
];
const FILL_LABEL: Record<Fill, string> = {
  name: "Name",
  company: "Company",
  email: "Email",
};

type FBox = Box & { fill?: Fill | null };

export default function LinkWizard({
  slug: editSlug,
}: {
  slug: string | null;
}) {
  const [step, setStep] = useState(1);
  const [file, setFile] = useState<Blob | null>(null);
  const [newFile, setNewFile] = useState<File | null>(null);
  const [fileName, setFileName] = useState("");
  const [info, setInfo] = useState<PdfInfo | null>(null);
  const [fileErr, setFileErr] = useState("");
  const [title, setTitle] = useState("");
  const [slug, setSlug] = useState("");
  const [slugTouched, setSlugTouched] = useState(false);
  const [heading, setHeading] = useState("");
  const [intro, setIntro] = useState("");
  const [role, setRole] = useState("Client");
  const [askCompany, setAskCompany] = useState(true);
  const [fdOn, setFdOn] = useState(true);
  const [fdName, setFdName] = useState("");
  const [fdTitle, setFdTitle] = useState("");
  const [cc, setCc] = useState("administrator@foundersdoc.com");
  const [slack, setSlack] = useState("");
  const [boxes, setBoxes] = useState<FBox[]>([]);
  const [active, setActive] = useState(CLIENT);
  const [armed, setArmed] = useState<Tool | null>(null);
  const [askLabel, setAskLabel] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [done, setDone] = useState<{ url: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const [loading, setLoading] = useState(!!editSlug);
  const input = useRef<HTMLInputElement>(null);

  /* changing a link: its settings, boxes and document */
  useEffect(() => {
    if (!editSlug) return;
    let gone = false;
    void (async () => {
      try {
        const r = await fetch(
          `/api/fd-sign/links/${encodeURIComponent(editSlug)}`,
          { cache: "no-store" },
        );
        const j = await r.json();
        if (!r.ok) throw new Error(j.error || "Could not load the link.");
        const l = j.link as {
          slug: string;
          title: string;
          heading: string;
          intro: string | null;
          role: string;
          askCompany: boolean;
          fields: LinkField[];
          fd: { name: string; title: string | null } | null;
          cc: string[];
          slackChannel: string | null;
          fileName: string;
        };
        const f = await fetch(
          `/api/fd-sign/links/${encodeURIComponent(editSlug)}/file`,
          { cache: "no-store" },
        );
        if (!f.ok) throw new Error("Could not load the document.");
        const blob = await f.blob();
        const doc = await openPdf(blob);
        const i = await readPdf(doc);
        void doc.destroy();
        if (gone) return;
        setFile(blob);
        setInfo(i);
        setFileName(l.fileName);
        setTitle(l.title);
        setSlug(l.slug);
        setSlugTouched(true);
        setHeading(l.heading === l.title ? "" : l.heading);
        setIntro(l.intro ?? "");
        setRole(l.role);
        setAskCompany(l.askCompany);
        setFdOn(!!l.fd);
        setFdName(l.fd?.name ?? "");
        setFdTitle(l.fd?.title ?? "");
        setCc(l.cc.join(", "));
        setSlack(l.slackChannel ?? "");
        setBoxes(
          l.fields.map((x) => ({
            id: boxId(),
            position: x.position,
            kind: x.kind,
            page: x.page,
            x: x.x,
            y: x.y,
            w: x.w,
            h: x.h,
            label: x.label ?? undefined,
            required: x.required,
            fill: x.fill ?? null,
          })),
        );
      } catch (e) {
        if (!gone)
          setErr(e instanceof Error ? e.message : "Could not load the link.");
      } finally {
        if (!gone) setLoading(false);
      }
    })();
    return () => {
      gone = true;
    };
  }, [editSlug]);

  async function fromWord(f: File): Promise<File | null> {
    const body = new FormData();
    body.set("file", f);
    const r = await fetch("/api/fd-sign/convert", { method: "POST", body });
    if (!r.ok) {
      const j = await r.json().catch(() => ({}));
      setFileErr(
        j.error ||
          "This Word file could not be turned into a PDF. In Word choose File → Save as → PDF, then upload that.",
      );
      return null;
    }
    return new File([await r.blob()], f.name.replace(/\.docx$/i, ".pdf"), {
      type: "application/pdf",
    });
  }

  async function pick(f: File | undefined | null) {
    setFileErr("");
    if (!f) return;
    if (f.size > MAX)
      return setFileErr(
        "This file is over 10 MB. Please make it smaller and try again.",
      );
    if (/\.docx$/i.test(f.name)) {
      const pdf = await fromWord(f);
      if (!pdf) return;
      f = pdf;
    }
    const head = new Uint8Array(await f.slice(0, 5).arrayBuffer());
    if (String.fromCharCode(...head) !== "%PDF-")
      return setFileErr(
        "Please upload a PDF (best: in Word choose File → Save as → PDF).",
      );
    try {
      const doc = await openPdf(f);
      const i = await readPdf(doc);
      void doc.destroy();
      setInfo(i);
    } catch {
      return setFileErr(
        "This PDF could not be opened. If it has a password, remove it and try again.",
      );
    }
    setFile(f);
    setNewFile(f);
    setFileName(f.name);
    setBoxes([]);
    if (!title) {
      const t = f.name
        .replace(/\.(pdf|docx)$/i, "")
        .replace(/[_]+/g, " ")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, 200);
      setTitle(t);
      if (!slugTouched) setSlug(slugFrom(t));
    }
  }

  /* boxes from the document's own labels (Date:, For and on behalf of, Name:, Email:), as on the Letter of Engagement */
  const found = useMemo(() => (info ? formSpots(info.texts) : null), [info]);
  function autoPlace() {
    if (!found) return;
    const b = (
      o: Partial<FBox> & Pick<FBox, "kind" | "page" | "x" | "y" | "w" | "h">,
      position = CLIENT,
    ): FBox => ({ id: boxId(), position, ...o });
    setBoxes([
      b({ kind: "signature", ...found.signature }),
      ...(found.date ? [b({ kind: "date", ...found.date })] : []),
      b({
        kind: "text",
        ...found.company,
        label: "Company",
        required: true,
        fill: askCompany ? "company" : null,
      }),
      b({
        kind: "text",
        ...found.name,
        label: "Name",
        required: true,
        fill: "name",
      }),
      b({
        kind: "text",
        ...found.email,
        label: "Email",
        required: true,
        fill: "email",
      }),
      ...(fdOn && found.fd ? [b({ kind: "signature", ...found.fd }, FD)] : []),
    ]);
  }

  const names = [
    "Person signing",
    fdOn ? `Founders Doc${fdName ? ` (${fdName})` : ""}` : "—",
  ];
  const has = (pos: number, kind?: BoxKind) =>
    boxes.some((b) => b.position === pos && (!kind || b.kind === kind));
  const problems: Record<number, string> = {
    1: file ? "" : "Upload the document first.",
    2:
      title.trim().length < 2
        ? "Give the link a name."
        : !okSlug(slug)
          ? "The web address needs 3 to 60 letters, numbers or dashes."
          : fdOn && !fdName.trim()
            ? "Who signs for Founders Doc?"
            : "",
    3: !has(CLIENT, "signature")
      ? "Add a signature box for the person signing."
      : fdOn && !has(FD)
        ? "Place Founders Doc's signature."
        : "",
  };
  const go = (n: number) => {
    setErr("");
    for (let k = 1; k < n; k++)
      if (problems[k]) return (setStep(k), setErr(problems[k]));
    setStep(n);
  };

  async function create() {
    setBusy(true);
    setErr("");
    const fields = boxes
      .filter((b) => fdOn || b.position === CLIENT)
      .map((b) => ({
        position: b.position,
        kind: b.kind,
        page: b.page,
        x: b.x,
        y: b.y,
        w: b.w,
        h: b.h,
        label: b.label,
        required: b.required,
        fill: b.fill ?? null,
      }));
    const meta = {
      title: title.trim(),
      slug,
      heading: heading.trim() || title.trim(),
      intro: intro.trim(),
      role: role.trim() || "Client",
      askCompany,
      fd: fdOn ? { name: fdName.trim(), title: fdTitle.trim() } : null,
      cc,
      slackChannel: slack.trim(),
      fields,
      ...(editSlug ? { editing: editSlug } : {}),
    };
    const body = new FormData();
    body.set("meta", JSON.stringify(meta));
    if (newFile) body.set("file", newFile, newFile.name);
    const r = await fetch("/api/fd-sign/links", { method: "POST", body });
    const j = await r.json().catch(() => ({}));
    setBusy(false);
    if (!r.ok) return setErr(j.error || "Could not save the link.");
    setDone({ url: j.url ?? `${location.origin}/sign/form/${j.slug}` });
  }

  async function copy(url: string) {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      window.prompt("Copy this link:", url);
    }
  }

  const clientBoxes = boxes.filter(
    (b) =>
      b.position === CLIENT && (b.kind === "text" || b.kind === "checkbox"),
  );
  const origin =
    typeof window === "undefined"
      ? "https://foundersdoc.com"
      : window.location.origin;

  if (done)
    return (
      <div className="fds wiz">
        <div className="fds-wtop">
          <div className="l">
            <Link
              className="x"
              href="/fd-sign/links"
              aria-label="Back to signing links"
            >
              <Ic n="x" s={16} />
            </Link>
            Signing link
          </div>
          <span />
          <span />
        </div>
        <div className="fds-links">
          <div className="fds-lk done">
            <div className="lk-t">
              <b>{editSlug ? "Link updated" : "Your link is ready"}</b>
              <span className="fds-pill on">Live</span>
            </div>
            <p className="lk-m">
              Share it with anyone who needs to sign {title}. Each person signs
              their own copy, and every signed copy shows in FD Sign.
            </p>
            <div className="lk-u big">
              <code>{done.url}</code>
              <button
                className="fds-btn gold"
                onClick={() => void copy(done.url)}
              >
                <Ic n="copy" s={15} />
                {copied ? "Copied" : "Copy link"}
              </button>
              <a
                className="fds-btn"
                href={done.url}
                target="_blank"
                rel="noopener"
              >
                <Ic n="eye" s={15} />
                Open
              </a>
            </div>
            <p className="lk-m">
              Test it once with TEST in the names before sending it to anyone.
            </p>
            <div className="lk-a">
              <Link className="fds-btn" href="/fd-sign/links">
                Back to signing links
              </Link>
            </div>
          </div>
        </div>
      </div>
    );

  return (
    <div className="fds wiz">
      <div className="fds-wtop">
        <div className="l">
          <Link className="x" href="/fd-sign/links" aria-label="Close">
            <Ic n="x" s={16} />
          </Link>
          {editSlug ? "Edit signing link" : "New signing link"}
        </div>
        <nav className="fds-steps" aria-label="Steps">
          {STEPS.map((t, i) => {
            const n = i + 1;
            return (
              <span key={t} style={{ display: "contents" }}>
                <button
                  type="button"
                  className={`fds-stp ${n === step ? "on" : n < step ? "ok" : ""}`}
                  onClick={() => n !== step && go(n)}
                  aria-current={n === step ? "step" : undefined}
                >
                  <i>{n < step ? "✓" : n}</i>
                  <span className="full">{t}</span>
                  <span className="short">{t}</span>
                </button>
                {i < STEPS.length - 1 && (
                  <span className={`fds-sl ${n < step ? "ok" : ""}`} />
                )}
              </span>
            );
          })}
        </nav>
        <span />
      </div>

      {loading && (
        <div className="fds-wbody">
          <p className="fds-muted">Loading the link…</p>
        </div>
      )}

      {!loading && step === 1 && (
        <div className="fds-wbody">
          <div>
            <div className="fds-wh">
              <h2>Which document?</h2>
              <p>
                Upload the final version. Everyone who uses the link signs their
                own copy of exactly this document.
              </p>
            </div>
            <label
              className="fds-drop"
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => (
                e.preventDefault(),
                void pick(e.dataTransfer.files[0])
              )}
            >
              <input
                ref={input}
                type="file"
                accept="application/pdf,.pdf,.docx"
                hidden
                onChange={(e) => void pick(e.target.files?.[0])}
              />
              <div className="ic">
                <Ic n="up" s={26} w={1.8} />
              </div>
              <b>
                {file
                  ? `${fileName || "Document"} · ${info?.pages.length ?? "?"} pages`
                  : "Drop your document here"}
              </b>
              <p>
                {file
                  ? "Drop a different file to replace it"
                  : "PDF (best) or Word (.docx) · up to 10 MB"}
              </p>
              <span className="fds-btn ink">
                {file ? "Choose another file" : "Choose a file"}
              </span>
            </label>
            {fileErr && <div className="fds-err">{fileErr}</div>}
            {editSlug && newFile && (
              <p className="fds-hint">
                A new version: the link stays the same; place the boxes again on
                the next steps.
              </p>
            )}
          </div>
        </div>
      )}

      {!loading && step === 2 && (
        <div className="fds-wbody">
          <div>
            <div className="fds-wh">
              <h2>About the link</h2>
              <p>What people see when they open it.</p>
            </div>
            <div className="fds-fld">
              <label htmlFor="lk-title">Link name (people see this)</label>
              <input
                id="lk-title"
                className="fds-inp"
                value={title}
                maxLength={200}
                placeholder="e.g. Letter of Engagement with Founders Doc"
                onChange={(e) => {
                  setTitle(e.target.value);
                  if (!slugTouched && !editSlug)
                    setSlug(slugFrom(e.target.value));
                }}
              />
            </div>
            <div className="fds-fld">
              <label htmlFor="lk-slug">Web address</label>
              <div className="fds-slug">
                <span>{origin.replace(/^https?:\/\//, "")}/sign/form/</span>
                <input
                  id="lk-slug"
                  className="fds-inp"
                  value={slug}
                  maxLength={60}
                  disabled={!!editSlug}
                  onChange={(e) => {
                    setSlugTouched(true);
                    setSlug(
                      e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "-"),
                    );
                  }}
                />
              </div>
              {editSlug && (
                <small className="fds-hint">
                  The address stays the same, so links already sent keep
                  working.
                </small>
              )}
            </div>
            <div className="fds-fld">
              <label htmlFor="lk-head">Page heading (optional)</label>
              <input
                id="lk-head"
                className="fds-inp"
                value={heading}
                maxLength={120}
                placeholder={title || "e.g. Letter of Engagement"}
                onChange={(e) => setHeading(e.target.value)}
              />
            </div>
            <div className="fds-fld">
              <label htmlFor="lk-intro">A short message (optional)</label>
              <textarea
                id="lk-intro"
                className="fds-inp"
                rows={2}
                value={intro}
                maxLength={600}
                placeholder="e.g. Before we start working together, please read and sign our Letter of Engagement. It takes about 2 minutes."
                onChange={(e) => setIntro(e.target.value)}
              />
            </div>
            <div className="fds-fld">
              <label htmlFor="lk-role">
                Their role (shown on the audit trail)
              </label>
              <input
                id="lk-role"
                className="fds-inp"
                value={role}
                maxLength={80}
                onChange={(e) => setRole(e.target.value)}
              />
            </div>
            <label className="fds-chk">
              <input
                type="checkbox"
                checked={askCompany}
                onChange={(e) => setAskCompany(e.target.checked)}
              />{" "}
              Ask for their company name (signing for a company)
            </label>

            <div className="fds-fdbox">
              <label className="fds-chk">
                <input
                  type="checkbox"
                  checked={fdOn}
                  onChange={(e) => setFdOn(e.target.checked)}
                />{" "}
                <b>Founders Doc signs once now</b> &mdash; nobody at Founders
                Doc signs each copy
              </label>
              {fdOn && (
                <div className="fds-two">
                  <input
                    className="fds-inp"
                    value={fdName}
                    maxLength={120}
                    placeholder="Name, e.g. Rachel Wong"
                    aria-label="Who signs for Founders Doc"
                    onChange={(e) => setFdName(e.target.value)}
                  />
                  <input
                    className="fds-inp"
                    value={fdTitle}
                    maxLength={80}
                    placeholder="Title, e.g. Director"
                    aria-label="Their title"
                    onChange={(e) => setFdTitle(e.target.value)}
                  />
                </div>
              )}
              {fdOn && (
                <small className="fds-hint">
                  Their typed signature is put on the document once; the audit
                  trail of each copy says so.
                </small>
              )}
            </div>

            <div className="fds-fld" style={{ marginTop: 16 }}>
              <label htmlFor="lk-cc">Send each signed copy to</label>
              <input
                id="lk-cc"
                className="fds-inp"
                value={cc}
                onChange={(e) => setCc(e.target.value)}
                placeholder="administrator@foundersdoc.com"
              />
            </div>
            <div className="fds-fld">
              <label htmlFor="lk-slack">
                Slack updates to a channel (optional)
              </label>
              <input
                id="lk-slack"
                className="fds-inp"
                value={slack}
                onChange={(e) => setSlack(e.target.value)}
                placeholder="Channel ID, e.g. C0123ABCD45"
              />
            </div>
          </div>
        </div>
      )}

      {!loading && step === 3 && file && (
        <div className="fds-fwrap">
          <div className="fds-pal">
            <h4>Fields for</h4>
            {[CLIENT, ...(fdOn ? [FD] : [])].map((p) => (
              <button
                key={p}
                className={`fds-who ${active === p ? "on" : ""}`}
                style={{ ["--c" as string]: colour(p) }}
                onClick={() => (setActive(p), setArmed(null))}
              >
                <span className="fds-dot" style={{ background: colour(p) }} />
                {names[p - 1]}
                {p === CLIENT ? (
                  has(CLIENT, "signature") ? (
                    <small>
                      {boxes.filter((b) => b.position === p).length} fields
                    </small>
                  ) : (
                    <small className="miss">needs signature</small>
                  )
                ) : has(FD) ? (
                  <small>signed once</small>
                ) : (
                  <small className="miss">place the signature</small>
                )}
              </button>
            ))}
            {found && (
              <>
                <button
                  className="fds-btn"
                  style={{
                    width: "100%",
                    margin: "12px 0 6px",
                    background: "var(--fds-gold-tint)",
                    borderColor: "#ecd9a3",
                    color: "var(--fds-gold-tx)",
                  }}
                  onClick={autoPlace}
                >
                  <Ic n="spark" s={16} />
                  Place from the labels
                </button>
                <p
                  className="fds-muted"
                  style={{
                    fontSize: 11.5,
                    lineHeight: 1.45,
                    margin: "0 0 16px",
                  }}
                >
                  This document has &ldquo;Date:&rdquo;, &ldquo;Name:&rdquo; and
                  &ldquo;Email:&rdquo; lines: one click puts every box on its
                  line. Drag to move, drag the corner to resize.
                </p>
              </>
            )}
            <h4>Add to the page</h4>
            {(active === CLIENT ? CLIENT_TOOLS : CLIENT_TOOLS.slice(0, 1)).map(
              (t) => (
                <button
                  key={`${t.kind}-${t.fill ?? ""}`}
                  className={`fds-fb ${armed === t ? "on" : ""}`}
                  disabled={t.fill === "company" && !askCompany}
                  onClick={() => {
                    setArmed(armed === t ? null : t);
                    setAskLabel("");
                  }}
                >
                  <span className="ci">
                    <Ic n={t.icon} s={16} />
                  </span>
                  {active === FD
                    ? `${fdName || "Founders Doc"}'s signature`
                    : t.label}
                  {t.hint && active === CLIENT && (
                    <small
                      className="fds-muted"
                      style={{ marginLeft: "auto", fontSize: 11 }}
                    >
                      {t.hint}
                    </small>
                  )}
                </button>
              ),
            )}
            {armed &&
              !armed.fill &&
              (armed.kind === "text" || armed.kind === "checkbox") && (
                <div className="fds-ask">
                  <label htmlFor="lk-ask">
                    {armed.kind === "text"
                      ? "What should they type?"
                      : "What are they ticking?"}
                  </label>
                  <input
                    id="lk-ask"
                    className="fds-inp"
                    maxLength={60}
                    value={askLabel}
                    onChange={(e) => setAskLabel(e.target.value)}
                    placeholder={
                      armed.kind === "text"
                        ? "e.g. Phone number"
                        : "e.g. I have read clause 5"
                    }
                  />
                </div>
              )}
            {active === CLIENT && clientBoxes.length > 0 && (
              <>
                <h4 style={{ marginTop: 16 }}>Questions for them</h4>
                {clientBoxes.map((b) => (
                  <div className="fds-q" key={b.id}>
                    <Ic n={b.kind === "checkbox" ? "box" : "textbox"} s={14} />
                    {b.fill ? (
                      <span className="fds-fillnote">
                        {FILL_LABEL[b.fill]} · filled from the form
                      </span>
                    ) : (
                      <input
                        aria-label="Question"
                        maxLength={60}
                        value={b.label ?? ""}
                        onChange={(e) =>
                          setBoxes((l) =>
                            l.map((x) =>
                              x.id === b.id
                                ? { ...x, label: e.target.value }
                                : x,
                            ),
                          )
                        }
                      />
                    )}
                    <button
                      className={`fds-req ${b.required ? "on" : ""}`}
                      onClick={() =>
                        setBoxes((l) =>
                          l.map((x) =>
                            x.id === b.id ? { ...x, required: !x.required } : x,
                          ),
                        )
                      }
                    >
                      {b.required ? "Required" : "Optional"}
                    </button>
                  </div>
                ))}
              </>
            )}
          </div>
          <div className="fds-canvas">
            {armed && (
              <div className="fds-armed">
                Click on the page where{" "}
                {active === FD
                  ? "Founders Doc's signature goes"
                  : `the ${armed.label.toLowerCase()} goes`}
                .
              </div>
            )}
            <BoxEditor
              file={file}
              boxes={boxes}
              onChange={(next) => {
                /* a box just dropped gets what the chosen tool is: its question, or what fills it from the form */
                const old = new Map(boxes.map((b) => [b.id, b]));
                const meta: Partial<FBox> = !armed
                  ? {}
                  : armed.fill
                    ? {
                        label: FILL_LABEL[armed.fill],
                        required: true,
                        fill: armed.fill,
                      }
                    : armed.kind === "text" || armed.kind === "checkbox"
                      ? {
                          label:
                            askLabel.trim() ||
                            (armed.kind === "text" ? "Text" : "I agree"),
                          required: armed.kind === "text",
                        }
                      : {};
                setBoxes(
                  next.map((b) =>
                    old.has(b.id)
                      ? { ...old.get(b.id)!, ...b }
                      : { ...b, ...meta },
                  ),
                );
              }}
              names={names}
              active={active}
              armed={armed?.kind ?? null}
              onPlaced={() => setArmed(null)}
              onInfo={(i) => setInfo((x) => x ?? i)}
            />
          </div>
        </div>
      )}

      {!loading && step === 4 && (
        <div className="fds-wbody">
          <div>
            <div className="fds-wh">
              <h2>{editSlug ? "Save the changes" : "Create the link"}</h2>
              <p>
                Check it, then {editSlug ? "save" : "create"}. You can change it
                or pause it any time from Signing links.
              </p>
            </div>
            <div className="fds-sum">
              <div>
                <span>Link</span>
                <b>
                  {origin.replace(/^https?:\/\//, "")}/sign/form/{slug}
                </b>
              </div>
              <div>
                <span>Document</span>
                <b>
                  {title} · {info?.pages.length ?? "?"} pages
                </b>
              </div>
              <div>
                <span>They fill in</span>
                <b>
                  {[askCompany && "company", "name", "email"]
                    .filter(Boolean)
                    .join(", ")}
                  , then confirm their email with a code and sign
                </b>
              </div>
              <div>
                <span>Founders Doc</span>
                <b>
                  {fdOn
                    ? `Signed once by ${fdName}${fdTitle ? `, ${fdTitle}` : ""}`
                    : "Does not sign"}
                </b>
              </div>
              <div>
                <span>Boxes</span>
                <b>
                  {boxes.filter((b) => b.position === CLIENT).length} for them
                  {fdOn
                    ? ` · ${boxes.filter((b) => b.position === FD).length} for Founders Doc`
                    : ""}
                </b>
              </div>
              <div>
                <span>Signed copies to</span>
                <b>{cc.trim() || "administrator@foundersdoc.com"}</b>
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="fds-wfoot">
        {step > 1 && (
          <button className="fds-btn" onClick={() => go(step - 1)}>
            <Ic n="back" s={16} />
            Back
          </button>
        )}
        <span className="hint">
          {err ? (
            <span style={{ color: "var(--fds-red-tx)", fontWeight: 600 }}>
              {err}
            </span>
          ) : problems[step] ? (
            <span className="fds-muted">{problems[step]}</span>
          ) : step === 4 ? (
            "Anyone with the link can sign their own copy."
          ) : (
            ""
          )}
        </span>
        <span className="fds-sp" />
        {step < 4 ? (
          <button
            className="fds-btn gold lg"
            onClick={() => go(step + 1)}
            disabled={!!problems[step] || loading}
          >
            Continue
            <Ic n="chev" s={16} w={2} />
          </button>
        ) : (
          <button
            className="fds-btn gold lg"
            onClick={() => void create()}
            disabled={busy}
          >
            {busy ? "Saving…" : editSlug ? "Save changes" : "Create link"}
          </button>
        )}
      </div>
    </div>
  );
}
