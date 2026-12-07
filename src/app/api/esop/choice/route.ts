import { NextRequest, NextResponse } from "next/server";
import { isAdminClientConfigured, supabaseAdmin } from "@/lib/supabase/admin";
import { postToSlack } from "@/lib/sign/slack";
import { choiceLink, choiceWords, readChoice } from "@/lib/esop/email-choice";

/**
 * POST /api/esop/choice (0343): the confirm button on /approve/choice. Checks the answer is one of the
 * listed ones and the vesting exists, then posts it in that vesting's Slack thread (the test channel in a
 * simulation) and shows "Thank you". No login: it only tells Founders Doc; nothing changes on its own.
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const form = await req.formData().catch(() => null);
  const c = readChoice(Object.fromEntries([...(form?.entries() ?? [])].map(([k, v]) => [k, String(v)])));
  if (!c) return NextResponse.redirect(new URL("/approve/choice", req.nextUrl.origin), 303);
  const back = (extra: string) => NextResponse.redirect(`${choiceLink(req.nextUrl.origin, c)}&${extra}`, 303);
  let thread: string | null = null;
  let simulation = false;
  if (isAdminClientConfigured()) {
    const db = supabaseAdmin();
    const co = (await db.from("esop_companies").select("id, email_override").eq("slug", c.company).maybeSingle()).data as { id: string; email_override: string | null } | null;
    if (!co) return back("e=1");
    simulation = !!co.email_override?.trim();
    const al = await db.from("esop_alerts").select("slack_ts").eq("company_id", co.id).eq("ref", c.ref).maybeSingle();
    thread = ((al.data as { slack_ts?: string | null } | null)?.slack_ts ?? null) || null;
  }
  await postToSlack(choiceWords(c).slack, c.ref, thread, simulation);
  return back("done=1");
}
