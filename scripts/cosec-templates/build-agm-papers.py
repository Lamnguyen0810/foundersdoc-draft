"""Builds private/cosec-templates/agm-papers.docx (0426).

The AGM papers precedent: the secretary provider's AGM papers (annual return declaration, directors'
resolutions, consent to shorter notice, notice of AGM, minutes), as one Word file laid out exactly as the
provider's own: company block in the page header, Verdana 8 pt text, the blue rule, dotted signature lines
in two columns, "Page X of Y" in the footer.

The wording is the precedent's, word for word (Rachel, 22 Dec 2026: only the wording for each case changes),
so its own slips ("ofthe", "profitsof", "number of its member"…) are kept as they are.

Every case-specific word is a docxtemplater tag ({COMPANY}, {#dirRows}…). lib/cosec/precedents.ts fills the
tags and nothing else, so the Word file the team downloads is this file with only those words changed.

No client data here: the template holds tags only. Run:  python3 scripts/cosec-templates/build-agm-papers.py
(needs python-docx). Then run the cosec tests, which open the template and check every tag.
"""
from pathlib import Path

from docx import Document
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_BREAK
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Inches, Pt

OUT = Path(__file__).resolve().parents[2] / "private" / "cosec-templates" / "agm-papers.docx"

BODY = "Verdana"
SIZE = Pt(8)
DOTS = "." * 62

doc = Document()
st = doc.styles["Normal"]
st.font.name = BODY
st.font.size = SIZE
st.element.rPr.rFonts.set(qn("w:eastAsia"), BODY)
st.paragraph_format.space_before = Pt(0)
st.paragraph_format.space_after = Pt(0)
st.paragraph_format.line_spacing = 1.0


def run(p, text, bold=False, italic=False, underline=False, font=BODY, size=SIZE):
    r = p.add_run(text)
    r.bold, r.italic, r.underline = bold, italic, underline
    r.font.name = font
    r.font.size = size
    r._element.rPr.rFonts.set(qn("w:eastAsia"), font)
    return r


def para(text="", bold=False, after=6, before=0, left=0.0, hanging=None, justify=True, keep=False, container=None):
    p = (container or doc).add_paragraph()
    f = p.paragraph_format
    f.space_after, f.space_before = Pt(after), Pt(before)
    if left:
        f.left_indent = Inches(left)
    if hanging is not None:
        f.first_line_indent = Inches(-hanging)
    if justify:
        p.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
    f.keep_with_next = keep
    if text:
        run(p, text, bold=bold)
    return p


def border_bottom(p, color="95B3D7", size="4"):
    pPr = p._p.get_or_add_pPr()
    b = OxmlElement("w:pBdr")
    e = OxmlElement("w:bottom")
    for k, v in (("w:val", "single"), ("w:sz", size), ("w:space", "1"), ("w:color", color)):
        e.set(qn(k), v)
    b.append(e)
    pPr.append(b)


def field(p, code):
    f = OxmlElement("w:fldSimple")
    f.set(qn("w:instr"), code)
    rr = OxmlElement("w:r")
    rpr = OxmlElement("w:rPr")
    rpr.append(OxmlElement("w:b"))
    fonts = OxmlElement("w:rFonts")
    fonts.set(qn("w:ascii"), "Calibri")
    fonts.set(qn("w:hAnsi"), "Calibri")
    rpr.append(fonts)
    sz = OxmlElement("w:sz")
    sz.set(qn("w:val"), "22")
    rpr.append(sz)
    rr.append(rpr)
    t = OxmlElement("w:t")
    t.text = "1"
    rr.append(t)
    f.append(rr)
    p._p.append(f)


sec = doc.sections[0]
sec.page_width, sec.page_height = Inches(8.27), Inches(11.69)
sec.left_margin, sec.right_margin = Inches(1.36), Inches(1.38)
sec.top_margin, sec.bottom_margin = Inches(1.9), Inches(1.45)
sec.header_distance, sec.footer_distance = Inches(1.15), Inches(1.3)

h = sec.header
hp = h.paragraphs[0]
hp.paragraph_format.space_after = Pt(2)
run(hp, "{COMPANY}", bold=True)
for text, font, size in (("UEN: {UEN}", BODY, SIZE), ("{ADDRESS}", "Calibri", Pt(9.5))):
    p = h.add_paragraph()
    p.paragraph_format.space_after = Pt(2)
    run(p, text, font=font, size=size)
p = h.add_paragraph()
p.paragraph_format.space_after = Pt(1)
run(p, "FINANCIAL YEAR END: ", font="Calibri", size=Pt(9.5))
run(p, "{FYE}", bold=True, font="Calibri", size=Pt(9.5))
border_bottom(p)

fp = sec.footer.paragraphs[0]
fp.alignment = WD_ALIGN_PARAGRAPH.RIGHT
run(fp, "Page ", font="Calibri", size=Pt(11))
field(fp, "PAGE")
run(fp, " of ", font="Calibri", size=Pt(11))
field(fp, "NUMPAGES")


def title(text):
    para(text, bold=True, after=10, justify=False, keep=True)


def heading(text):
    para(text, bold=True, before=4, after=8, justify=False, keep=True)


