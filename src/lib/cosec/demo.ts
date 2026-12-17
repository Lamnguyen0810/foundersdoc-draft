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
    shareholders: [
      { name: "Sample Director One", shares: 1_200_000, class: "Ordinary" },
      { name: "Sample Director Two", shares: 500_000, class: "Ordinary" },
      { name: "Sample Investor Ltd", shares: 300_000, class: "Ordinary" },
    ],
    filings: [
      { fye: "2026-06-30", kind: "agm", done: "2026-09-23", note: "AGM papers signed 22 Sep" },
      { fye: "2026-06-30", kind: "ar", done: "2026-09-23" },
      { fye: "2026-06-30", kind: "tax", done: "2026-09-22", note: "Tax computation YA2027 – nil chargeable income" },
      { fye: "2026-06-30", kind: "eci", done: "2026-09-22", note: "Nil ECI" },
      { fye: "2027-06-30", kind: "eci", waitingOn: "client", note: "Management accounts to 30 June 2027 requested" },
    ],
    requests: [
      { id: "R-0001", kind: "Change of an officer's particulars", title: "Update Sample Director Two's residential address", status: "filed", waitingOn: "fd", opened: "2026-10-12", closed: "2026-10-15" },
      { id: "R-0002", kind: "Appoint a director", title: "Appoint Sample Director Three", detail: "Consent to act (Form 45) and board resolution sent for signing.", status: "signing", waitingOn: "client", fee: 100, opened: "2026-11-24", updated: "2026-11-27" },
      { id: "R-0003", kind: "Change of registered office", title: "Move the registered office to 2 Sample Road", status: "in_progress", waitingOn: "fd", fee: 80, opened: "2026-12-01", updated: "2026-12-08" },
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
    retainer: { period: "2026–2027", renews: "2027-10", covers: ["AGM documents", "Annual return filing"], fee: 980, nextBilling: "2027-10-01" },
    history: [
      { date: "2026-09-21", text: "FY2026 pack sent for signing (financial statements, AGM, tax)" },
      { date: "2026-09-22", text: "Signed documents received" },
      { date: "2026-09-23", text: "AGM held and annual return filed with ACRA" },
      { date: "2026-09-24", text: "Latest Bizfile sent to the client" },
      { date: "2026-10-01", text: "Retainer renewal note and invoice sent" },
    ],
  },
};

/* ── 0372: two more sample clients, for the local preview's lists and charts only ── */

const doneYear = (fye: string, on: string, skip: string[] = []) =>
  (["eci", "agm", "ar", "tax"] as const).filter((k) => !skip.includes(k)).map((kind) => ({ fye, kind, done: on }));

export const DEMO_OTHERS: CosecCompany[] = [
  {
    slug: "sample-trading",
    name: "Sample Trading Pte. Ltd.",
    uen: "202400001A",
    incorporated: "2024-03-01",
    companyType: "Private company limited by shares",
    registeredOffice: "2 Sample Road, #02-02, Singapore 000002",
    fye: "12-31",
    status: "Live",
    tag: "Trading company",
    data: {
      shares: { issued: 100_000, paidUp: 100_000, currency: "SGD", class: "Ordinary", amount: 1 },
      people: [
        { name: "Sample Founder A", role: "Director", appointed: "2024-03-01", resident: true },
        { name: "Sample Secretary", role: "Secretary", appointed: "2024-03-01" },
      ],
      shareholders: [
        { name: "Sample Founder A", shares: 70_000, class: "Ordinary" },
        { name: "Sample Investor B", shares: 30_000, class: "Ordinary" },
      ],
      filings: [...doneYear("2024-12-31", "2025-06-12"), ...doneYear("2025-12-31", "2026-06-20", ["tax"]), { fye: "2026-12-31", kind: "agm", waitingOn: "client", note: "Draft accounts to come from the client" }],
      requests: [{ id: "R-0001", kind: "Share transfer", title: "Transfer 10,000 shares to Sample Investor C", status: "received", waitingOn: "fd", fee: 150, opened: "2026-11-20" }],
      invoices: [
        { number: "INV-0101", description: "Annual cosec renewal fee (2026)", amount: 980, currency: "SGD", issued: "2026-01-05", due: "2026-01-12", paid: "2026-01-10" },
        { number: "INV-0102", description: "Share transfer", amount: 150, currency: "SGD", issued: "2026-12-01", due: "2026-12-20" },
      ],
      retainer: { period: "2026", renews: "2027-01", covers: ["AGM documents", "Annual return filing"], fee: 980, nextBilling: "2026-12-28" },
      history: [{ date: "2026-06-20", text: "AGM held and annual return filed with ACRA" }],
    },
  },
  {
    slug: "sample-labs",
    name: "Sample Labs Pte. Ltd.",
    uen: "202300002B",
    incorporated: "2023-05-10",
    companyType: "Private company limited by shares",
    registeredOffice: "3 Sample Road, #03-03, Singapore 000003",
    fye: "03-31",
    status: "Live",
    tag: "Software company",
    data: {
      shares: { issued: 50_000, paidUp: 50_000, currency: "SGD", class: "Ordinary", amount: 1 },
      people: [
        { name: "Sample Founder C", role: "Director", appointed: "2023-05-10", resident: true },
        { name: "Sample Founder D", role: "Director", appointed: "2023-05-10" },
        { name: "Sample Secretary", role: "Secretary", appointed: "2023-05-10" },
      ],
      shareholders: [
        { name: "Sample Founder C", shares: 25_000, class: "Ordinary" },
        { name: "Sample Founder D", shares: 25_000, class: "Ordinary" },
      ],
      filings: [...doneYear("2024-03-31", "2024-09-10"), ...doneYear("2025-03-31", "2025-09-12"), ...doneYear("2026-03-31", "2026-09-15")],
      requests: [{ id: "R-0001", kind: "Change of an officer's particulars", title: "Update Sample Founder D's address", status: "in_progress", waitingOn: "fd", opened: "2026-12-05", updated: "2026-12-08" }],
      invoices: [{ number: "INV-0201", description: "Annual cosec renewal fee (2026–2027)", amount: 980, currency: "SGD", issued: "2026-04-02", due: "2026-04-09", paid: "2026-04-08" }],
      retainer: { period: "2026–2027", renews: "2027-04", covers: ["AGM documents", "Annual return filing"] },
      history: [{ date: "2026-09-15", text: "AGM held and annual return filed with ACRA" }],
    },
  },
];
