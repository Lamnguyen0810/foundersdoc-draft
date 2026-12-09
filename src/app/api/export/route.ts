import { NextRequest } from "next/server";
import {
  AlignmentType,
  BorderStyle,
  Document,
  Footer,
  Header,
  LineRuleType,
  Bookmark,
  PageBorderDisplay,
  PageBorderOffsetFrom,
  PageNumber,
  SimpleField,
  LeaderType,
  ShadingType,
  Packer,
  Paragraph,
  Table,
  TableBorders,
  TableCell,
  TableLayoutType,
  TableRow,
  TabStopType,
  TextRun,
  UnderlineType,
  WidthType,
} from "docx";
import { splitNotes } from "@/lib/prompt";
import { parseDraft, splitPlaceholders } from "@/lib/contract/parse";
import { blocksToPageHtml } from "@/lib/contract/html";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient, getUser } from "@/lib/supabase/server";
import { isQuietAccount } from "@/lib/quiet";
import { isTeamRequest } from "@/lib/team-device";
import * as S from "@/lib/doc-style";
import { DEFAULT_LOOK, KNOWN_FONTS, documentLook, lookTexts, type DocumentLook } from "@/lib/playbook";

/* ── THE FACE AND SIZE, PER REQUEST ──────────────────────────────────────────
   The playbook names the typeface and body size (lib/playbook.ts); every run
   below is set in it. It is a module variable rather than a parameter
   threaded through a dozen builders because the whole build between the two
   awaits in POST is synchronous: it is set, used, and nothing else can run
   in between. Title = body + 2pt bold; headings = body bold. No colour. */
let LOOK: DocumentLook = DEFAULT_LOOK;
const bodySize = () => S.pt(LOOK.sizePt);
const titleSize = () => S.pt(LOOK.titlePt);
/* Spacing and alignment, from the same place. */
const bodyLine = () => S.lines(LOOK.lineSpacing);
const paraAfter = () => S.tw(LOOK.spaceAfterPt);
const headBefore = () => S.tw(LOOK.headingBeforePt);
const headAfter = () => S.tw(LOOK.headingAfterPt);
const bodyAlign = () => (LOOK.justify ? AlignmentType.JUSTIFIED : AlignmentType.LEFT);

export const runtime = "nodejs";
export const maxDuration = 60;

/**
 * The Word file, built to look like the screen.
 *
 * ── WHAT THIS USED TO BE ────────────────────────────────────────────────────
 * A second, unrelated design. The preview was Cambria 10.5pt, flush left, with
 * a blue Calibri title over a blue rule; the download was Times New Roman
 * 11pt, justified, black throughout, indented clauses, and — on every page —
 * a FoundersDoc letterhead with a placeholder address, a "subject to review"
 * footer and page numbers that the screen never showed. A lawyer who had
 * spent ten minutes getting the document right on screen opened the download
 * and found a different document.
 *
 * ── WHAT IT IS NOW ──────────────────────────────────────────────────────────
 * A translation of the preview's stylesheet, rule by rule. Every size, colour,
 * gap and indent comes from src/lib/doc-style.ts, which mirrors the
 * `.wd-pages .sheet` rules in globals.css and says which one each number came
 * from. There is no header and no footer, because there is none on screen.
 * If the firm wants a letterhead, it belongs in the preview first, so that
 * what is seen is what is sent.
 *
 * ── WHAT IS TAKEN FROM THE SCREEN ───────────────────────────────────────────
 * The browser sends the preview's own HTML — the same <p class="doc-…">
 * elements the lawyer edited — so the download carries their edits, their
 * bold, and the blanks they left. Each class maps to one paragraph shape
 * below. Anything without a class is a body paragraph.
 */

const run = (
  text: string,
  o: { b?: boolean; i?: boolean; u?: boolean; size?: number; color?: string; font?: string; hl?: boolean } = {},
) =>
  new TextRun({
    text,
    bold: o.b,
    italics: o.i,
    /* An FD Note on a draft is highlighted yellow (playbook R10.4). */
    highlight: o.hl ? "yellow" : undefined,
    underline: o.u ? { type: UnderlineType.SINGLE } : undefined,
    font: LOOK.font,
    size: o.size ?? bodySize(),
    color: S.INK,
  });

function decodeHtml(value: string): string {
  return value
    .replace(/&nbsp;/gi, "\u00A0")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_, n: string) => String.fromCodePoint(Number(n)))
    .replace(/&#x([\da-f]+);/gi, (_, n: string) => String.fromCodePoint(parseInt(n, 16)));
}

type Style = { size?: number; color?: string; font?: string; b?: boolean; u?: boolean };

/**
 * Inline HTML → Word runs. Understands <b>/<strong>, <i>/<em>, <u>, <br>, and
 * the preview's fill-in blanks.
 *
 * A blank is `<span class="placeholder">` — empty when nobody has typed into
 * it, which on screen is a ruled gap. Word has no ruled gap, so it becomes
 * underlined non-breaking spaces of the same width; text the lawyer typed
 * into it comes through underlined, exactly as it sits on the line on screen.
 */
