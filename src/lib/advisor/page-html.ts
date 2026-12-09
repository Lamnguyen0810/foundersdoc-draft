/**
 * The Advisor Agreement's page, laid out as the FD Lite master (010425) —
 * the same page on screen and in Word.
 *
 * The assembler writes paragraphs (blocksToHtml). This turns them into the
 * master's layout:
 *
 *   • a cover — "Private & Confidential", the title between two rules and
 *     the master's orange "User Notes" box (FD AI's points for the lawyer,
 *     added in the browser: withNotesBox) — then the table of contents
 *     (CLAUSE · HEADING · PAGE, dotted to the page number);
 *   • Table A and Schedule 1's figures as the master's tables, the header
 *     in white on its blue;
 *   • the signing page and Schedule 1 each on a new page, the signing page
 *     under "Private & Confidential", their headings centred, "Table A",
 *     "The Company" and "The Advisor" underlined.
 *
 * The editor (DocumentEditor) shows it page by page and fills in the
 * contents' page numbers; the Word export (api/export) follows the same
 * classes. Pure string work, so the server and the browser can both run it.
 */

const P_RE = /<p\b[^>]*>[\s\S]*?<\/p>/g;

const plain = (p: string) =>
  p
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, " ")
    .trim();
const cls = (p: string) => /^<p\b[^>]*class="([^"]*)"/.exec(p)?.[1] ?? "";
const inner = (p: string) => p.replace(/^<p\b[^>]*>/, "").replace(/<\/p>$/, "");
const esc = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export const COVER_HEAD = '<p class="doc-cover-head">Private &amp; Confidential</p>';
const BREAK = '<p class="doc-page-break"></p>';

/** Table A: Item | Key Term | Details (twips, as the master). */
const KEY_WIDTHS = "700,2056,6270";
/** Schedule 1: the master's four columns, in proportion. */
const SCHED_WIDTHS = [2066, 3540, 1580, 1834];
const SCHED_LABEL = /^(Time Period \/ Milestone|No\. of Advisor Shares Issued to the Advisor|No\. of Options \(each over one Advisor Share\)|Class of Shares|Aggregate Exercise Price):\s*/;

/** Already laid out (a saved page, opened again)? */
export const isLaidOut = (html: string) => html.includes("doc-cover-title");

