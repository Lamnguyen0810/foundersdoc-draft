import "server-only";
import { cache } from "react";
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
  updated_at: string | null;
  managed_by?: string | null;
  owner_id?: string | null;
};

const BASE = "slug, name, uen, incorporated, company_type, registered_office, fye, status, tag, data, updated_at";
/* 0375: who keeps the file. Until supabase/159 is run these two columns do not exist, so each read falls back to BASE. */
const COLUMNS = `${BASE}, managed_by, owner_id`;
const noColumn = (e: { code?: string; message?: string } | null) => !!e && (e.code === "42703" || /managed_by|owner_id/.test(e.message ?? ""));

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
  version: r.updated_at ?? undefined,
  managed: r.managed_by === "self" ? "self" : undefined,
  ownerId: r.managed_by === "self" ? (r.owner_id ?? undefined) : undefined,
});

/** Cached for the request, so the layout and the page share one read. */
export const loadCompany = cache(async (slug: string): Promise<CosecCompany | null> => {
  const db = await createClient();
  const read = (cols: string) => db.from("cosec_companies").select(cols).eq("slug", slug).maybeSingle();
  let res = await read(COLUMNS);
  if (noColumn(res.error)) res = await read(BASE);
  if (res.error || !res.data) return null;
  return toCompany(res.data as unknown as Row);
});

export async function loadCompanies(): Promise<CosecCompany[]> {
  const db = await createClient();
  const read = (cols: string) => db.from("cosec_companies").select(cols).order("name");
  let res = await read(COLUMNS);
  if (noColumn(res.error)) res = await read(BASE);
  if (res.error || !res.data) return [];
  return (res.data as unknown as Row[]).map(toCompany);
}

/** 0375: is public sign-up open? (supabase/159; "no" until that is run, and "no" on any error.) */
export async function signupOpen(): Promise<boolean> {
  const db = await createClient();
  const { data, error } = await db.rpc("cosec_signup_open");
  return !error && data === true;
}
