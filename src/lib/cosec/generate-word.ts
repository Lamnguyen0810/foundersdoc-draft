import { AlignmentType, BorderStyle, Document, Footer, PageNumber, Packer, Paragraph, Table, TableCell, TableRow, TextRun, WidthType, type ITableCellBorders } from "docx";
import type { Block, GenDoc } from "./generate";

/**
 * The Word file for a generated document (0424). One font and size, single spacing, no space before or
 * after paragraphs (the team's house rule for what we send out), with blank lines between parts. Runs in
 * the browser: the page already holds the client's file, so nothing new is sent to the server.
 */

const FONT = "Arial";
const SIZE = 22; // half-points: 11 pt
const SMALL = 18; // 9 pt
const CONTENT = 9026; // A4 width less 2.54 cm margins, in twips

const run = (text: string, o: { bold?: boolean; size?: number; caps?: boolean } = {}) => new TextRun({ text, bold: o.bold, size: o.size ?? SIZE, font: FONT, allCaps: o.caps });
const para = (children: TextRun[], o: { center?: boolean; left?: boolean; indent?: number; hanging?: number; keep?: boolean } = {}) =>
  new Paragraph({ children, alignment: o.center ? AlignmentType.CENTER : o.left ? AlignmentType.LEFT : AlignmentType.JUSTIFIED, spacing: { before: 0, after: 0, line: 240 }, indent: o.indent ? { left: o.indent, hanging: o.hanging } : undefined, keepNext: o.keep });
const blank = (keep = false) => para([run("")], { keep });
/** A paragraph whose text may hold line breaks. */
const lines = (text: string, o: { bold?: boolean; size?: number; center?: boolean; keep?: boolean } = {}) => {
  const parts = text.split("\n");
  return para(
    parts.flatMap((t, i) => (i ? [new TextRun({ break: 1, text: t, bold: o.bold, size: o.size ?? SIZE, font: FONT })] : [run(t, o)])),
    /* a line to fill in by hand would stretch the words of a justified line apart */
    { center: o.center, left: parts.length > 1 || /_{8}/.test(text), keep: o.keep },
  );
};

const NONE = { style: BorderStyle.NONE, size: 0, color: "FFFFFF" };
const NO_BORDERS: ITableCellBorders = { top: NONE, bottom: NONE, left: NONE, right: NONE };
const LINE = { style: BorderStyle.SINGLE, size: 4, color: "808080" };
const BORDERS: ITableCellBorders = { top: LINE, bottom: LINE, left: LINE, right: LINE };

const cell = (children: Paragraph[], width: number, borders = NO_BORDERS) => new TableCell({ children: children.length ? children : [blank()], width: { size: width, type: WidthType.DXA }, borders, margins: { top: 40, bottom: 40, left: 80, right: 80 } });

function header(doc: GenDoc): Paragraph[] {
  const c = doc.company;
  return [
    para([run(c.name, { bold: true, caps: true })], { center: true }),
    ...(c.uen ? [para([run(`Company Registration No. ${c.uen}`)], { center: true })] : []),
    para([run("Incorporated in the Republic of Singapore")], { center: true }),
    para([run('(the "Company")')], { center: true }),
    ...(c.extra ?? []).map((x) => para([run(x)], { center: true })),
    new Paragraph({ children: [], border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: "000000", space: 1 } }, spacing: { before: 0, after: 0 } }),
    blank(),
  ];
}

const ROMAN = ["i", "ii", "iii", "iv", "v", "vi", "vii", "viii", "ix", "x", "xi", "xii"];

/** `next`: the block after this one. A line just before the signatures ("By Order of the Board", "Yours
 *  faithfully,") stays on the same page as them. */
