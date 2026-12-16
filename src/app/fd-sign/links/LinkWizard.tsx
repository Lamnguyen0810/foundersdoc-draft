"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import BoxEditor from "../../admin/sign/BoxEditor";
import { openPdf, readPdf, type PdfInfo } from "../../sign/PdfPages";
import { boxId, colour, type Box, type BoxKind } from "@/lib/sign/boxes";
import { formSpots } from "@/lib/sign/forms";
import {
  CLIENT,
  SENDER,
  okSlug,
  slugFrom,
  type Fill,
  type FirstMode,
  type LinkField,
} from "@/lib/sign/links";
import {
  hintText,
  signedHints,
  type SignedHint,
} from "@/lib/sign/signed-check";
import { scanMarks } from "./signed-scan";
import { Ic } from "../ui";

/**
 * 0348 · 0349: make or change a signing link (our own PowerForm), for any FD Sign account:
 * the document, the details and how you sign (not at all, already on the document, or once now
 * for every copy: we check whether the document is already signed, and you choose), the boxes,
 * then the link to share.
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

/** a small drawing pad for "sign once now"; gives a PNG */
function Pad({ onDone }: { onDone: (png: Blob | null) => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const last = useRef<[number, number] | null>(null);
  const [ink, setInk] = useState(false);
  const at = (e: React.PointerEvent<HTMLCanvasElement>): [number, number] => {
    const r = e.currentTarget.getBoundingClientRect();
    return [
      ((e.clientX - r.left) / r.width) * e.currentTarget.width,
      ((e.clientY - r.top) / r.height) * e.currentTarget.height,
    ];
  };
  const draw = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!last.current) return;
    const c = e.currentTarget.getContext("2d");
    if (!c) return;
    const p = at(e);
    c.strokeStyle = "#0d1a59";
    c.lineWidth = 3;
    c.lineCap = "round";
    c.beginPath();
    c.moveTo(...last.current);
    c.lineTo(...p);
    c.stroke();
    last.current = p;
    setInk(true);
  };
  const end = () => {
    if (!last.current) return;
    last.current = null;
    /* only the ink: the empty space around it trimmed, so it fills the box on the document */
    const c = ref.current;
    const x = c?.getContext("2d");
    if (!c || !x) return;
    const { data, width, height } = x.getImageData(0, 0, c.width, c.height);
    let [l, t, r, btm] = [width, height, -1, -1];
    for (let yy = 0; yy < height; yy++)
      for (let xx = 0; xx < width; xx++)
        if (data[(yy * width + xx) * 4 + 3] > 10) {
          if (xx < l) l = xx;
          if (xx > r) r = xx;
          if (yy < t) t = yy;
          if (yy > btm) btm = yy;
        }
    if (r < 0) return onDone(null);
    const pad = 6;
    const out = document.createElement("canvas");
    out.width = Math.min(width, r - l + pad * 2);
    out.height = Math.min(height, btm - t + pad * 2);
    out
      .getContext("2d")
      ?.drawImage(
        c,
        Math.max(0, l - pad),
        Math.max(0, t - pad),
        out.width,
        out.height,
        0,
        0,
        out.width,
        out.height,
      );
    out.toBlob((blob) => onDone(blob), "image/png");
  };
  return (
    <div className="lk-pad">
      <canvas
        ref={ref}
        width={600}
        height={180}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          last.current = at(e);
        }}
        onPointerMove={draw}
        onPointerUp={end}
        onPointerLeave={end}
      />
      {!ink && <span className="lk-pad-hint">Draw your signature here</span>}
      {ink && (
        <button
          type="button"
          className="lk-pad-clear"
          onClick={() => {
            const c = ref.current;
            c?.getContext("2d")?.clearRect(0, 0, c.width, c.height);
            setInk(false);
            onDone(null);
          }}
        >
          Clear
        </button>
      )}
    </div>
  );
}

