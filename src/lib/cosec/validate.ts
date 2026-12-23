import type { CosecCompany } from "./types";

/** Page names the dashboard uses itself (/cosec/new, /cosec/upcoming). */
const RESERVED = new Set(["new", "upcoming", "start", "access", "agm", "sending"]);

/** A file the team sends to save: the right shape, sensible sizes (0366). Pure. */
export function checkCompany(x: unknown): { ok: true; company: CosecCompany } | { ok: false; error: string } {
  const c = x as Partial<CosecCompany> | null;
  if (!c || typeof c !== "object") return { ok: false, error: "Nothing to save." };
  if (typeof c.slug !== "string" || !/^[a-z0-9-]{2,40}$/.test(c.slug)) return { ok: false, error: "The page name (slug) must be 2–40 lowercase letters, numbers or dashes." };
  if (RESERVED.has(c.slug)) return { ok: false, error: "That page name is taken by the dashboard itself. Choose another." };
  if (typeof c.name !== "string" || !c.name.trim() || c.name.length > 160) return { ok: false, error: "The company name is missing." };
  if (typeof c.fye !== "string" || !/^(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$/.test(c.fye)) return { ok: false, error: "Choose the financial year end." };
  for (const k of ["incorporated"] as const) if (c[k] && !/^\d{4}-\d{2}-\d{2}$/.test(String(c[k]))) return { ok: false, error: "A date is not in the right form." };
  const data = c.data ?? {};
  if (typeof data !== "object" || JSON.stringify(data).length > 500_000) return { ok: false, error: "The file is too large." };
  const str = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim().slice(0, 300) : undefined);
  return {
    ok: true,
    company: {
      slug: c.slug,
      name: c.name.trim(),
      uen: str(c.uen),
      incorporated: str(c.incorporated),
      companyType: str(c.companyType),
      registeredOffice: str(c.registeredOffice),
      fye: c.fye,
      status: str(c.status),
      tag: str(c.tag),
      data,
    },
  };
}

/** The row for public.cosec_companies. */
export const toRow = (c: CosecCompany) => ({
  slug: c.slug,
  name: c.name,
  uen: c.uen ?? null,
  incorporated: c.incorporated ?? null,
  company_type: c.companyType ?? null,
  registered_office: c.registeredOffice ?? null,
  fye: c.fye,
  status: c.status ?? null,
  tag: c.tag ?? null,
  data: c.data,
});