export function advisorPageHtml(html: string): string {
  if (isLaidOut(html)) return html;
  const ps = html.match(P_RE) ?? [];
  if (!ps.length) return html;
  const out: string[] = [];

  /* The headings the contents list, each with an anchor. */
  const toc: { ref: string; num: string; text: string }[] = [];
  let s = 0;
  const sectionAt: Record<number, string> = {};
  ps.forEach((p, k) => {
    if (!/\bdoc-section\b/.test(cls(p))) return;
    const t = plain(p);
    const m = /^(\d+)\.\s*(.+)$/.exec(t);
    if (m) {
      s += 1;
      const ref = `toc_${s}`;
      sectionAt[k] = ref;
      toc.push({ ref, num: `${m[1]}.`, text: m[2].toUpperCase() });
      return;
    }
    const sch = /^SCHEDULE\s+(\d+)$/i.exec(t);
    if (sch) {
      const ref = `toc_s${sch[1]}`;
      sectionAt[k] = ref;
      toc.push({ ref, num: "", text: `SCHEDULE ${sch[1]} ${plain(ps[k + 1] ?? "").toUpperCase()}` });
    }
  });

  const keyStart = ps.findIndex((p) => /^This summary should not be a substitute/i.test(plain(p)));
  const keyEnd = keyStart >= 0 ? ps.findIndex((p, k) => k > keyStart && /^NOW THEREFORE/i.test(plain(p))) : -1;

  for (let k = 0; k < ps.length; k++) {
    const p = ps[k];
    const c = cls(p);
    const t = plain(p);

    /* The title: the cover, then the contents. */
    if (/\bdoc-title\b/.test(c) && /^ADVISOR AGREEMENT$/i.test(t)) {
      out.push(COVER_HEAD, `<p class="doc-cover-title">${esc(t.toUpperCase())}</p>`, BREAK);
      out.push('<p class="doc-toc-title">TABLE OF CONTENTS</p>');
      out.push('<p class="doc-toc-head"><span class="doc-toc-num">CLAUSE</span><span class="doc-toc-text">HEADING</span><span class="doc-toc-page">PAGE</span></p>');
      for (const e of toc) {
        out.push(
          `<p class="doc-toc-row${e.num ? "" : " doc-toc-wide"}" data-ref="${e.ref}">` +
            (e.num ? `<span class="doc-toc-num">${e.num}</span>` : "") +
            `<span class="doc-toc-text">${esc(e.text)}</span><span class="doc-toc-page"></span></p>`,
        );
      }
      out.push(BREAK);
      continue;
    }

    /* Table A. */
    if (k === keyStart + 1 && keyEnd > keyStart) {
      out.push(keyTable(ps.slice(keyStart + 1, keyEnd)));
      k = keyEnd - 1;
      continue;
    }

    /* Schedule 1's figures. */
    if (SCHED_LABEL.test(t)) {
      let end = k;
      while (end < ps.length && SCHED_LABEL.test(plain(ps[end]))) end += 1;
      out.push(scheduleTable(ps.slice(k, end)));
      k = end - 1;
      continue;
    }

    /* Headings with an anchor for the contents. */
    if (sectionAt[k]) {
      const m = /^(\d+\.)\s*([\s\S]*)$/.exec(inner(p));
      out.push(
        m
          ? `<p id="${sectionAt[k]}" class="doc-section doc-structured"><span class="doc-num">${m[1]}</span><span class="doc-body">${m[2]}</span></p>`
          : `<p id="${sectionAt[k]}" class="doc-section doc-center">${inner(p)}</p>`,
      );
      continue;
    }

    /* The signing page: "Private & Confidential" at its head; its heading centred. */
    if (/^\[Signing Page\]$/.test(t)) {
      out.push(COVER_HEAD, '<p class="doc-center"><b>[<i>Signing Page</i>]</b></p>');
      continue;
    }
    if (/^VESTING SCHEDULE$/.test(t) && c === "") {
      out.push('<p class="doc-center"><b>VESTING SCHEDULE</b></p>');
      continue;
    }
    if (/^Table A: Summary of Advisor Terms$/.test(t)) {
      out.push("<p><b><u>Table A</u>: Summary of Advisor Terms</b></p>");
      continue;
    }
    if (/^The (Company|Advisor)$/.test(t) && c === "") {
      out.push(`<p class="doc-party-head"><b><u>${t}</u></b></p>`);
      continue;
    }
    /* Room to sign above "By:". */
    if (/\bdoc-sign\b/.test(c) && /^By:/.test(t)) {
      out.push(p.replace('class="doc-sign"', 'class="doc-sign doc-sign-by"'));
      continue;
    }
    out.push(p);
  }
  return out.join("");
}

/** The columns in proportion, so the page sets them as Word does. */
function colgroup(widths: number[]): string {
  const sum = widths.reduce((x, y) => x + y, 0);
  return `<colgroup>${widths.map((w) => `<col style="width:${((w / sum) * 100).toFixed(1)}%">`).join("")}</colgroup>`;
}