function runsFromHtml(fragment: string, style: Style = {}, blankWidth: number = S.PLACEHOLDER_WIDTH): TextRun[] {
  const runs: TextRun[] = [];
  const tokens = fragment
    .replace(/<br\s*\/?>/gi, "\n")
    .split(/(<span\b[^>]*class=["'][^"']*\b(?:placeholder|fd-note)\b[^"']*["'][^>]*>[\s\S]*?<\/span>|<\/?(?:strong|b|em|i|u)\b[^>]*>)/gi);

  let bold = 0;
  let italics = 0;
  let underline = 0;

  for (const token of tokens) {
    if (!token) continue;

    if (/^<span\b[^>]*\bfd-note\b/i.test(token)) {
      const note = decodeHtml(token.replace(/^<span\b[^>]*>/i, "").replace(/<\/span>$/i, "").replace(/<[^>]+>/g, "")).trim();
      if (note) runs.push(run(note, { ...style, b: true, i: true, hl: true }));
      continue;
    }

    if (/^<span\b[^>]*\bplaceholder\b/i.test(token)) {
      const typed = decodeHtml(token.replace(/^<span\b[^>]*>/i, "").replace(/<\/span>$/i, "").replace(/<[^>]+>/g, "")).trim();
      /* An empty blank is a row of underscores, not underlined spaces: Word
         does not underline spaces at the end of a line, so a blank that ends
         a paragraph ("Name: ____") vanished in the download. */
      runs.push(
        run(typed || "_".repeat(blankWidth), {
          ...style,
          u: Boolean(typed),
          b: style.b || bold > 0,
          i: italics > 0,
        }),
      );
      continue;
    }

    const tag = /^<(\/?)(strong|b|em|i|u)\b/i.exec(token);
    if (tag) {
      const delta = tag[1] ? -1 : 1;
      const name = tag[2].toLowerCase();
      if (name === "strong" || name === "b") bold = Math.max(0, bold + delta);
      if (name === "em" || name === "i") italics = Math.max(0, italics + delta);
      if (name === "u") underline = Math.max(0, underline + delta);
      continue;
    }

    const value = decodeHtml(token.replace(/<[^>]+>/g, ""));
    if (!value) continue;
    runs.push(run(value, { ...style, b: style.b || bold > 0, i: italics > 0, u: style.u || underline > 0 }));
  }
  return runs;
}

/**
 * The two halves of a numbered paragraph, or null when it is not one.
 *
 * The body span is the paragraph's LAST child and may itself contain spans —
 * every fill-in blank is one — so it cannot be matched lazily to the first
 * closing tag: that stops at the first blank and silently drops the rest of
 * the sentence. It runs from its opening tag to the fragment's final </span>.
 */
function splitNumbered(fragment: string): { num: string; body: string } | null {
  const num = /<span\b[^>]*class=["'][^"']*\bdoc-num\b[^"']*["'][^>]*>([\s\S]*?)<\/span>/i.exec(fragment);
  const open = /<span\b[^>]*class=["'][^"']*\bdoc-body\b[^"']*["'][^>]*>/i.exec(fragment);
  if (!num || !open) return null;
  const after = fragment.slice(open.index + open[0].length);
  const body = after.replace(/<\/span>\s*$/i, "");
  return { num: decodeHtml(num[1].replace(/<[^>]+>/g, "")).trim(), body };
}

/**
 * Line spacing as the screen has it. CSS line-height 1.24 means 1.24 × the
 * font size; Word's "multiple" means 1.24 × the FONT'S OWN line height, which
 * for Times New Roman is already ~1.15 × its size — so every line in the
 * download was about 15% taller than on screen, and the same text ran to an
 * extra page. "At least" size × multiple is the CSS rule exactly, and still
 * lets a larger run (the title) take the room it needs.
 */
const single = (line: number, sizePt: number = LOOK.sizePt) => ({
  line: Math.round((line / 240) * sizePt * 20),
  lineRule: LineRuleType.AT_LEAST,
});

function paragraphsFromHtml(html: string): Paragraph[] {
  const out: Paragraph[] = [];
  const all = Array.from(html.matchAll(/<p\b([^>]*)>([\s\S]*?)<\/p>/gi)).map((x) => ({
    cls: /class=["']([^"']*)["']/i.exec(x[1])?.[1] ?? "",
    fragment: x[2],
  }));

  for (let k = 0; k < all.length; k++) {
    const { cls, fragment } = all[k];
    const has = (name: string) => new RegExp(`(?:^|\\s)${name}(?:\\s|$)`).test(cls);
    const nextCls = all[k + 1]?.cls ?? "";

    /* ── signature blocks: each line its own paragraph, the block kept on
       one page (keepNext down to its last line), the head with air above,
       as .doc-sign / .doc-sign-head on screen. A blank to sign on is wider
       than a blank in a sentence. */
    if (has("doc-sign")) {
      const head = has("doc-sign-head");
      const nextIsLine = /(?:^|\s)doc-sign(?:\s|$)/.test(nextCls) && !/(?:^|\s)doc-sign-head(?:\s|$)/.test(nextCls);
      out.push(
        new Paragraph({
          alignment: AlignmentType.LEFT,
          keepNext: nextIsLine,
          keepLines: true,
          spacing: { before: head ? S.SIGN.headBefore : 0, after: head ? S.SIGN.headAfter : S.SIGN.after, ...single(bodyLine()) },
          children: runsFromHtml(fragment, {}, S.SIGN.blank),
        }),
      );
      continue;
    }

    // ── the title: Calibri, blue, centred, a rule beneath
    if (has("doc-title")) {
      out.push(
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { after: S.TITLE_STYLE.after, ...single(S.TITLE_STYLE.line, LOOK.titlePt) },
          children: runsFromHtml(fragment, { size: titleSize(), b: true }),
        }),
      );
      continue;
    }

    if (has("doc-date")) {
      out.push(new Paragraph({ alignment: bodyAlign(), spacing: { after: S.DATE_AFTER, ...single(bodyLine()) }, children: runsFromHtml(fragment) }));
      continue;
    }

    // ── "Parties", "Background": bold body font, a little air either side
    if (has("doc-label")) {
      out.push(
        new Paragraph({
          keepNext: true,
          spacing: { before: S.LABEL.before, after: S.LABEL.after, ...single(bodyLine()) },
          children: runsFromHtml(fragment, { b: true }),
        }),
      );
      continue;
    }

    // ── "1. Definitions": Calibri, blue, bold
    if (has("doc-section")) {
      const parts = splitNumbered(fragment);
      const text = parts ? `${parts.num} ${parts.body}` : fragment;
      out.push(
        new Paragraph({
          keepNext: true,
          spacing: { before: headBefore(), after: headAfter(), ...single(bodyLine()) },
          children: runsFromHtml(text, { size: bodySize(), b: true }),
        }),
      );
      continue;
    }

    // ── (a) sub-clauses: number in the margin, body hanging beside it
    if (has("doc-subclause")) {
      const parts = splitNumbered(fragment);
      /* (a) at the first step, (ii) one further, (A) one further again. */
      const step = has("doc-level-3") ? 2 : has("doc-level-2") ? 1 : 0;
      const left = S.SUBCLAUSE.left + step * S.SUBCLAUSE.hanging;
      out.push(
        new Paragraph({
          alignment: bodyAlign(),
          spacing: { after: S.SUBCLAUSE.after, ...single(bodyLine()) },
          indent: { left, hanging: S.SUBCLAUSE.hanging },
          tabStops: [{ type: TabStopType.LEFT, position: left }],
          children: parts
            ? [run(`${parts.num}\t`), ...runsFromHtml(parts.body)]
            : runsFromHtml(fragment),
        }),
      );
      continue;
    }

    // ── parties, recitals, clauses: number inline, flush left
    if (has("doc-party") || has("doc-recital") || has("doc-clause")) {
      const parts = splitNumbered(fragment);
      out.push(
        new Paragraph({
          alignment: bodyAlign(),
          spacing: { after: paraAfter(), ...single(bodyLine()) },
          children: parts ? [run(`${parts.num} `), ...runsFromHtml(parts.body)] : runsFromHtml(fragment),
        }),
      );
      continue;
    }

    // ── "Drafter's notes": small Calibri heading over a grey rule
    if (has("doc-notes-title")) {
      out.push(
        new Paragraph({
          spacing: { before: S.NOTES_TITLE.before, after: S.NOTES_TITLE.after, ...single(bodyLine()) },
          border: {
            top: {
              style: BorderStyle.SINGLE,
              size: S.NOTES_TITLE.border.size,
              color: S.NOTES_TITLE.border.color,
              space: S.NOTES_TITLE.border.space,
            },
          },
          children: runsFromHtml(fragment, { size: S.NOTES_TITLE.size, color: S.HEAD, font: S.HEAD_FONT, b: true }),
        }),
      );
      continue;
    }

    // ── each note: smaller, muted, a bullet hung in the margin
    if (has("doc-note")) {
      out.push(
        new Paragraph({
          spacing: { after: S.NOTE.after, ...single(S.NOTE.line, 9.5) },
          indent: { left: S.NOTE.hanging, hanging: S.NOTE.hanging },
          tabStops: [{ type: TabStopType.LEFT, position: S.NOTE.hanging }],
          children: [
            run("•\t", { size: S.NOTE.size, color: S.MUTED }),
            ...runsFromHtml(fragment, { size: S.NOTE.size, color: S.MUTED }),
          ],
        }),
      );
      continue;
    }

    // ── the line that says a model wrote it: small, grey, centred, last
    if (has("doc-end-note")) {
      out.push(
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { before: S.END_NOTE_STYLE.before, after: 0, ...single(bodyLine()) },
          children: runsFromHtml(fragment, { size: S.END_NOTE_STYLE.size, color: S.END_NOTE, font: S.HEAD_FONT }),
        }),
      );
      continue;
    }

    // ── anything else is a body paragraph
    const children = runsFromHtml(fragment);
    if (children.length) {
      out.push(new Paragraph({ alignment: bodyAlign(), spacing: { after: paraAfter(), ...single(bodyLine()) }, children }));
    }
  }
  return out;
}

/**
 * Plain text → paragraphs, for the rare caller with no HTML. The same
 * typography as the HTML path, recognising the shapes the model is told to
 * produce: "1. HEADING", "1.1", "(a)", and signature lines.
 */
/** Plain text with the model's **bold** and _italic_ marks, as runs. */
function runsFromMarks(text: string, style: { b?: boolean; size?: number } = {}): TextRun[] {
  const runs: TextRun[] = [];
  for (const piece of splitPlaceholders(text)) {
    if ("note" in piece) {
      runs.push(run(`[FD Note: ${piece.note}]`, { ...style, b: true, i: true, hl: true }));
    } else if ("placeholder" in piece) {
      runs.push(run("_".repeat(S.PLACEHOLDER_WIDTH), style));
    } else {
      runs.push(run(piece.text, { ...style, b: style.b || piece.b, i: piece.i }));
    }
  }
  return runs;
}

function paragraphsFromText(text: string): Paragraph[] {
  const out: Paragraph[] = [];
  for (const raw of text.split("\n")) {
    const line = raw.trim();
    if (!line) continue;

    const bare = line.replace(/\*\*/g, "");
    const heading = /^\d+\.\s+[A-Z][A-Z0-9 ,;'&\-/()]{2,}$/.test(bare) || /^[A-Z][A-Z0-9 ,;'&\-/()]{4,}$/.test(bare);
    const lettered = /^\([a-z0-9ivx]+\)\s/.test(bare);

    if (heading) {
      out.push(
        new Paragraph({
          spacing: { before: headBefore(), after: headAfter(), ...single(bodyLine()) },
          children: runsFromMarks(line.replace(/\*\*/g, ""), { b: true, size: bodySize() }),
        }),
      );
    } else if (lettered) {
      const [, num, body] = /^(\([a-z0-9ivx]+\))\s+([\s\S]*)$/.exec(line) ?? [line, "", line];
      out.push(
        new Paragraph({
          alignment: bodyAlign(),
          spacing: { after: S.SUBCLAUSE.after, ...single(bodyLine()) },
          indent: { left: S.SUBCLAUSE.left, hanging: S.SUBCLAUSE.hanging },
          tabStops: [{ type: TabStopType.LEFT, position: S.SUBCLAUSE.left }],
          children: [run(`${num}\t`), ...runsFromMarks(body)],
        }),
      );
    } else {
      out.push(new Paragraph({ alignment: bodyAlign(), spacing: { after: paraAfter(), ...single(bodyLine()) }, children: runsFromMarks(line) }));
    }
  }
  return out;
}


/* ── THE FORMAL LAYOUT (0049) ────────────────────────────────────────────────
   The firm's contract layout — the HitPay one-way NDA template — as the page
   sets it under `.wd-pages.fd-formal`. Numbers hang in a half-inch column
   with the text beside them; headings are bold with the words underlined;
   every paragraph is followed by a blank line's worth of space; the parties
   sign side by side. The title and the opening line are as they were. Every number is in
   lib/doc-style.ts (FORMAL) beside the CSS rule it copies. */

type FormalItem =
  | { kind: "p"; cls: string; fragment: string; id?: string; ref?: string }
  | { kind: "sign"; cols: string[][] }
  /** A table laid out on the page (the advisor agreement's master tables). */
  | { kind: "table"; cls: string; html: string; widths: number[] };

/** The page's HTML as its flow items: paragraphs, and rows of signatures. */
function formalItems(html: string): FormalItem[] {
  const items: FormalItem[] = [];
  const re =
    /<table\b([^>]*\bdoc-table\b[^>]*)>([\s\S]*?)<\/table>|<div\b[^>]*\bdoc-sign-row\b[^>]*>((?:\s*<div\b[^>]*\bdoc-sign-col\b[^>]*>[\s\S]*?<\/div>)*)\s*<\/div>|<p\b([^>]*)>([\s\S]*?)<\/p>/gi;
  for (const m of html.matchAll(re)) {
    if (m[2] !== undefined) {
      const attrs = m[1] ?? "";
      const widths = (/data-widths=["']([\d,]+)["']/i.exec(attrs)?.[1] ?? "").split(",").filter(Boolean).map(Number);
      items.push({ kind: "table", cls: /class=["']([^"']*)["']/i.exec(attrs)?.[1] ?? "", html: m[2], widths });
      continue;
    }
    if (m[3] !== undefined) {
      const cols = Array.from(m[3].matchAll(/<div\b[^>]*\bdoc-sign-col\b[^>]*>([\s\S]*?)<\/div>/gi)).map((c) =>
        Array.from(c[1].matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi)).map((x) => x[1]),
      );
      items.push({ kind: "sign", cols });
    } else {
      items.push({
        kind: "p",
        cls: /class=["']([^"']*)["']/i.exec(m[4] ?? "")?.[1] ?? "",
        fragment: m[5] ?? "",
        id: /\bid=["']([^"']*)["']/i.exec(m[4] ?? "")?.[1],
        ref: /\bdata-ref=["']([^"']*)["']/i.exec(m[4] ?? "")?.[1],
      });
    }
  }
  return items;
}

/** A row of signature blocks: a borderless table, two columns and a gap. */
function signTable(cols: string[][]): Table {
  const text = S.FORMAL.page.width - S.FORMAL.page.margin.left - S.FORMAL.page.margin.right;
  const colW = Math.floor((text - S.FORMAL.signGap) / 2);
  const none = { style: BorderStyle.NONE, size: 0, color: "FFFFFF" };
  const cell = (lines: string[] | undefined, width: number) =>
    new TableCell({
      width: { size: width, type: WidthType.DXA },
      margins: { top: 0, bottom: 0, left: 0, right: 0 },
      borders: { top: none, bottom: none, left: none, right: none },
      children: (lines?.length ? lines : [""]).map(
        (line, k, all) =>
          new Paragraph({
            alignment: AlignmentType.LEFT,
            keepNext: k < all.length - 1,
            keepLines: true,
            spacing: { before: k === 0 && lines?.length ? S.FORMAL.signRoom : 0, after: 0, ...single(bodyLine()) },
            border:
              k === 0 && lines?.length
                ? { top: { style: BorderStyle.SINGLE, size: S.FORMAL.signRule.size, color: S.INK, space: S.FORMAL.signRule.space } }
                : undefined,
            children: runsFromHtml(line, {}, S.SIGN.blank - 6),
          }),
      ),
    });
  return new Table({
    layout: TableLayoutType.FIXED,
    width: { size: colW * 2 + S.FORMAL.signGap, type: WidthType.DXA },
    columnWidths: [colW, S.FORMAL.signGap, colW],
    borders: TableBorders.NONE,
    rows: [new TableRow({ cantSplit: true, children: [cell(cols[0], colW), cell([], S.FORMAL.signGap), cell(cols[1], colW)] })],
  });
}

/* ── A MASTER'S FRONT MATTER ────────────────────────────────────────────────
   Some masters open with a cover page and a table of contents and carry a
   running header — the convertible loan agreement master does: "[COMPANY
   NAME] / CONVERTIBLE LOAN AGREEMENT" between two rules, then "TABLE OF
   CONTENTS" (the clauses and the schedules), "Private and Confidential" at
   the top of every page and the page number at the foot. The Word file
   follows it; the screen stays the working draft. The signature page and
   each schedule start a new page, as in the master. */
/* The title is the agreement's own (doc-title) — one name, or a pattern
   where the name follows the answers (the IP assignment agreement is a deed
   when no fee is paid, and an ownership and licence agreement when the
   creator keeps the IP). */
type FrontMatter = {
  title: string | RegExp;
  header: string;
  breakBefore: RegExp[];
  /** Which party names the cover: 0 (the first, default) or 1. */
  coverParty?: number;
  /** A master laid out its own way (the advisor agreement, FD Lite 010425).
      Unset for every other document, which keeps the layout above. */
  master?: MasterLayout;
};

/** What the advisor agreement's master does differently, measured from its PDF. */
type MasterLayout = {
  /** The cover: the title alone between two rules, at this size (pt). */
  coverTitlePt: number;
  /** The header line on the cover and the signing page only (not every page),
      and page numbers from the agreement's first page, in black. */
  headerOn: RegExp;
  /** Contents: the clause-number column (twips); entries in bold; the
      header's HEADING and each schedule's line run across both columns. */
  tocFirst: number;
  /** Clause text 1.5cm in; each sub-clause level a further 1cm. */
  indent: { clause: number; sub: number };
  /** Centred, bold: the schedule's heading, the signing page's. */
  center: RegExp[];
  /** HTML touches for what the page cannot mark: underlining, italics. */
  marks: [RegExp, string][];
  /** The key terms as a table: the rows between `after` and `until`. */
  keyTable: { after: RegExp; until: RegExp; head: [string, string, string]; widths: [number, number] };
  /** Schedule 1's figures as a table: lines labelled like this. */
  scheduleRow: RegExp;
  /** Room to sign above "By:" and between the lines (twips). */
  sign: { room: number; line: number; after: number };
};

/** The master's table header: white bold on its blue. */
const MASTER_BLUE = "00B0F0";
const MASTER_GREY = "D9D9D9";

const ADVISOR_LAYOUT: MasterLayout = {
  coverTitlePt: 12,
  headerOn: /^\[Signing Page\]$/i,
  tocFirst: 600,
  indent: { clause: 850, sub: 560 },
  center: [/^\[Signing Page\]$/i, /^SCHEDULE\s+\d+$/i, /^VESTING SCHEDULE$/i],
  marks: [
    [/<b>Table A:/, "<b><u>Table A</u>:"],
    [/^\s*<b>The (Company|Advisor)<\/b>\s*$/, "<b><u>The $1</u></b>"],
    [/<b>\[Signing Page\]<\/b>/, "<b>[<i>Signing Page</i>]</b>"],
  ],
  keyTable: { after: /^This summary should not be a substitute/i, until: /^NOW THEREFORE/i, head: ["Item", "Key Term", "Details"], widths: [700, 2056] },
  scheduleRow: /^(Time Period \/ Milestone|No\. of Advisor Shares Issued to the Advisor|No\. of Options \(each over one Advisor Share\)|Class of Shares|Aggregate Exercise Price):\s*/,
  sign: { room: 1000, line: 250, after: 1000 },
};
const FRONT_MATTER: Record<string, FrontMatter> = {
  cln: { title: "CONVERTIBLE LOAN AGREEMENT", header: "Private and Confidential", breakBefore: [/^By signing below/i, /^SCHEDULE\s+\d+\b/i] },
  ipaa: { title: /^INTELLECTUAL PROPERTY (ASSIGNMENT|OWNERSHIP AND LICENCE) (AGREEMENT|DEED)$/, header: "Private and Confidential", breakBefore: [/^IN WITNESS WHEREOF/i, /^SCHEDULE\s+\d+\b/i], coverParty: 1 },
  advisor: { title: "ADVISOR AGREEMENT", header: "Private & Confidential", breakBefore: [/^\[Signing Page\]/i, /^SCHEDULE\s+\d+\b/i], master: ADVISOR_LAYOUT },
  jva: { title: "JOINT VENTURE AGREEMENT", header: "Private and Confidential", breakBefore: [/^IN WITNESS WHEREOF/i, /^SCHEDULE\s+\d+\b/i] },
};

const plainOf = (fragment: string) => decodeHtml(fragment.replace(/<[^>]+>/g, "")).replace(/\s+/g, " ").trim();
/** An empty paragraph that starts a new page. */
const pageBreak = () => new Paragraph({ pageBreakBefore: true, spacing: { before: 0, after: 0, line: 20, lineRule: LineRuleType.EXACT }, children: [] });

/** "Private & Confidential", right-aligned and bold, as a line on the page. */
const headerLine = (text: string) =>
  new Paragraph({ alignment: AlignmentType.RIGHT, keepNext: true, spacing: { before: 0, after: S.tw(12), ...single(bodyLine()) }, children: [run(text, { b: true })] });

/** The cover page and the table of contents, from the agreement as written. */
function frontPages(items: FormalItem[], start: number, fm: FrontMatter): (Paragraph | Table)[] {
  const ps = items.slice(start).filter((x): x is Extract<FormalItem, { kind: "p" }> => x.kind === "p");
  const party = ps.filter((x) => /(?:^|\s)doc-party(?:\s|$)/.test(x.cls))[fm.coverParty ?? 0];
  const partyText = party ? plainOf(splitNumbered(party.fragment)?.body ?? party.fragment) : "";
  const company = (partyText.split(/\s\(/)[0] || "[COMPANY NAME]").toUpperCase();

  const rows: [string, string][] = [];
  ps.forEach((x, k) => {
    if (!/(?:^|\s)doc-section(?:\s|$)/.test(x.cls)) return;
    const parts = splitNumbered(x.fragment);
    const t = parts ? `${parts.num} ${plainOf(parts.body)}` : plainOf(x.fragment);
    const sched = /^(SCHEDULE\s+\d+)\s*(.*)$/i.exec(t);
    if (sched) {
      rows.push([sched[1].toUpperCase(), (sched[2] || plainOf(ps[k + 1]?.fragment ?? "")).toUpperCase()]);
      return;
    }
    const m = /^(\d+)\.?\s*(.+)$/.exec(t);
    if (m) rows.push([`${m[1]}.`, m[2].toUpperCase()]);
  });

  const rule = { style: BorderStyle.SINGLE, size: 6, color: S.INK, space: 12 };
  const ml = fm.master;
  const titleText = plainOf((items[start] as Extract<FormalItem, { kind: "p" }>).fragment).toUpperCase();
  /* The master's cover: "Private & Confidential" at the top, then the title
     alone between two rules. */
  const cover = ml
    ? [
        headerLine(fm.header),
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { before: 4800, after: 0, ...single(bodyLine(), ml.coverTitlePt) },
          border: { top: rule, bottom: rule },
          children: [run(titleText, { b: true, size: S.pt(ml.coverTitlePt) })],
        }),
      ]
    : [
    new Paragraph({
      alignment: AlignmentType.CENTER,
      keepNext: true,
      spacing: { before: 4800, after: 240, ...single(bodyLine()) },
      border: { top: rule },
      children: [run(company, { b: true })],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 0, after: 0, ...single(bodyLine()) },
      border: { bottom: rule },
      children: [run(titleText, { b: true })],
    }),
  ];

  const text = S.FORMAL.page.width - S.FORMAL.page.margin.left - S.FORMAL.page.margin.right;
  const first = ml?.tocFirst ?? 1800;
  const tocBold = Boolean(ml);
  const none = { style: BorderStyle.NONE, size: 0, color: "FFFFFF" };
  const cell = (t: string, width: number, b = false) =>
    new TableCell({
      width: { size: width, type: WidthType.DXA },
      margins: { top: 60, bottom: 60, left: 0, right: 0 },
      borders: { top: none, bottom: none, left: none, right: none },
      children: [new Paragraph({ alignment: AlignmentType.LEFT, spacing: { before: 0, after: 0, ...single(bodyLine()) }, children: [run(t, { b })] })],
    });
  /* The master's contents: "CLAUSE  HEADING" on one line, the schedule as
     one line ("SCHEDULE 1 VESTING SCHEDULE"). */
  const wide = (t: string) =>
    new TableCell({
      columnSpan: 2,
      width: { size: text, type: WidthType.DXA },
      margins: { top: 60, bottom: 60, left: 0, right: 0 },
      borders: { top: none, bottom: none, left: none, right: none },
      children: [new Paragraph({ alignment: AlignmentType.LEFT, tabStops: [{ type: TabStopType.LEFT, position: 1276 }], spacing: { before: 0, after: 0, ...single(bodyLine()) }, children: [run(t, { b: true })] })],
    });
  const toc = new Table({
    layout: TableLayoutType.FIXED,
    width: { size: text, type: WidthType.DXA },
    columnWidths: [first, text - first],
    borders: TableBorders.NONE,
    rows: [
      ml
        ? new TableRow({ children: [wide("CLAUSE\tHEADING")] })
        : new TableRow({ children: [cell("CLAUSE", first, true), cell("HEADING", text - first, true)] }),
      ...rows.map(([n, h]) =>
        ml && /^SCHEDULE/.test(n)
          ? new TableRow({ cantSplit: true, children: [wide(`${n} ${h}`)] })
          : new TableRow({ cantSplit: true, children: [cell(n, first, tocBold), cell(h, text - first, tocBold)] }),
      ),
    ],
  });

  return [
    ...cover,
    pageBreak(),
    new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 0, after: 240, ...single(bodyLine()) }, children: [run("TABLE OF CONTENTS", { b: true })] }),
    toc,
    pageBreak(),
  ];
}

