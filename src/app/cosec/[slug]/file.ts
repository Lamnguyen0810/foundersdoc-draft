import "server-only";
import { cache } from "react";
import { notFound, redirect } from "next/navigation";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { getUser, isAdmin } from "@/lib/supabase/server";
import { DEMO_COSEC } from "@/lib/cosec/demo";
import { demoClient } from "@/lib/cosec/demo-store";
import { loadCompany } from "@/lib/cosec/load";
import { actorOf } from "@/lib/cosec/edit";
import type { CosecCompany } from "@/lib/cosec/types";

/**
 * The client file a /cosec/<slug>/… page shows (0368), read once per request
 * and shared by the layout and the page. Signed-in people only; the database
 * gives the row only to Founders Doc admins and the company's own members.
 * /cosec/demo, or no Supabase (local preview): sample data.
 */

export const todaySg = () => new Date(Date.now() + 8 * 3_600_000).toISOString().slice(0, 10);

export type ClientFile = { company: CosecCompany; team: boolean; preview: boolean; today: string; actor: string };

export const clientFile = cache(async (slug: string, path = ""): Promise<ClientFile> => {
  const today = todaySg();
  if (!isSupabaseConfigured()) return { company: demoClient(slug), team: true, preview: true, today, actor: "FD" };
  if (slug === "demo") return { company: DEMO_COSEC, team: await isAdmin(), preview: true, today, actor: "FD" };
  const user = await getUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(`/cosec/${slug}${path}`)}`);
  const company = await loadCompany(slug);
  if (!company) notFound();
  return { company, team: await isAdmin(), preview: false, today, actor: actorOf(user.email) };
});