function block(b: Block, next?: Block): (Paragraph | Table)[] {
  switch (b.t) {
    case "title":
      return [para([run(b.text, { bold: true })], { center: true }), blank()];
    case "h":
      return [para([run(b.text, { bold: true })], { keep: true }), blank()];
    case "p":
      return [lines(b.text, { bold: b.bold, size: b.small ? SMALL : SIZE, center: b.center, keep: next?.t === "sign" }), blank(next?.t === "sign")];
    case "res": {
      const head = b.title ? [para([run(b.n ? `${b.n}.\t` : "", { bold: true }), run(b.title.toUpperCase(), { bold: true })], { indent: b.n ? 567 : 0, hanging: b.n ? 567 : 0, keep: true })] : [];
      return [...head, ...b.text.flatMap((t) => [para([run(t)], { indent: b.n ? 567 : 0, left: /_{8}/.test(t) }), blank()])];
    }
    case "items":
      return b.items.flatMap((t, i) => [para([run(`(${ROMAN[i] ?? i + 1})\t`), run(t)], { indent: 567, hanging: 567, left: /_{8}/.test(t) }), blank()]);
    case "lines": {
      const w = [3200, CONTENT - 3200];
      return [
        new Table({
          width: { size: CONTENT, type: WidthType.DXA },
          columnWidths: w,
          rows: b.rows.map(([k, v]) => new TableRow({ children: [cell([para([run(k)], { left: true })], w[0]), cell([para([run(`: ${v}`)], { left: true })], w[1])] })),
        }),
        blank(),
      ];
    }
    case "table": {
      const each = Math.floor(CONTENT / b.columns.length);
      const w = b.columns.map(() => each);
      const small = b.columns.length > 4;
      return [
        new Table({
          width: { size: CONTENT, type: WidthType.DXA },
          columnWidths: w,
          rows: [
            new TableRow({ tableHeader: true, children: b.columns.map((h, i) => cell([para([run(h, { bold: true, size: small ? SMALL : SIZE })], { left: true })], w[i], BORDERS)) }),
            ...b.rows.map((r) => new TableRow({ children: r.map((x, i) => cell([para([run(x, { size: small ? SMALL : SIZE })], { left: true })], w[i], BORDERS)) })),
          ],
        }),
        blank(),
      ];
    }
    case "sign": {
      const w = [CONTENT / 2, CONTENT / 2];
      const one = (s?: { name: string; cap: string }) => (s ? [blank(true), blank(true), para([run("______________________________")], { left: true, keep: true }), para([run(s.name, { bold: true })], { left: true, keep: true }), para([run(s.cap)], { left: true })] : [blank()]);
      const rows: TableRow[] = [];
      for (let i = 0; i < b.signers.length; i += 2) rows.push(new TableRow({ cantSplit: true, children: [cell(one(b.signers[i]), w[0]), cell(one(b.signers[i + 1]), w[1])] }));
      return [new Table({ width: { size: CONTENT, type: WidthType.DXA }, columnWidths: w, rows }), blank(), ...(b.date ? [para([run("Dated: ______________________")]), blank()] : [])];
    }
  }
}

export function toDocx(doc: GenDoc): Document {
  return new Document({
    creator: "Founders Doc",
    title: doc.title,
    styles: { default: { document: { run: { font: FONT, size: SIZE } } } },
    sections: doc.pages.map((p) => ({
      properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 1440, bottom: 1440, left: 1440, right: 1440 } } },
      footers: { default: new Footer({ children: [new Paragraph({ alignment: AlignmentType.RIGHT, children: [new TextRun({ children: ["Page ", PageNumber.CURRENT, " of ", PageNumber.TOTAL_PAGES], size: SMALL, font: FONT })] })] }) },
      children: [...(p.header === "none" ? [] : header(doc)), ...p.blocks.flatMap((b, i) => block(b, p.blocks[i + 1]))],
    })),
  });
}

export const docxBlob = (doc: GenDoc) => Packer.toBlob(toDocx(doc));
export const docxBuffer = (doc: GenDoc) => Packer.toBuffer(toDocx(doc));