function formalFromHtml(html: string, fm?: FrontMatter, at0: { bodyAt?: number } = {}): (Paragraph | Table)[] {
  const out: (Paragraph | Table)[] = [];
  const step = S.FORMAL.step;
  const ml = fm?.master;
  /* Where clause text and each sub-clause level start. */
  const clauseIn = ml?.indent.clause ?? step;
  const subIn = ml?.indent.sub ?? step;
  const body = { alignment: bodyAlign(), spacing: { after: paraAfter(), ...single(bodyLine()) } };

  const items = formalItems(html).map((x) =>
    ml && x.kind === "p" ? { ...x, fragment: ml.marks.reduce((f, [re, to]) => f.replace(re, to), x.fragment) } : x,
  );
  /* The agreement's own title, where the cover page and contents go in. */
  const titleAt = fm
    ? items.findIndex((x) => {
        if (x.kind !== "p" || !/(?:^|\s)doc-title(?:\s|$)/.test(x.cls)) return false;
        const t = plainOf(x.fragment).toUpperCase();
        return typeof fm.title === "string" ? t === fm.title : fm.title.test(t);
      })
    : -1;

  /* The master's key terms, as its table: the rows between the note and
     "NOW THEREFORE". */
  const plainAt = (k: number) => (items[k]?.kind === "p" ? plainOf((items[k] as Extract<FormalItem, { kind: "p" }>).fragment) : "");
  let keyFrom = -1;
  let keyTo = -1;
  if (ml) {
    const a = items.findIndex((_, k) => k > titleAt && ml.keyTable.after.test(plainAt(k)));
    const b = a >= 0 ? items.findIndex((_, k) => k > a && ml.keyTable.until.test(plainAt(k))) : -1;
    if (a >= 0 && b > a + 1 && items.slice(a + 1, b).every((x) => x.kind === "p")) [keyFrom, keyTo] = [a + 1, b];
  }
  /* The page already laid out as the master (lib/advisor/page-html.ts): its
     cover, contents, page breaks and tables are on the page; follow them. */
  const laidOut = Boolean(ml) && items.some((x) => x.kind === "p" && /(?:^|\s)doc-cover-title(?:\s|$)/.test(x.cls));
  let tocSeen = false;

  for (const [at, item] of items.entries()) {
    if (fm && at === titleAt) {
      /* Anything before it (FD AI's points for the lawyer) keeps its own page. */
      if (out.length) out.push(pageBreak());
      out.push(...frontPages(items, at, fm));
      at0.bodyAt = out.length;
      continue;
    }
    if (at === keyFrom) {
      out.push(keyTermsTable(items.slice(keyFrom, keyTo), ml!, clauseIn, subIn));
      out.push(new Paragraph({ spacing: { after: 0, ...single(bodyLine()) }, children: [] }));
    }
    if (at >= keyFrom && at < keyTo) continue;
    if (laidOut && ml) {
      if (item.kind === "table") {
        out.push(item.cls.includes("doc-userbox") ? userBoxTable(item.html) : pageTable(item, clauseIn, subIn));
        out.push(new Paragraph({ spacing: { after: 0, line: 240, lineRule: LineRuleType.AUTO }, children: [] }));
        continue;
      }
      if (item.kind === "p") {
        const c = item.cls;
        const is = (n: string) => new RegExp(`(?:^|\\s)${n}(?:\\s|$)`).test(c);
        if (is("doc-page-break")) {
          out.push(pageBreak());
          /* The page after the contents: the agreement, numbered from 1. */
          if (tocSeen && at0.bodyAt === undefined) at0.bodyAt = out.length;
          continue;
        }
        if (is("doc-cover-head")) {
          out.push(headerLine(plainOf(item.fragment)));
          continue;
        }
        if (is("doc-cover-title")) {
          const thin = { style: BorderStyle.SINGLE, size: 6, color: S.INK, space: 12 };
          const thick = { style: BorderStyle.SINGLE, size: 12, color: S.INK, space: 12 };
          out.push(
            new Paragraph({
              alignment: AlignmentType.CENTER,
              keepNext: true,
              spacing: { before: 4100, after: 360, ...single(bodyLine(), ml.coverTitlePt) },
              border: { top: thin, bottom: thick },
              children: [run(plainOf(item.fragment).toUpperCase(), { b: true, size: S.pt(ml.coverTitlePt) })],
            }),
          );
          continue;
        }
        if (is("doc-toc-title")) {
          out.push(new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 0, after: 360, ...single(bodyLine()) }, children: [run(plainOf(item.fragment), { b: true })] }));
          continue;
        }
        if (is("doc-toc-head") || is("doc-toc-row")) {
          tocSeen = true;
          const text = S.FORMAL.page.width - S.FORMAL.page.margin.left - S.FORMAL.page.margin.right;
          const span = (n: string) => plainOf(new RegExp(`<span class="${n}">([\\s\\S]*?)<\/span>`).exec(item.fragment)?.[1] ?? "");
          const num = span("doc-toc-num");
          const heading = span("doc-toc-text");
          const page = span("doc-toc-page");
          if (is("doc-toc-head")) {
            out.push(
              new Paragraph({
                alignment: AlignmentType.LEFT,
                spacing: { before: 0, after: 240, ...single(bodyLine()) },
                tabStops: [{ type: TabStopType.LEFT, position: 1276 }, { type: TabStopType.RIGHT, position: text }],
                children: [run(`${num}\t${heading}\t${page}`, { b: true })],
              }),
            );
            continue;
          }
          const target = item.ref && /^[A-Za-z]\w*$/.test(item.ref) ? item.ref : undefined;
          out.push(
            new Paragraph({
              alignment: AlignmentType.LEFT,
              spacing: { before: 0, after: 240, ...single(bodyLine()) },
              tabStops: [
                ...(num ? [{ type: TabStopType.LEFT, position: 600 }] : []),
                { type: TabStopType.RIGHT, position: text, leader: LeaderType.DOT },
              ],
              children: [
                run(num ? `${num}\t${heading}\t` : `${heading}\t`, { b: true }),
                ...(target ? [new SimpleField(`PAGEREF ${target} \\h`, page || "1")] : [run(page, { b: true })]),
              ],
            }),
          );
          continue;
        }
        if (is("doc-center")) {
          const anchor = item.id;
          const runs = runsFromHtml(item.fragment, { b: true });
          out.push(
            new Paragraph({
              alignment: AlignmentType.CENTER,
              keepNext: true,
              spacing: { before: 0, after: /^SCHEDULE\s+\d+$/i.test(plainOf(item.fragment)) ? 0 : paraAfter(), ...single(bodyLine()) },
              children: anchor ? [new Bookmark({ id: anchor, children: runs })] : runs,
            }),
          );
          continue;
        }
      }
    }
    if (fm && titleAt >= 0 && at > titleAt && item.kind === "p" && fm.breakBefore.some((re) => re.test(plainOf(item.fragment)))) {
      out.push(pageBreak());
      if (ml && ml.headerOn.test(plainOf(item.fragment))) out.push(headerLine(fm.header));
    }
    /* The schedule's figures: one row of the master's table. */
    if (ml && item.kind === "p" && ml.scheduleRow.test(plainOf(item.fragment))) {
      const prev = items[at - 1];
      if (!(prev?.kind === "p" && ml.scheduleRow.test(plainOf(prev.fragment)))) {
        let end = at;
        while (items[end]?.kind === "p" && ml.scheduleRow.test(plainAt(end))) end += 1;
        out.push(scheduleTable(items.slice(at, end) as Extract<FormalItem, { kind: "p" }>[], ml));
        out.push(new Paragraph({ spacing: { after: 0, ...single(bodyLine()) }, children: [] }));
      }
      continue;
    }
    if (item.kind === "table") continue;
    if (item.kind === "sign") {
      out.push(signTable(item.cols));
      /* Space after the row, as the page has it. */
      out.push(new Paragraph({ spacing: { after: 0, ...single(bodyLine()) }, children: [] }));
      continue;
    }
    const { cls, fragment } = item;
    const has = (name: string) => new RegExp(`(?:^|\\s)${name}(?:\\s|$)`).test(cls);

    /* The master centres the signing page's heading and the schedule's. */
    if (ml && ml.center.some((re) => re.test(plainOf(fragment)))) {
      out.push(
        new Paragraph({
          alignment: AlignmentType.CENTER,
          keepNext: true,
          spacing: { before: 0, after: /^SCHEDULE\s+\d+$/i.test(plainOf(fragment)) ? 0 : paraAfter(), ...single(bodyLine()) },
          children: runsFromHtml(fragment, { b: true }),
        }),
      );
      continue;
    }

    /* The title as it always was: centred, bold, two points larger. */
    if (has("doc-title")) {
      out.push(
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { after: S.TITLE_STYLE.after, ...single(S.TITLE_STYLE.line, LOOK.titlePt) },
          children: runsFromHtml(fragment, { size: titleSize(), b: true }),
        }),
      );
      continue;
    }

    if (has("doc-label")) {
      out.push(
        new Paragraph({
          ...body,
          alignment: AlignmentType.LEFT,
          keepNext: true,
          spacing: { ...body.spacing, before: headBefore() },
          children: runsFromHtml(fragment, { b: true }),
        }),
      );
      continue;
    }

    if (has("doc-section")) {
      const parts = splitNumbered(fragment) ?? (() => {
        const m = /^\s*(\d+\.)\s+([\s\S]*)$/.exec(fragment);
        return m ? { num: m[1], body: m[2] } : null;
      })();
      out.push(
        new Paragraph({
          alignment: AlignmentType.LEFT,
          keepNext: true,
          spacing: { before: headBefore(), after: ml ? paraAfter() : headAfter(), ...single(bodyLine()) },
          indent: parts ? { left: clauseIn, hanging: clauseIn } : undefined,
          tabStops: parts ? [{ type: TabStopType.LEFT, position: clauseIn }] : undefined,
          children: parts
            ? [
                run(`${parts.num}\t`, { b: true }),
                ...(item.id
                  ? [new Bookmark({ id: item.id, children: runsFromHtml(parts.body, { b: true, u: true }) })]
                  : runsFromHtml(parts.body, { b: true, u: true })),
              ]
            : runsFromHtml(fragment, { b: true }),
        }),
      );
      continue;
    }

    const parts = splitNumbered(fragment);
    if (parts && (has("doc-party") || has("doc-recital") || has("doc-clause") || has("doc-subclause"))) {
      const level = has("doc-subclause") ? (has("doc-level-3") ? 3 : has("doc-level-2") ? 2 : 1) : 0;
      const left = ml ? clauseIn + subIn * level : step * (level + 1);
      out.push(
        new Paragraph({
          ...body,
          indent: { left, hanging: ml && level ? subIn : clauseIn },
          tabStops: [{ type: TabStopType.LEFT, position: left }],
          children: [run(`${parts.num}\t`), ...runsFromHtml(parts.body)],
        }),
      );
      continue;
    }

    /* Stacked signature lines from a page saved before the side-by-side
       layout and not reopened since: kept as lines. */
    if (has("doc-sign")) {
      /* A line to sign on gets room above it to sign in. */
      const rule = Boolean(fm) && /^_{5,}$/.test(plainOf(fragment));
      /* The master: room to sign above "By:", a line's space between the lines. */
      const room = ml ? (/^By:/i.test(plainOf(fragment)) ? ml.sign.room : 0) : rule ? S.FORMAL.signRoom : 0;
      out.push(new Paragraph({ alignment: AlignmentType.LEFT, keepNext: true, spacing: { before: room, after: ml ? ml.sign.line : 0, ...single(bodyLine()) }, children: runsFromHtml(fragment, {}, S.SIGN.blank) }));
      const next = items[at + 1];
      /* After the last line of a block, a blank line before what follows. */
      if (fm && !(next?.kind === "p" && /(?:^|\s)doc-sign(?:\s|$)/.test(next.cls))) out.push(new Paragraph({ spacing: { before: 0, after: ml ? ml.sign.after : paraAfter(), ...single(bodyLine()) }, children: [] }));
      continue;
    }

    const children = runsFromHtml(fragment);
    if (!children.length) continue;
    out.push(new Paragraph({ ...body, indent: has("doc-cont") ? { left: clauseIn } : undefined, children }));
  }
  return out;
}