/** Table A from its "(n) **Key Term:** details" lines and what follows each. */
function keyTable(rows: string[]): string {
  const built: { num: string; key: string; cells: string[] }[] = [];
  for (const p of rows) {
    const c = cls(p);
    const num = /<span class="doc-num">([\s\S]*?)<\/span>/.exec(p)?.[1] ?? "";
    const body = /<span class="doc-body">([\s\S]*)<\/span><\/p>$/.exec(p)?.[1] ?? inner(p);
    if (/\bdoc-subclause\b/.test(c) && !/\bdoc-level-[23]\b/.test(c) && num) {
      const m = /^\s*<b>([\s\S]*?)<\/b>\s*:?\s*/.exec(body);
      const key = m ? plain(m[1]).replace(/:\s*$/, "") : "";
      const rest = m ? body.slice(m[0].length) : body;
      built.push({ num, key, cells: plain(rest) ? [`<p>${rest}</p>`] : [] });
      continue;
    }
    const row = built[built.length - 1];
    if (!row) continue;
    if (num) row.cells.push(`<p class="doc-cell-sub"><span class="doc-num">${num}</span><span class="doc-body">${body}</span></p>`);
    else if (plain(p)) row.cells.push(`<p class="doc-cell-ref">${inner(p)}</p>`);
  }
  return (
    `<table class="doc-table doc-keyterms" data-widths="${KEY_WIDTHS}">${colgroup(KEY_WIDTHS.split(",").map(Number))}<tbody>` +
    "<tr><th><p>Item</p></th><th><p>Key Term</p></th><th><p>Details</p></th></tr>" +
    built.map((r) => `<tr><td><p>${r.num}</p></td><td><p>${esc(r.key)}</p></td><td>${r.cells.join("") || "<p></p>"}</td></tr>`).join("") +
    "</tbody></table>"
  );
}

/** Schedule 1's figures: one column each, the values, a grey TOTAL row. */
function scheduleTable(lines: string[]): string {
  const cols = lines.map((p) => {
    const t = plain(p);
    const label = SCHED_LABEL.exec(t)?.[1] ?? "";
    const value = inner(p).replace(/^\s*<b>[\s\S]*?<\/b>\s*:?\s*/, "");
    return { label, value };
  });
  const widths = SCHED_WIDTHS.slice(0, cols.length);
  return (
    `<table class="doc-table doc-schedule" data-widths="${widths.join(",")}">${colgroup(widths)}<tbody>` +
    `<tr>${cols.map((c) => `<th><p>${esc(c.label.replace(" / ", "/ "))}</p></th>`).join("")}</tr>` +
    `<tr>${cols.map((c) => `<td><p>${c.value}</p></td>`).join("")}</tr>` +
    `<tr class="doc-total">${cols.map((c, k) => `<td><p>${k === 0 ? "<b>TOTAL</b>" : /^No\./.test(c.label) ? `<b>${c.value}</b>` : ""}</p></td>`).join("")}</tr>` +
    "</tbody></table>"
  );
}

/* ── the master's "User Notes" box, with FD AI's points ──────────────── */

export type NotePoint = { title?: string; reason: string };

/** The orange box under the title on the cover, as the master has it. */
export function notesBox(points: NotePoint[]): string {
  const items = [
    ...points.map((f) => `<b>${esc(f.title ?? "Worth checking")}.</b> ${esc(f.reason)}`),
    "Please delete this box before signing the agreement.",
  ];
  return (
    '<table class="doc-table doc-userbox"><tbody><tr><td>' +
    '<p class="doc-userbox-title">User Notes</p>' +
    items.map((t, k) => `<p class="doc-userbox-item"><span class="doc-num">${k + 1}.</span><span class="doc-body">${t}</span></p>`).join("") +
    '<p class="doc-userbox-foot">Please read through the document carefully before signing it. Where relevant, please seek independent legal advice from a practising solicitor.</p>' +
    "</td></tr></tbody></table>"
  );
}

/** The page with the box on its cover (replacing any box already there). */
export function withNotesBox(html: string, points: NotePoint[]): string {
  if (!isLaidOut(html)) return html;
  const clean = html.replace(/<table class="doc-table doc-userbox">[\s\S]*?<\/table>/, "");
  return clean.replace(/(<p class="doc-cover-title">[\s\S]*?<\/p>)/, `$1${notesBox(points)}`);
}