def body(text, after=8):
    para(text, left=0.17, after=after)


def lead_lines(lines, intro):
    para("Date:", bold=True, before=20, after=14, justify=False, keep=True)
    for line in lines:
        para(line, bold=True, after=0, justify=False, keep=True)
    para(intro, bold=True, after=0, justify=False, keep=True)
    para("", after=24)


def sig_table(loop, left, right):
    """One table row, repeated by docxtemplater for every pair of signers ({#loop} … {/loop})."""
    t = doc.add_table(rows=1, cols=2)
    t.alignment = WD_TABLE_ALIGNMENT.LEFT
    t.autofit = False
    row = t.rows[0]
    row._tr.get_or_add_trPr().append(OxmlElement("w:cantSplit"))
    for j, (cell, lines) in enumerate(zip(row.cells, (left, right))):
        t.columns[j].width = Inches(3.3 if j == 0 else 2.45)
        cell.width = Inches(3.3 if j == 0 else 2.45)
        cell.paragraphs[0]._p.getparent().remove(cell.paragraphs[0]._p)
        for k, (text, before, after) in enumerate(lines):
            p = cell.add_paragraph()
            p.paragraph_format.space_before = Pt(before)
            p.paragraph_format.space_after = Pt(after)
            run(p, text)
    return t


def director_signatures():
    """{lDots}/{rDots} are the dotted line or nothing (an odd number of directors leaves the last right cell empty)."""
    sig_table(
        "dirRows",
        [("{#dirRows}{lDots}", 30, 0), ("{l}", 0, 0), ("{lCap}", 0, 16)],
        [("{rDots}", 30, 0), ("{r}", 0, 0), ("{rCap}{/dirRows}", 0, 16)],
    )


def holder_signatures():
    """Three lines under the dots: a company signs as 'Corporate Shareholder / Representative' over its name
    (after a blank line, as in the precedent); a person's name is over 'Shareholder'."""
    sig_table(
        "holderRows",
        [("{#holderRows}{lDots}", 30, 0), ("{l1}", 0, 0), ("{l2}", 0, 0), ("{l3}", 0, 14)],
        [("{rDots}", 30, 0), ("{r1}", 0, 0), ("{r2}", 0, 0), ("{r3}{/holderRows}", 0, 14)],
    )


def new_page():
    p = doc.add_paragraph()
    p.add_run().add_break(WD_BREAK.PAGE)


# 1. Annual return declaration
title("PRIVATE COMPANY - ANNUAL RETURN DECLARATION")
para("I/We, the Director(s) of the above mentioned Company, hereby declare that: -", after=10)
items = [
    [("The information in this annual return lodged with ACRA is up to date, accurate, complete and prepared in accordance with the Companies Act;", 0)],
    [("The company is a ", 0), ("private company", 3), (" and the number of its member is not more than 50;", 0)],
    [("The accounting and other business records required to be kept by the Company in accordance with section 199 of the Companies Act have been so kept;", 0)],
    [("An ", 0), ("{audLower} financial statements", 3), (" made up to the date stated in this return which comply with the requirements of the Companies Act have been laid before the above named Company at its Annual General Meeting held on{agmHeldOn};", 0)],
    [("Solvent Company.", 3), (" As at the date that the financial statement for the financial year ended ", 0), ("{fyeText}", 1), (" has been made up, the Company is able to meet its liabilities as and when they fall due; and", 0)],
    [("I/We have made an inspection of the share register and confirm that transfers have not taken place / have been registered since the date of the last Annual Return.", 0)],
]
# The numbered declarations sit in a borderless table: a 0.24" gap, the number, then the text at 0.66", as in the precedent.
# (A table rather than a hanging indent with a tab, so the dashboard's preview draws it exactly as Word does.)
decl = doc.add_table(rows=0, cols=3)
decl.autofit = False
tblPr = decl._tbl.tblPr
mar = OxmlElement("w:tblCellMar")
for side in ("left", "right", "top", "bottom"):
    e = OxmlElement(f"w:{side}")
    e.set(qn("w:w"), "0")
    e.set(qn("w:type"), "dxa")
    mar.append(e)
tblPr.append(mar)
for n, parts in zip(["(i)", "(ii)", "(iii)", "(iv)", "(v)", "(vi)"], items):
    row = decl.add_row()
    for j, w in enumerate((0.24, 0.42, 4.84)):
        decl.columns[j].width = Inches(w)
        row.cells[j].width = Inches(w)
    a, b = row.cells[1].paragraphs[0], row.cells[2].paragraphs[0]
    run(a, n)
    b.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
    b.paragraph_format.space_after = Pt(11)
    for text, style in parts:
        run(b, text, bold=bool(style & 1), italic=bool(style & 2))
lead_lines([], "Signed by Director(s) of the Company:")
director_signatures()