/* ── THE MASTER'S TABLES (the advisor agreement) ──────────────────────── */

/** A table laid out on the page (Table A, Schedule 1): header cells in the
 *  master's blue, a TOTAL row in grey, each cell's paragraphs as on screen. */
function pageTable(t: Extract<FormalItem, { kind: "table" }>, clauseIn: number, subIn: number): Table {
  void clauseIn;
  const rows = Array.from(t.html.matchAll(/<tr\b([^>]*)>([\s\S]*?)<\/tr>/gi)).map((r) => ({
    total: /doc-total/.test(r[1] ?? ""),
    cells: Array.from(r[2].matchAll(/<(th|td)\b[^>]*>([\s\S]*?)<\/\1>/gi)).map((c) => ({ head: c[1].toLowerCase() === "th", html: c[2] })),
  }));
  const n = Math.max(1, ...rows.map((r) => r.cells.length));
  const base = t.widths.length === n ? t.widths : Array.from({ length: n }, () => 1);
  const sum = base.reduce((a, b) => a + b, 0);
  const widths = base.map((w) => Math.round((w / sum) * textWidth()));
  const schedule = t.cls.includes("doc-schedule");
  const cellParas = (html: string, total: boolean, justify: boolean): Paragraph[] => {
    const ps = Array.from(html.matchAll(/<p\b([^>]*)>([\s\S]*?)<\/p>/gi));
    return ps.map((m, k) => {
      const pc = /class=["']([^"']*)["']/i.exec(m[1] ?? "")?.[1] ?? "";
      const last = k === ps.length - 1;
      const after = schedule ? 0 : last ? paraAfter() : paraAfter();
      const parts = splitNumbered(m[2]);
      if (parts && /doc-cell-sub/.test(pc)) {
        return new Paragraph({
          alignment: bodyAlign(),
          spacing: { before: 0, after, ...single(bodyLine()) },
          indent: { left: subIn, hanging: subIn },
          tabStops: [{ type: TabStopType.LEFT, position: subIn }],
          children: [run(`${parts.num}\t`), ...runsFromHtml(parts.body)],
        });
      }
      return new Paragraph({
        alignment: schedule || !justify || /doc-cell-ref/.test(pc) ? AlignmentType.LEFT : bodyAlign(),
        spacing: { before: 0, after, ...single(bodyLine()) },
        children: runsFromHtml(m[2], total ? { b: true } : {}),
      });
    });
  };
  return new Table({
    layout: TableLayoutType.FIXED,
    width: { size: textWidth(), type: WidthType.DXA },
    columnWidths: widths,
    rows: rows.map(
      (r) =>
        new TableRow({
          tableHeader: r.cells.every((c) => c.head),
          cantSplit: true,
          children: r.cells.map((c, k) =>
            c.head ? headCell(plainOf(c.html), widths[k]) : bodyCell(cellParas(c.html, r.total, k === r.cells.length - 1), widths[k], r.total ? MASTER_GREY : undefined),
          ),
        }),
    ),
  });
}

