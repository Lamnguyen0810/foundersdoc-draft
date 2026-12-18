/** 0412: the locked KYC section, the parts that need no database (tested in cosec.test.ts). */

export type KycKind = "id" | "address" | "register" | "consent" | "agreement" | "corporate" | "other";
export const KYC_KINDS: Record<KycKind, string> = {
  id: "Passport / NRIC / ID",
  address: "Proof of address",
  register: "Register or notice of controllers",
  consent: "Consent to act (Form 45 / 45B)",
  agreement: "Agreement with ID numbers",
  corporate: "Corporate shareholder's documents",
  other: "Other personal data",
};
export const isKycKind = (k: unknown): k is KycKind => typeof k === "string" && k in KYC_KINDS;

export const KYC_MAX = 25 * 1024 * 1024;
export const KYC_TYPES = ["application/pdf", "image/jpeg", "image/png", "image/heic", "image/webp", "application/msword", "application/vnd.openxmlformats-officedocument.wordprocessingml.document"];

/** a guess at the kind from the file name, for the upload form (the team can change it) */
export function kindFromName(name: string): KycKind {
  const n = name.toLowerCase();
  if (/passport|nric|\bic\b|identity|\bid\b|fin card|ctc/.test(n) && !/bill|tenancy|utility/.test(n)) return "id";
  if (/bill|utility|tenancy|bank statement|proof of address|\bpoa\b/.test(n)) return "address";
  if (/register|controller|rorc|nominee/.test(n)) return "register";
  if (/form ?45|consent to act/.test(n)) return "consent";
  if (/agreement|\bspa\b|\bsha\b|transfer form/.test(n)) return "agreement";
  if (/certificate of incorporation|deed of incorporation|incorporation certificate|good standing/.test(n)) return "corporate";
  return "other";
}

/** the name kept for the file: no folders, no odd characters; an ID-number-looking token is never kept */
export function kycName(raw: string): string {
  const base = (raw.split(/[\\/]/).pop() ?? "").replace(/[\u0000-\u001f]/g, "");
  const noIds = base.replace(/\b[STFGM]\d{7}[A-Z]\b/gi, "").replace(/\b[A-Z]{1,2}\d{6,9}\b/g, "");
  const clean = noIds.replace(/[^\p{L}\p{N} ._()&,'-]/gu, " ").replace(/\s+/g, " ").replace(/\s+\./g, ".").replace(/^[\s.]+/, "").trim().slice(0, 180);
  return clean || "KYC file";
}

/** where the file is kept: <company id>/<random>-<name> */
export const kycPath = (companyId: string, rand: string, name: string) => `${companyId}/${rand}-${name.replace(/[^a-zA-Z0-9._-]+/g, "_").slice(0, 120)}`;
