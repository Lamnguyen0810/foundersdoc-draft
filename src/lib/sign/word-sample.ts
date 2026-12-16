import "server-only";
import { AlignmentType, Document, Footer, Header, Packer, Paragraph, TextRun } from "docx";

/** 0405: a made-up Word file (Acme sample, a header and a footer) for the admin page's Test button. */
export async function sampleDocx(): Promise<Uint8Array> {
  const doc = new Document({
    sections: [
      {
        headers: { default: new Header({ children: [new Paragraph({ alignment: AlignmentType.RIGHT, children: [new TextRun({ text: "ACME SAMPLE PTE. LTD. · TEST", bold: true, font: "Arial", size: 18 })] })] }) },
        footers: { default: new Footer({ children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: "Test document · not for signing", font: "Arial", size: 16 })] })] }) },
        children: [
          new Paragraph({ children: [new TextRun({ text: "Test agreement", bold: true, font: "Georgia", size: 36 })] }),
          new Paragraph({ children: [new TextRun({ text: "This made-up document checks that FD Sign keeps Word layouts exactly: fonts, spacing, headers and footers.", font: "Arial", size: 22 })] }),
        ],
      },
    ],
  });
  return new Uint8Array(await Packer.toBuffer(doc));
}