/** The master's orange "User Notes" box: its title in blue between two
 *  rules, the points numbered in white bold, the closing words beneath. */
function userBoxTable(html: string): Table {
  const none = { style: BorderStyle.NONE, size: 0, color: "FFFFFF" };
  const rule = { style: BorderStyle.SINGLE, size: 4, color: "7F6000", space: 6 };
  const paras: Paragraph[] = [];
  for (const m of html.matchAll(/<p\b([^>]*)>([\s\S]*?)<\/p>/gi)) {
    const pc = /class=["']([^"']*)["']/i.exec(m[1] ?? "")?.[1] ?? "";
    const text = m[2];
    if (/doc-userbox-title/.test(pc)) {
      paras.push(
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { before: 120, after: 280, ...single(bodyLine()) },
          indent: { left: 480, right: 480 },
          border: { top: rule, bottom: rule },
          children: [new TextRun({ text: plainOf(text), bold: true, color: "4472C4", font: LOOK.font, size: bodySize() })],
        }),
      );
      continue;
    }
    const parts = splitNumbered(text);
    const runsOf = (frag: string) => [new TextRun({ text: plainOf(frag), bold: true, color: "FFFFFF", font: LOOK.font, size: bodySize() })];
    paras.push(
      parts
        ? new Paragraph({
            alignment: AlignmentType.JUSTIFIED,
            spacing: { before: 0, after: 200, ...single(bodyLine()) },
            indent: { left: 840, hanging: 360 },
            tabStops: [{ type: TabStopType.LEFT, position: 840 }],
            children: [new TextRun({ text: `${parts.num}\t`, color: "FFFFFF", font: LOOK.font, size: bodySize() }), ...runsOf(parts.body)],
          })
        : new Paragraph({ alignment: AlignmentType.LEFT, spacing: { before: 60, after: 120, ...single(bodyLine()) }, indent: { left: 480 }, children: runsOf(text) }),
    );
  }
  return new Table({
    layout: TableLayoutType.FIXED,
    width: { size: textWidth(), type: WidthType.DXA },
    columnWidths: [textWidth()],
    borders: TableBorders.NONE,
    rows: [
      new TableRow({
        children: [
          new TableCell({
            width: { size: textWidth(), type: WidthType.DXA },
            borders: { top: none, bottom: none, left: none, right: none },
            shading: { type: ShadingType.CLEAR, fill: "FFC000", color: "auto" },
            margins: { top: 240, bottom: 360, left: 120, right: 480 },
            children: paras,
          }),
        ],
      }),
    ],
  });
}

