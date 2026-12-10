import "server-only";
import { redirect } from "next/navigation";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { getUser, isAdmin } from "@/lib/supabase/server";
import { demoClients } from "@/lib/cosec/demo-store";
import { loadCompanies } from "@/lib/cosec/load";
import type { CosecCompany } from "@/lib/cosec/types";

/**
 * The clients the team's pages list (0368). No database (local preview): the
 * sample client. Signed out: to the login page. Not an admin: `team` false,
 * and the page decides (a client goes to their own file).
 */
export async function teamClients(next: string): Promise<{ companies: CosecCompany[]; team: boolean; preview: boolean }> {
  if (!isSupabaseConfigured()) return { companies: demoClients(), team: true, preview: true };
  if (!(await getUser())) redirect(`/login?next=${encodeURIComponent(next)}`);
  return { companies: await loadCompanies(), team: await isAdmin(), preview: false };
}