# 2. Directors' resolutions
new_page()
title("DIRECTORS’ RESOLUTIONS IN WRITING PURSUANT TO THE ARTICLES OF ASSOCIATION OF THE COMPANY")
heading("1. Approval of {audTitle} Financial Statements")
body("It was resolved that the {audTitle} Financial Statements for the financial year, together with the Reports of the Directors and Statement of Director be and are hereby approved for submission to the Annual General Meeting of the Company.")
body("It was further resolved that the Director(s) of the Company be authorized to sign the Director’s Report and the Statement of Directors.")
heading("2. Dividend Distribution")
body("It was resolved that a dividend distribution of S$ {dividend} out of the unappropriated profits ofthe Company be recommended to the Member(s) of the Company.")
para("{#audited}", after=0, justify=False)
heading("3. Re-appointment of Auditor")
body("It was resolved that the current Auditors, {AUDITOR} having expressed their willingness to be reappointed as the Company’s Auditors, be recommended to the Members of the Company for reappointment as the Company’s Auditors.")
para("{/audited}", after=0, justify=False)
heading("{nAgmD}. Annual General Meeting")
body("It was resolved that the Annual General Meeting of the Company be convened and held on {agmOn}.")
lead_lines([], "Signed by Director(s) of the Company:")
director_signatures()

# 3. Consent to shorter notice
new_page()
title("CONSENT TO SHORTER NOTICE TO ANNUAL GENERAL MEETING")
para("I/We, the undersigned, being the Holder(s) of all the issued share capital of the Company, and having a right to attend and vote in the Annual General Meeting of the Company, hereby consent to the convening of an Annual General Meeting of the Company be held on this day notwithstanding that less than 14 days’ notice thereof has been given.", after=10, before=6)
lead_lines([], "Signed by Shareholder(s) of the Company:")
holder_signatures()

# 4. Notice of AGM
new_page()
title("NOTICE OF ANNUAL GENERAL MEETING OF THE COMPANY")
para("Notice is hereby given that the Annual General Meeting of the Members of the Company be held as follows:", after=10)
para("Date: {noticeDate}", after=10, justify=False)
para("Time:   {time}", after=10, justify=False)
v = para("Venue: {VENUE}", after=12, justify=False)
border_bottom(v, color="A6A6A6", size="4")
para("Agenda:", bold=True, after=8, justify=False)
heading("1. Adoption of {audTitle} Financial Statements")
body("To receive, approve and adopt the {audLower} financial statements for the financial year, together with the Reports of the Director(s) and the Statement of Director(s).")
heading("2. Directors’ Fees and Other Remuneration")
body("To consider and approve the Directors’ fees and other remuneration, if any.")
heading("3. Dividend Distribution")
body("To consider and approve dividend distribution out of the unappropriated profits of the Company.")
para("{#audited}", after=0, justify=False)
heading("4. Re-appointment of Auditor")
body("To consider and approve the re-appointment the Company’s Auditors.")
para("{/audited}", after=0, justify=False)
heading("{nRe}. Re-Election of Board of Directors")
body("To consider and approve the existing Director(s) of the Company, having retired pursuant to the Company’s Articles of Association and who have offered themselves for re-election, be and hereby re-elected as Director(s) of the Company.")
heading("{nAob}. Any Other Business")
body("To consider and transact any other business which may be brought forward at the meeting.")
lead_lines(["By Order of the Board,"], "Signed by Director(s) of the Company:")
director_signatures()

# 5. Minutes
new_page()
title("MINUTES AND RESOLUTIONS OF THE ANNUAL GENERAL MEETING OF THE COMPANY")
p = para(after=8)
run(p, "{CHAIR}", underline=True)
run(p, " was appointed as Chairperson of the Meeting. The meeting was called to order at ")
run(p, "{time}", underline=True)
run(p, " by the Chairperson of the Meeting.")
heading("1. Adoption of {audTitle} Financial Statements")
body("It was resolved to receive, approve and adopt the {audLower} financial statements for the financial year together with the Reports of the Director(s) and the Statement of Director(s).")
heading("2. Directors’ Fees and Other Remuneration")
body("It was resolved to approve the Directors’ fees and other remuneration, if any.")
heading("3. Dividend Distribution")
body("It was resolved to approve a dividend distribution of S$ {dividend} out of the unappropriated profitsof the Company be recommended to the Member(s) of the Company.")
para("{#audited}", after=0, justify=False)
heading("4. Re-appointment of Auditor")
body("It was resolved that the current Auditors, {AUDITOR} having expressed their willingness to be reappointed as the Company’s Auditors, be reappointment as the Company’s Auditors.")
para("{/audited}", after=0, justify=False)
heading("{nRe}. Re-Election of Board of Directors")
body("It was resolved to approve that the existing Director(s) of the Company as at{reelectAsAt}, having retired pursuant to the Company’s Articles of Association and who have offered themselves for re-election, be and hereby re-elected as Director(s) of the Company.")
heading("{nAob}. Any Other Business")
body("No other business was brought forward at the meeting.")
body("The meeting then concluded with a vote of thanks to the Chairperson.")
lead_lines(["Confirmed as true records of Minutes,"], "Signed by Director(s) of the Company:")
director_signatures()

doc.core_properties.title = "AGM papers"
doc.core_properties.author = "Founders Doc"
OUT.parent.mkdir(parents=True, exist_ok=True)
doc.save(OUT)
print("saved", OUT)