const cellBorder = { style: BorderStyle.SINGLE, size: 4, color: "000000" };
const cellBorders = { top: cellBorder, bottom: cellBorder, left: cellBorder, right: cellBorder };

/** A header cell: white bold on the master's blue. */
const headCell = (t: string, width: number) =>
  new TableCell({
    width: { size: width, type: WidthType.DXA },
    borders: cellBorders,
    shading: { type: ShadingType.CLEAR, fill: MASTER_BLUE, color: "auto" },
    margins: { top: 0, bottom: 0, left: 108, right: 108 },
    children: [new Paragraph({ alignment: AlignmentType.LEFT, spacing: { before: 0, after: 0, ...single(bodyLine()) }, children: [new TextRun({ text: t, bold: true, color: "FFFFFF", font: LOOK.font, size: bodySize() })] })],
  });

const bodyCell = (children: Paragraph[], width: number, fill?: string) =>
  new TableCell({
    width: { size: width, type: WidthType.DXA },
    borders: cellBorders,
    shading: fill ? { type: ShadingType.CLEAR, fill, color: "auto" } : undefined,
    margins: { top: 0, bottom: 0, left: 108, right: 108 },
    children: children.length ? children : [new Paragraph({ children: [] })],
  });

const textWidth = () => S.FORMAL.page.width - S.FORMAL.page.margin.left - S.FORMAL.page.margin.right;

