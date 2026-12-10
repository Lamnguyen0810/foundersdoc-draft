import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { CosecCompany, CosecData } from "./types";

/** A row of public.cosec_companies (157) as the page uses it. Row-level
 *  security gives a row only to Founders Doc admins and the company's members. */
type Row = {
  slug: string;
  name: string;
  uen: string | null;
  incorporated: string | null;
  company_type: string | null;
  registered_office: string | null;
  fye: string;
  status: string | null;
  tag: string | null;
  data: CosecData | null;
};

const COLUMNS = "slug, name, uen, incorporated, company_type, registered_office, fye, status, tag, data";

const toCompany = (r: Row): CosecCompany => ({
  slug: r.slug,
  name: r.name,
  uen: r.uen ?? undefined,
  incorporated: r.incorporated ?? undefined,
  companyType: r.company_type ?? undefined,
  registeredOffice: r.registered_office ?? undefined,
  fye: r.fye,
  status: r.status ?? undefined,
  tag: r.tag ?? undefined,
  data: r.data ?? {},
});

export async function loadCompany(slug: string): Promise<CosecCompany | null> {
  const db = await createClient();
  const { data, error } = await db.from("cosec_companies").select(COLUMNS).eq("slug", slug).maybeSingle();
  if (error || !data) return null;
  return toCompany(data as Row);
}

export async function loadCompanies(): Promise<CosecCompany[]> {
  const db = await createClient();
  const { data, error } = await db.from("cosec_companies").select(COLUMNS).order("name");
  if (error || !data) return [];
  return (data as Row[]).map(toCompany);
}
