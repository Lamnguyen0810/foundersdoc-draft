import "server-only";
import { cache } from "react";
import { notFound, redirect } from "next/navigation";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { getUser, isAdmin } from "@/lib/supabase/server";
import { DEMO_COSEC } from "@/lib/cosec/demo";
import { demoClient, previewAsClient, previewAsOwner } from "@/lib/cosec/demo-store";
import { loadCompany } from "@/lib/cosec/load";
import { actorOf } from "@/lib/cosec/edit";
import { forClientView } from "@/lib/cosec/client-view";
import type { CosecCompany } from "@/lib/cosec/types";

/**
 * The client file a /cosec/<slug>/… page shows (0368), read once per request
 * and shared by the layout and the page. Signed-in people only; the database
 * gives the row only to Founders Doc admins and the company's own members.
 * /cosec/demo, or no Supabase (local preview): sample data.
 */

export const todaySg = () => new Date(Date.now() + 8 * 3_600_000).toISOString().slice(0, 10);

/**
 * `team`: a Founders Doc admin. `edit`: may change this file, which is the
 * team, or (0375) the owner of a dashboard they made themselves. `self`: this
 * is such a dashboard.
 */
export type ClientFile = { company: CosecCompany; team: boolean; edit: boolean; self: boolean; preview: boolean; today: string; actor: string; /** 0434: the signed-in address (for the menu on the avatar) */ email?: string; /** 0434: when this login last signed in */ signedInAt?: string };

export const clientFile = cache(async (slug: string, path = ""): Promise<ClientFile> => {
  const today = todaySg();
  if (!isSupabaseConfigured()) {
    const company = demoClient(slug);
    const self = company.managed === "self";
    const owner = previewAsOwner();
    /* 0383: COSEC_PREVIEW_AS=client shows the file as a client's own login sees it: no team pages, nothing to edit */
    if (previewAsClient() && !self) return { company: forClientView(company), team: false, edit: false, self: false, preview: true, today, actor: "Client", email: "client@example.com" };
    return { company, team: !owner, edit: !owner || self, self, preview: true, today, actor: owner ? "Owner" : "FD" };
  }
  if (slug === "demo") {
    const team = await isAdmin();
    return { company: DEMO_COSEC, team, edit: team, self: false, preview: true, today, actor: "FD" };
  }
  const user = await getUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(`/cosec/${slug}${path}`)}`);
  const company = await loadCompany(slug);
  if (!company) notFound();
  const team = await isAdmin();
  const self = company.managed === "self";
  /* 0434: a client's own login is sent only the parts of the file meant for the client */
  return {
    company: team || self ? company : forClientView(company),
    team,
    edit: team || (self && company.ownerId === user.id),
    self,
    preview: false,
    today,
    actor: actorOf(user.email),
    email: user.email ?? undefined,
    signedInAt: user.last_sign_in_at ?? undefined,
  };
});