/**
 * Table A as the master sets it: Item | Key Term | Details, the header in
 * blue on every page. Each "(n) **Key Term:** details" line is a row; the
 * lettered lines and "(per Clause …)" under it go in its Details.
 */
function keyTermsTable(rows: FormalItem[], ml: MasterLayout, clauseIn: number, subIn: number): Table {
  void clauseIn;
  const [w1, w2] = ml.keyTable.widths;
  const w3 = textWidth() - w1 - w2;
  const cellPara = (children: TextRun[], extra: object = {}) =>
    new Paragraph({ alignment: bodyAlign(), spacing: { before: 0, after: paraAfter(), ...single(bodyLine()) }, children, ...extra });
  const built: { num: string; key: string; details: Paragraph[] }[] = [];
  for (const x of rows) {
    if (x.kind !== "p") continue;
    const parts = splitNumbered(x.fragment);
    const sub = /(?:^|\s)doc-level-[23](?:\s|$)/.test(x.cls);
    if (parts && !sub && /(?:^|\s)doc-subclause(?:\s|$)/.test(x.cls)) {
      const m = /^\s*<b>([\s\S]*?)<\/b>\s*:?\s*/.exec(parts.body);
      const key = m ? plainOf(m[1]).replace(/:\s*$/, "") : "";
      const rest = m ? parts.body.slice(m[0].length) : parts.body;
      const details = plainOf(rest) ? [cellPara(runsFromHtml(rest))] : [];
      built.push({ num: parts.num, key, details });
      continue;
    }
    const row = built[built.length - 1];
    if (!row) continue;
    if (parts) {
      row.details.push(
        cellPara([run(`${parts.num}\t`), ...runsFromHtml(parts.body)], {
          indent: { left: subIn, hanging: subIn },
          tabStops: [{ type: TabStopType.LEFT, position: subIn }],
        }),
      );
    } else if (plainOf(x.fragment)) {
      row.details.push(cellPara(runsFromHtml(x.fragment), { alignment: AlignmentType.LEFT }));
    }
  }
  const [h1, h2, h3] = ml.keyTable.head;
  return new Table({
    layout: TableLayoutType.FIXED,
    width: { size: textWidth(), type: WidthType.DXA },
    columnWidths: [w1, w2, w3],
    rows: [
      new TableRow({ tableHeader: true, cantSplit: true, children: [headCell(h1, w1), headCell(h2, w2), headCell(h3, w3)] }),
      ...built.map(
        (r) =>
          new TableRow({
            children: [
              bodyCell([cellPara([run(r.num)], { alignment: AlignmentType.LEFT })], w1),
              bodyCell([cellPara([run(r.key)], { alignment: AlignmentType.LEFT })], w2),
              bodyCell(r.details, w3),
            ],
          }),
      ),
    ],
  });
}

/**
 * Schedule 1's figures as the master's table: one column per label (Time
 * Period/Milestone, the number, the class, the exercise price), the values
 * beneath, and a grey TOTAL row with the number.
 */
function scheduleTable(lines: Extract<FormalItem, { kind: "p" }>[], ml: MasterLayout): Table {
  const cols = lines.map((x) => {
    const m = ml.scheduleRow.exec(plainOf(x.fragment));
    const label = m ? m[1] : "";
    /* The value: what follows the bold label. */
    const value = x.fragment.replace(/^\s*<b>[\s\S]*?<\/b>\s*:?\s*/, "");
    return { label, value };
  });
  /* The master's proportions: 2066 | 3540 | 1580 | 1834 of 9020. */
  const base = [2066, 3540, 1580, 1834].slice(0, cols.length);
  const sum = base.reduce((a, b) => a + b, 0);
  const widths = base.map((w) => Math.round((w / sum) * textWidth()));
  const para = (children: TextRun[]) => new Paragraph({ alignment: AlignmentType.LEFT, spacing: { before: 0, after: 0, ...single(bodyLine()) }, children });
  const isNumber = (label: string) => /^No\./.test(label);
  return new Table({
    layout: TableLayoutType.FIXED,
    width: { size: textWidth(), type: WidthType.DXA },
    columnWidths: widths,
    rows: [
      new TableRow({ tableHeader: true, cantSplit: true, children: cols.map((c, k) => headCell(c.label.replace(" / ", "/ "), widths[k])) }),
      new TableRow({ cantSplit: true, children: cols.map((c, k) => bodyCell([para(runsFromHtml(c.value))], widths[k])) }),
      new TableRow({
        cantSplit: true,
        children: cols.map((c, k) => bodyCell([para(k === 0 ? [run("TOTAL", { b: true })] : isNumber(c.label) ? runsFromHtml(c.value, { b: true }) : [])], widths[k], MASTER_GREY)),
      }),
    ],
  });
}


/** The page's look, checked: a known face, sizes and gaps within reason. */
function pageLook(raw: Partial<DocumentLook> | undefined): DocumentLook {
  if (!raw || typeof raw !== "object") return DEFAULT_LOOK;
  const n = (v: unknown, lo: number, hi: number, d: number) =>
    typeof v === "number" && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d;
  return {
    font: (KNOWN_FONTS as readonly string[]).includes(String(raw.font)) ? String(raw.font) : DEFAULT_LOOK.font,
    sizePt: n(raw.sizePt, 8, 16, DEFAULT_LOOK.sizePt),
    titlePt: n(raw.titlePt, 8, 16, DEFAULT_LOOK.titlePt),
    justify: typeof raw.justify === "boolean" ? raw.justify : DEFAULT_LOOK.justify,
    lineSpacing: n(raw.lineSpacing, 1, 2, DEFAULT_LOOK.lineSpacing),
    spaceAfterPt: n(raw.spaceAfterPt, 0, 24, DEFAULT_LOOK.spaceAfterPt),
    headingBeforePt: n(raw.headingBeforePt, 0, 36, DEFAULT_LOOK.headingBeforePt),
    headingAfterPt: n(raw.headingAfterPt, 0, 36, DEFAULT_LOOK.headingAfterPt),
    layout: raw.layout === "formal" ? "formal" : "letter",
    source: "default",
  };
}

function safeName(s: string): string {
  return (
    s
      .replace(/[^\w\s-]/g, "")
      .trim()
      .replace(/\s+/g, "-")
      .slice(0, 60) || "draft"
  );
}