export default function LinkWizard({
  slug: editSlug,
  me,
  admin,
}: {
  slug: string | null;
  me: { name: string; email: string };
  admin: boolean;
}) {
  const [step, setStep] = useState(1);
  const [file, setFile] = useState<Blob | null>(null);
  const [newFile, setNewFile] = useState<File | null>(null);
  const [fileName, setFileName] = useState("");
  const [info, setInfo] = useState<PdfInfo | null>(null);
  const [fileErr, setFileErr] = useState("");
  const [hints, setHints] = useState<SignedHint[] | null>(null);
  const [title, setTitle] = useState("");
  const [slug, setSlug] = useState("");
  const [slugTouched, setSlugTouched] = useState(false);
  const [heading, setHeading] = useState("");
  const [intro, setIntro] = useState("");
  const [role, setRole] = useState("Client");
  const [askCompany, setAskCompany] = useState(true);
  /* 0382: the visitor gives their name and email before the document can be viewed */
  const [askFirst, setAskFirst] = useState(false);
  const [mode, setMode] = useState<FirstMode | null>(null);
  const [signName, setSignName] = useState(me.name);
  const [signTitle, setSignTitle] = useState("");
  /* 0353: who signs once first (invite): their email */
  const [signEmail, setSignEmail] = useState("");
  const [wasWaiting, setWasWaiting] = useState(false);
  const [how, setHow] = useState<"type" | "draw">("type");
  const [drawn, setDrawn] = useState<Blob | null>(null);
  const [keepDrawn, setKeepDrawn] = useState(false);
  const [fromFd, setFromFd] = useState(admin);
  const [cc, setCc] = useState("");
  const [slack, setSlack] = useState("");
  const [boxes, setBoxes] = useState<FBox[]>([]);
  const [active, setActive] = useState(CLIENT);
  const [armed, setArmed] = useState<Tool | null>(null);
  const [askLabel, setAskLabel] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [done, setDone] = useState<{
    url: string;
    firstSent?: string;
    firstError?: string;
  } | null>(null);
  const [firstUrl, setFirstUrl] = useState("");
  const [firstBusy, setFirstBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [loading, setLoading] = useState(!!editSlug);

  /* is the document already signed? (images by a signature line, ink notes, signed fields) */
  async function check(blob: Blob, i: PdfInfo) {
    setHints(null);
    try {
      const doc = await openPdf(blob);
      const marks = await scanMarks(doc);
      void doc.destroy();
      const h = signedHints(marks, i.texts);
      setHints(h);
      return h;
    } catch {
      setHints([]);
      return [];
    }
  }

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
          askFirst?: boolean;
          fields: LinkField[];
          first: {
            mode: FirstMode;
            name: string | null;
            title: string | null;
            drawn?: boolean;
            email?: string | null;
          };
          fromFd: boolean;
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
        void check(blob, i);
        setFileName(l.fileName);
        setTitle(l.title);
        setSlug(l.slug);
        setSlugTouched(true);
        setHeading(l.heading === l.title ? "" : l.heading);
        setIntro(l.intro ?? "");
        setRole(l.role);
        setAskCompany(l.askCompany);
        setAskFirst(l.askFirst === true);
        setMode(l.first.mode);
        setSignName(l.first.name ?? me.name);
        setSignTitle(l.first.title ?? "");
        setSignEmail(l.first.email ?? "");
        setWasWaiting(l.first.mode === "invite");
        setHow(l.first.drawn ? "draw" : "type");
        setKeepDrawn(!!l.first.drawn);
        setFromFd(l.fromFd);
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
  }, [editSlug, me.name]);

  async function pick(f: File | undefined | null) {
    setFileErr("");
    if (!f) return;
    if (f.size > MAX)
      return setFileErr(
        "This file is over 10 MB. Please make it smaller and try again.",
      );
    /* 0352 (Rachel: "the formatting is ruined … this issue arose more than once"): a link's document is signed by
       everyone exactly as it is, so a Word file is never converted here (the built-in conversion keeps the words,
       not the borders, logo and numbering): the PDF saved from Word keeps it all */
    if (/\.(docx?|rtf|odt|pages)$/i.test(f.name))
      return setFileErr(
        "Please upload a PDF. In Word choose File → Save As (or Export) → PDF, then upload that. A signing link sends exactly this document to everyone, so it must keep Word's layout: the logo, borders and numbering.",
      );
    const head = new Uint8Array(await f.slice(0, 5).arrayBuffer());
    if (String.fromCharCode(...head) !== "%PDF-")
      return setFileErr(
        "Please upload a PDF (best: in Word choose File → Save as → PDF).",
      );
    let i: PdfInfo;
    try {
      const doc = await openPdf(f);
      i = await readPdf(doc);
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
    /* the suggestion: already signed when we find a signature, else sign once now */
    const h = await check(f, i);
    setMode(h.length ? "already" : "once");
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
      ...((mode === "once" || mode === "invite") && found.fd
        ? [b({ kind: "signature", ...found.fd }, SENDER)]
        : []),
    ]);
  }

  const once = mode === "once";
  /* 0353: someone else signs once first (e.g. the Director): emailed their own request */
  const invite = mode === "invite";
  /* the sender's boxes: signed once now, or by the person who signs first */
  const sender = once || invite;
  const shownFrom = fromFd ? "Founders Doc" : me.name;
  const names = [
    "Person signing",
    once
      ? `You${signName ? ` (${signName})` : ""}`
      : invite
        ? signName.trim() || "Signs first"
        : "—",
  ];
  const okEmail = /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(signEmail.trim());
  const has = (pos: number, kind?: BoxKind) =>
    boxes.some((b) => b.position === pos && (!kind || b.kind === kind));
  const problems: Record<number, string> = {
    1: file ? "" : "Upload the document first.",
    2:
      title.trim().length < 2
        ? "Give the link a name."
        : !okSlug(slug)
          ? "The web address needs 3 to 60 letters, numbers or dashes."
          : !mode
            ? "Choose how you sign."
            : once && !signName.trim()
              ? "Add the name of who signs once now."
              : invite && !signName.trim()
                ? "Add the name of who signs first."
                : invite && !okEmail
                  ? "Add their email address: we email them to sign first."
                  : once && how === "draw" && !drawn && !keepDrawn
                    ? "Draw the signature, or choose Type."
                    : "",
    3: !has(CLIENT, "signature")
      ? "Add a signature box for the person signing."
      : once && !has(SENDER)
        ? "Place your signature (Fields for: You)."
        : invite && !has(SENDER, "signature")
          ? `Place ${signName.trim() || "their"}'s signature (Fields for: ${names[1]}).`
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
      .filter((b) => sender || b.position === CLIENT)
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
      askFirst,
      first: {
        mode,
        name: signName.trim(),
        title: signTitle.trim(),
        ...(invite ? { email: signEmail.trim() } : {}),
      },
      keepDrawn: once && how === "draw" && !drawn && keepDrawn,
      fromFd: admin && fromFd,
      cc,
      slackChannel: slack.trim(),
      fields,
      ...(editSlug ? { editing: editSlug } : {}),
    };
    const body = new FormData();
    body.set("meta", JSON.stringify(meta));
    if (newFile) body.set("file", newFile, newFile.name);
    if (once && how === "draw" && drawn)
      body.set("signature", drawn, "signature.png");
    const r = await fetch("/api/fd-sign/links", { method: "POST", body });
    const j = await r.json().catch(() => ({}));
    setBusy(false);
    if (!r.ok) return setErr(j.error || "Could not save the link.");
    setDone({
      url: j.url ?? `${location.origin}/sign/form/${j.slug}`,
      firstSent: j.firstSent,
      firstError: j.firstError,
    });
  }

  /* 0353: a private signing link for the person who signs first (or email them again) */
  async function firstLink(send: boolean) {
    setFirstBusy(true);
    setErr("");
    const r = await fetch(`/api/fd-sign/links/${slug}/first`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(send ? { send: true } : {}),
    });
    const j = await r.json().catch(() => ({}));
    setFirstBusy(false);
    if (!r.ok) return setErr(j.error || "Please try again.");
    if (j.live)
      return setDone((d) => (d ? { ...d, firstSent: undefined, firstError: undefined } : d)), setMode("once");
    if (send) setDone((d) => (d ? { ...d, firstSent: j.emailed, firstError: undefined } : d));
    if (j.url) {
      setFirstUrl(j.url);
      void copy(j.url);
    }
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
  const found1 = hints ? hintText(hints) : null;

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
              <b>
                {invite
                  ? `Waiting for ${signName} to sign first`
                  : editSlug
                    ? "Link updated"
                    : "Your link is ready"}
              </b>
              {invite ? (
                <span className="fds-pill waiting">Not live yet</span>
              ) : (
                <span className="fds-pill on">Live</span>
              )}
            </div>
            {invite && (
              <div className="lk-first">
                <p className="lk-m">
                  {done.firstError ? (
                    <span style={{ color: "var(--fds-red-tx)" }}>
                      {done.firstError}
                    </span>
                  ) : done.firstSent ? (
                    <>
                      We&rsquo;ve emailed {signName} ({done.firstSent}) to sign
                      it once. The link goes live as soon as they sign, with
                      their signature on every copy. Until then it says it
                      isn&rsquo;t ready yet.
                    </>
                  ) : (
                    <>
                      {signName} hasn&rsquo;t signed yet. Nothing they sign
                      changed, so their request stays as it was. The link goes
                      live as soon as they sign.
                    </>
                  )}
                </p>
                <div className="lk-a">
                  <button
                    className="fds-btn"
                    disabled={firstBusy}
                    onClick={() => void firstLink(false)}
                  >
                    <Ic n="copy" s={15} />
                    {firstUrl && copied
                      ? "Copied"
                      : `Copy ${signName.split(" ")[0]}'s signing link`}
                  </button>
                  <button
                    className="fds-btn"
                    disabled={firstBusy}
                    onClick={() => void firstLink(true)}
                  >
                    Email {signName.split(" ")[0]} again
                  </button>
                </div>
                <small className="fds-hint">
                  Their link is private: only send it to {signName}. A new
                  link stops the earlier one working.
                </small>
                {err && (
                  <p
                    className="lk-m"
                    style={{ color: "var(--fds-red-tx)", fontWeight: 600 }}
                  >
                    {err}
                  </p>
                )}
              </div>
            )}
            <p className="lk-m">
              {invite ? "Once it's live, share" : "Share"} it with anyone who
              needs to sign {title}. Each person signs their own copy, and
              every signed copy shows in your FD Sign documents.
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
                own copy of exactly this document. If you&rsquo;ve already
                signed it, upload the signed version.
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
                type="file"
                accept="application/pdf,.pdf"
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
                  : "PDF saved from Word · up to 10 MB"}
              </p>
              <span className="fds-btn ink">
                {file ? "Choose another file" : "Choose a file"}
              </span>
            </label>
            {fileErr && <div className="fds-err">{fileErr}</div>}
            {file && hints && (
              <p className={`lk-found ${hints.length ? "yes" : ""}`}>
                {hints.length
                  ? `✓ Looks already signed: we found ${found1}.`
                  : "No signature found on it yet."}{" "}
                You choose how you sign on the next step.
              </p>
            )}
            {editSlug && newFile && (
              <p className="fds-hint">
                A new version: the link stays the same; check the boxes again on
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
              <p>What people see when they open it, and how you sign.</p>
            </div>
            <div className="fds-fld">
              <label htmlFor="lk-title">Link name (people see this)</label>
              <input
                id="lk-title"
                className="fds-inp"
                value={title}
                maxLength={200}
                placeholder="e.g. Letter of Engagement"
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

            {/* 0349: how the person making the link signs */}
            <div className="lk-how">
              <h3>How do you sign?</h3>
              {found1 !== null && hints && (
                <p className={`lk-found ${hints.length ? "yes" : ""}`}>
                  {hints.length
                    ? `We found ${found1}, so it looks already signed. Change it below if that's wrong.`
                    : "We didn't find a signature on the document. Change it below if that's wrong."}
                </p>
              )}
              {(
                [
                  [
                    "once",
                    "Sign once now",
                    "Your signature goes on every copy, so you never sign each one.",
                  ],
                  [
                    "invite",
                    "Someone else signs once first",
                    "For example, your Director. We email them to sign it once. The link goes live as soon as they have signed, with their signature on every copy.",
                  ],
                  [
                    "already",
                    "Already signed on the document",
                    "Your signature is already on the PDF you uploaded.",
                  ],
                  [
                    "none",
                    "I don't sign",
                    "Only the person using the link signs.",
                  ],
                ] as Array<[FirstMode, string, string]>
              ).map(([k, t, d]) => (
                <label key={k} className={`lk-opt ${mode === k ? "on" : ""}`}>
                  <input
                    type="radio"
                    name="lk-mode"
                    checked={mode === k}
                    onChange={() => setMode(k)}
                  />
                  <span>
                    <b>
                      {t}
                      {hints &&
                      ((k === "already" && hints.length > 0) ||
                        (k === "once" && hints.length === 0)) ? (
                        <em className="lk-sug">Suggested</em>
                      ) : null}
                    </b>
                    <small>{d}</small>
                  </span>
                </label>
              ))}
              {mode && mode !== "none" && (
                <div className="fds-two" style={{ marginTop: 12 }}>
                  <input
                    className="fds-inp"
                    value={signName}
                    maxLength={120}
                    placeholder="Name, e.g. Rachel Wong"
                    aria-label="Who signs"
                    onChange={(e) => setSignName(e.target.value)}
                  />
                  <input
                    className="fds-inp"
                    value={signTitle}
                    maxLength={80}
                    placeholder="Title (optional), e.g. Director"
                    aria-label="Their title"
                    onChange={(e) => setSignTitle(e.target.value)}
                  />
                </div>
              )}
              {invite && (
                <>
                  <input
                    className="fds-inp"
                    style={{ marginTop: 8 }}
                    type="email"
                    value={signEmail}
                    maxLength={200}
                    placeholder="Their email, e.g. director@company.com"
                    aria-label="Their email"
                    onChange={(e) => setSignEmail(e.target.value)}
                  />
                  <small className="fds-hint">
                    You place their signature in the next step. They get an FD
                    Sign email with a 6-digit code, as usual.
                    {wasWaiting
                      ? " Changing their name, email, boxes or the document sends them a new request (the old one is cancelled)."
                      : ""}
                  </small>
                </>
              )}
              {once && (
                <div className="lk-sign">
                  <div className="fds-seg2">
                    <button
                      type="button"
                      className={how === "type" ? "on" : ""}
                      onClick={() => setHow("type")}
                    >
                      Type
                    </button>
                    <button
                      type="button"
                      className={how === "draw" ? "on" : ""}
                      onClick={() => setHow("draw")}
                    >
                      Draw
                    </button>
                  </div>
                  {how === "type" ? (
                    <div className="lk-typed">{signName || "Your name"}</div>
                  ) : keepDrawn && !drawn ? (
                    <p className="fds-hint">
                      Your drawn signature is saved.{" "}
                      <button
                        type="button"
                        className="fds-btn sm"
                        onClick={() => setKeepDrawn(false)}
                      >
                        Draw again
                      </button>
                    </p>
                  ) : (
                    <Pad onDone={setDrawn} />
                  )}
                  <small className="fds-hint">
                    You place it on the document in the next step. The audit
                    trail of each copy says it was signed once, before sending.
                  </small>
                </div>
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
                placeholder="e.g. Before we start working together, please read and sign. It takes about 2 minutes."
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
              Ask whether they sign for a company (company name, UEN, ACRA
              BizFile)
            </label>
            <label className="fds-chk">
              <input
                type="checkbox"
                checked={askFirst}
                onChange={(e) => setAskFirst(e.target.checked)}
              />{" "}
              Ask for their name and email before they can view the document
            </label>
            <p className="fds-chk-hint">
              Slack then says who opened the link, even when one link is sent to
              many people. Someone who only wants a quick look may not go on.
              Founders Doc&apos;s own links always ask. Each device is asked once.
            </p>
            {admin && (
              <label className="fds-chk">
                <input
                  type="checkbox"
                  checked={fromFd}
                  onChange={(e) => setFromFd(e.target.checked)}
                />{" "}
                Send as Founders Doc (otherwise from {me.name})
              </label>
            )}

            <div className="fds-fld" style={{ marginTop: 16 }}>
              <label htmlFor="lk-cc">Send each signed copy to (optional)</label>
              <input
                id="lk-cc"
                className="fds-inp"
                value={cc}
                onChange={(e) => setCc(e.target.value)}
                placeholder="e.g. you@company.com, finance@company.com"
              />
              <small className="fds-hint">
                Leave it empty for no copies. Every signed copy is always in
                your FD Sign documents.
              </small>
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
            {[CLIENT, ...(sender ? [SENDER] : [])].map((p) => (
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
                ) : has(SENDER) ? (
                  <small>{invite ? "signs first" : "signed once"}</small>
                ) : (
                  <small className="miss">
                    {invite ? "place their signature" : "place your signature"}
                  </small>
                )}
              </button>
            ))}
            {mode === "already" && (
              <p
                className="fds-muted"
                style={{ fontSize: 11.5, lineHeight: 1.45, margin: "8px 0 0" }}
              >
                Your signature is already on the document, so only the person
                signing needs boxes.
              </p>
            )}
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
                  {active === SENDER ? "Your signature" : t.label}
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
                {active === SENDER
                  ? invite
                    ? `${signName.trim() || "their"}'s signature goes`
                    : "your signature goes"
                  : `the ${armed.label.toLowerCase()} goes`}
                .
              </div>
            )}
            <BoxEditor
              file={file}
              boxes={boxes.filter((b) => sender || b.position === CLIENT)}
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
                const hidden = sender
                  ? []
                  : boxes.filter((b) => b.position !== CLIENT);
                setBoxes([
                  ...hidden,
                  ...next.map((b) =>
                    old.has(b.id)
                      ? { ...old.get(b.id)!, ...b }
                      : { ...b, ...meta },
                  ),
                ]);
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
                <span>From</span>
                <b>{shownFrom}</b>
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
                <span>{invite ? "Signs first" : "You"}</span>
                <b>
                  {mode === "once"
                    ? `Sign once now as ${signName}${signTitle ? `, ${signTitle}` : ""} (${how === "draw" ? "drawn" : "typed"}), on every copy`
                    : invite
                      ? `${signName}${signTitle ? `, ${signTitle}` : ""} signs once first (emailed to ${signEmail.trim()}). The link goes live when they have.`
                      : mode === "already"
                      ? `Already signed on the document${signName ? ` (${signName})` : ""}`
                      : "Don't sign"}
                </b>
              </div>
              <div>
                <span>Boxes</span>
                <b>
                  {boxes.filter((b) => b.position === CLIENT).length} for them
                  {sender
                    ? ` · ${boxes.filter((b) => b.position === SENDER).length} for ${once ? "you" : signName.trim()}`
                    : ""}
                </b>
              </div>
              <div>
                <span>Signed copies to</span>
                <b>
                  {cc.trim() || "Nobody (they're in your FD Sign documents)"}
                </b>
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
            invite ? (
              `We email ${signName.trim()} when you ${editSlug ? "save" : "create"} it.`
            ) : (
              "Anyone with the link can sign their own copy."
            )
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
