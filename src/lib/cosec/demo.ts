import type { CosecCompany } from "./types";

/** The preview company (no Supabase, or ?demo): made-up names and numbers only. */
export const DEMO_COSEC: CosecCompany = {
  slug: "demo",
  name: "Sample ESOP Holdings Pte. Ltd.",
  uen: "202500000X",
  incorporated: "2025-11-13",
  companyType: "Exempt private company limited by shares",
  registeredOffice: "1 Sample Road, #01-01, Singapore 000001",
  fye: "06-30",
  status: "Live",
  tag: "ESOP holding company",
  data: {
    shares: { issued: 2_000_000, paidUp: 2_000_000, currency: "SGD", class: "Ordinary", amount: 1 },
    people: [
      { name: "Sample Director One", role: "Director", appointed: "2025-11-13" },
      { name: "Sample Director Two", role: "Director", appointed: "2025-11-13" },
      { name: "Sample Secretary", role: "Secretary", appointed: "2025-11-13" },
    ],
    shareholders: [{ name: "Sample Director One", shares: 2_000_000, class: "Ordinary" }],
    filings: [
      { fye: "2026-06-30", kind: "agm", done: "2026-09-23", note: "AGM papers signed 22 Sep" },
      { fye: "2026-06-30", kind: "ar", done: "2026-09-23" },
      { fye: "2026-06-30", kind: "tax", done: "2026-09-22", note: "Tax computation YA2027 – nil chargeable income" },
      { fye: "2026-06-30", kind: "eci", done: "2026-09-22", note: "Nil ECI" },
      { fye: "2027-06-30", kind: "eci", waitingOn: "client", note: "Management accounts to 30 June 2027 requested" },
    ],
    requests: [
      { id: "R-0001", kind: "Change of an officer's particulars", title: "Update Sample Director Two's residential address", status: "filed", waitingOn: "fd", opened: "2026-10-12", closed: "2026-10-15" },
      { id: "R-0002", kind: "Appoint a director", title: "Appoint Sample Director Three", detail: "Consent to act (Form 45) and board resolution sent for signing.", status: "signing", waitingOn: "client", fee: 100, opened: "2026-11-24" },
      { id: "R-0003", kind: "Change of registered office", title: "Move the registered office to 2 Sample Road", status: "in_progress", waitingOn: "fd", fee: 80, opened: "2026-12-01" },
    ],
    controllers: [{ name: "Sample Director One", kind: "Individual", nature: "Holds more than 25% of the shares", since: "2025-11-13", confirmed: true }],
    documents: [
      { title: "Bizfile (as at 23 Sep 2026)", date: "2026-09-23", folder: "Bizfile" },
      { title: "AGM 2026 – resolutions and Directors' statement", date: "2026-09-22", folder: "AGM", signed: true },
      { title: "Financial statements – 30 June 2026 (unaudited)", date: "2026-09-22", folder: "Financial statements", signed: true },
      { title: "Compilation disclaimer 2026", date: "2026-09-22", folder: "Financial statements", signed: true },
      { title: "Tax computation – YA2027", date: "2026-09-22", folder: "Tax", signed: true },
      { title: "Tax management letter – YA2027", date: "2026-09-22", folder: "Tax", signed: true },
    ],
    invoices: [
      { number: "INV-0001", description: "Annual cosec renewal fee (2026–2027)", amount: 980, currency: "SGD", issued: "2026-10-01", due: "2026-10-08" },
    ],
    retainer: { period: "2026–2027", renews: "2027-10", covers: ["AGM documents", "Annual return filing"] },
    history: [
      { date: "2026-09-21", text: "FY2026 pack sent for signing (financial statements, AGM, tax)" },
      { date: "2026-09-22", text: "Signed documents received" },
      { date: "2026-09-23", text: "AGM held and annual return filed with ACRA" },
      { date: "2026-09-24", text: "Latest Bizfile sent to the client" },
      { date: "2026-10-01", text: "Retainer renewal note and invoice sent" },
    ],
  },
};