export async function POST(req: NextRequest) {
  const me = isSupabaseConfigured() ? await getUser() : null;
  if (isSupabaseConfigured() && !me) {
    return Response.json({ error: "Please sign in again." }, { status: 401 });
  }

  let body: {
    text?: string;
    html?: string;
    title?: string;
    fileName?: string;
    includeNotes?: boolean;
    docTypeSlug?: string;
    /** The saved draft being downloaded, for the Slack line (059). */
    draftId?: string;
    /** "formal": the firm's contract layout (0049), as the NDA's page sets it. */
    layout?: string;
    /** The look the page was set in — used only where the playbook cannot be
     *  read here, so the file still matches the screen. */
    look?: Partial<DocumentLook>;
  };
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Malformed request body." }, { status: 400 });
  }

  const text = (body.text ?? "").trim();
  if (!text) return Response.json({ error: "There is nothing to export." }, { status: 400 });

  /* The face and size come from the live playbook for this document type
     (firm-wide first, then the type's own — documentLook reads the type's
     text first so a type may set its own). Missing playbook, or 044 not run:
     the default. Never a reason to refuse the download. */
  /* The page's own look when it sends one — it was read from the same
     playbook when the page opened, and the file must match the screen the
     person is looking at. Otherwise the playbook, read here. */
  LOOK = pageLook(body.look);
  if (!body.look && isSupabaseConfigured()) {
    try {
      const supabase = await createClient();
      const slug = typeof body.docTypeSlug === "string" && /^[a-z0-9_-]{1,64}$/.test(body.docTypeSlug) ? body.docTypeSlug : "*";
      const { data } = await supabase.rpc("playbook_for", { p_slug: slug });
      const rows = ((data ?? []) as { scope: string; text: string }[]);
      LOOK = documentLook(
        lookTexts(
          slug,
          rows.filter((r) => r.scope !== "*").map((r) => r.text),
          rows.filter((r) => r.scope === "*").map((r) => r.text),
        ),
      );
    } catch {
      /* default look */
    }
  }

  /* The layout is the playbook's (`layout: formal`); the page says which it
     used, which only matters where the playbook could not be read. */
  const docSlug = typeof body.docTypeSlug === "string" && /^[a-z0-9_-]{1,64}$/.test(body.docTypeSlug) ? body.docTypeSlug : "";
  /* No page look and no playbook to read (local, or Supabase down): the
     type's master look still applies. */
  if (!body.look && !isSupabaseConfigured() && docSlug) LOOK = documentLook(lookTexts(docSlug, [], []));
  const formal = LOOK.layout === "formal" || body.layout === "formal";
  const fm = formal ? FRONT_MATTER[docSlug] : undefined;
  const html = (body.html ?? "").trim();
  let children: (Paragraph | Table)[];
  const marks: { bodyAt?: number } = {};

  if (formal) {
    /* The page's HTML, or — sent only the text — the same HTML built from
       it, so there is one road to Word for this layout. */
    children = formalFromHtml(html || blocksToPageHtml(parseDraft(splitNotes(text).body)), fm, marks);
  } else if (html) {
    /* The screen, verbatim — notes and the end line included, because they
       are on the screen. The lawyer decides what to delete before sending, and
       does it in the one place they are already looking. */
    children = paragraphsFromHtml(html);
  } else {
    // No HTML: the older callers, which still choose whether notes travel.
    const { body: documentBody, notes } = splitNotes(text);
    children = paragraphsFromText(documentBody);
    if (body.includeNotes && notes) {
      children.push(
        new Paragraph({
          spacing: { before: S.NOTES_TITLE.before, after: S.NOTES_TITLE.after },
          children: [run("Drafter's notes", { b: true, size: S.NOTES_TITLE.size, color: S.HEAD, font: S.HEAD_FONT })],
        }),
        ...paragraphsFromText(notes),
      );
    }
  }

  /* A master laid out its own way (the advisor agreement): the cover and
     contents unnumbered, then the agreement numbered from 1 in black, with
     no running header ("Private & Confidential" is on the cover and the
     signing page, as lines). */
  const ml = fm?.master;
  /* The master rules a border round every page, 24.5pt in from its edge. */
  const pageEdge = { style: BorderStyle.SINGLE, size: 8, color: "000000", space: 24 };
  const formalPage = {
    size: { width: S.FORMAL.page.width, height: S.FORMAL.page.height },
    margin: { ...S.FORMAL.page.margin, footer: S.FORMAL.footer.distance },
    borders: {
      pageBorders: { display: PageBorderDisplay.ALL_PAGES, offsetFrom: PageBorderOffsetFrom.PAGE },
      pageBorderTop: pageEdge,
      pageBorderRight: pageEdge,
      pageBorderBottom: pageEdge,
      pageBorderLeft: pageEdge,
    },
  };
  const masterSections =
    ml && marks.bodyAt !== undefined
      ? [
          /* The trailing page break of the contents: the next section starts a new page anyway. */
          { properties: { page: formalPage }, children: children.slice(0, marks.bodyAt - 1) },
          {
            properties: { page: { ...formalPage, pageNumbers: { start: 1 } } },
            footers: {
              default: new Footer({
                children: [
                  new Paragraph({
                    alignment: AlignmentType.CENTER,
                    spacing: { before: 0, after: 0 },
                    children: [new TextRun({ children: [PageNumber.CURRENT], font: LOOK.font, size: bodySize(), color: "000000" })],
                  }),
                ],
              }),
            },
            children: children.slice(marks.bodyAt),
          },
        ]
      : undefined;

  const doc = new Document({
    /* The master's contents give each heading's page (PAGEREF): Word asks
       to update them on opening, so the numbers are Word's own. */
    ...(ml && marks.bodyAt !== undefined ? { features: { updateFields: true } } : {}),
    styles: {
      default: {
        document: {
          run: { font: LOOK.font, size: bodySize(), color: S.INK },
          /* keepLines: a paragraph is never split across two pages, which
             is how the screen paginates (DocumentEditor moves a whole
             paragraph to the next page). Without it Word broke pages in
             different places and the download read differently. */
          paragraph: { alignment: bodyAlign(), keepLines: true, spacing: { after: paraAfter(), ...single(bodyLine()) } },
        },
      },
      /* The footer's own style, so the page numbers Word fills in take the
         footer's size and colour rather than the body's. */
      paragraphStyles: [
        {
          id: "FdFooter",
          name: "FD Footer",
          basedOn: "Normal",
          run: formal
            ? { font: LOOK.font, size: S.FORMAL.footer.size, color: S.FORMAL.footer.color }
            : { font: S.FOOTER.font, size: S.FOOTER.size, color: S.END_NOTE },
          paragraph: { alignment: AlignmentType.CENTER, spacing: { before: 0, after: 0 } },
        },
      ],
    },
    sections: masterSections ?? [
      {
        properties: {
          page: formal
            ? { size: { width: S.FORMAL.page.width, height: S.FORMAL.page.height }, margin: { ...S.FORMAL.page.margin, footer: S.FORMAL.footer.distance } }
            : { size: { width: S.PAGE.width, height: S.PAGE.height }, margin: { ...S.PAGE.margin, footer: S.FOOTER.distance } },
        },
        /* "Page 2 of 6", centred, small and grey, as .wd-ftr sets it at the
           foot of every page on screen. Word fills the numbers in itself. */
        ...(fm
          ? {
              headers: {
                default: new Header({
                  children: [
                    new Paragraph({
                      alignment: AlignmentType.RIGHT,
                      spacing: { before: 0, after: 0 },
                      children: [new TextRun({ text: fm.header, bold: true, font: LOOK.font, size: bodySize() })],
                    }),
                  ],
                }),
              },
            }
          : {}),
        footers: {
          default: new Footer({
            children: [
              new Paragraph({
                style: "FdFooter",
                alignment: AlignmentType.CENTER,
                spacing: { before: 0, after: 0 },
                children: [
                  fm
                    ? new TextRun({ children: [PageNumber.CURRENT], font: LOOK.font, size: bodySize() })
                    : formal
                    ? new TextRun({ children: ["Page ", PageNumber.CURRENT, " of ", PageNumber.TOTAL_PAGES], font: LOOK.font, size: S.FORMAL.footer.size, color: S.FORMAL.footer.color })
                    : new TextRun({ children: ["Page ", PageNumber.CURRENT, " of ", PageNumber.TOTAL_PAGES], font: S.FOOTER.font, size: S.FOOTER.size, color: S.END_NOTE }),
                ],
              }),
            ],
          }),
        },
        children,
      },
    ],
  });

  const buffer = await Packer.toBuffer(doc);

  /* ── SLACK HEARS ABOUT THE DOWNLOAD (059) ─────────────────────────────
     Announced from here, on the server, for the exact draft downloaded.
     It used to hang off an analytics event the browser sent after the file
     arrived — which an ad blocker, a closed tab or a flaky network could
     stop — and the database then had to guess which draft it was. Best
     effort: the file goes out whatever Slack does. Before 059 the RPC does
     not exist and the old trigger still announces, so nothing is lost.
     The team's own test accounts are not announced (lib/quiet.ts). */
  if (isSupabaseConfigured() && !isQuietAccount(me?.email) && !isTeamRequest(req)) {
    try {
      const supabase = await createClient();
      const draftId =
        typeof body.draftId === "string" && /^[0-9a-f-]{36}$/i.test(body.draftId) ? body.draftId : null;
      const slug =
        typeof body.docTypeSlug === "string" && /^[a-z0-9_-]{1,64}$/.test(body.docTypeSlug) ? body.docTypeSlug : null;
      const { error } = await supabase.rpc("announce_draft_download", { p_draft: draftId, p_slug: slug });
      if (error && !/announce_draft_download|does not exist|schema cache/i.test(error.message)) {
        console.error("[export] could not announce the download:", error.message);
      }
    } catch (err) {
      console.error("[export] could not announce the download:", err);
    }
  }
  const date = new Date().toISOString().slice(0, 10);
  const requestedName = body.fileName?.replace(/\.docx$/i, "");
  const filename = requestedName
    ? `${safeName(requestedName)}.docx`
    : `${safeName(body.title ?? "draft")}-${date}.docx`;

  return new Response(new Uint8Array(buffer), {
    headers: {
      "content-type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "content-disposition": `attachment; filename="${filename}"`,
      "cache-control": "no-store",
    },
  });
}
