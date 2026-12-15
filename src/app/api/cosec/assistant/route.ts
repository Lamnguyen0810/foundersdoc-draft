/**
 * POST /api/cosec/assistant: a question about one cosec client's file (0371).
 *
 * Signed-in people only, and only for a file the database lets them read
 * (Founders Doc admins, or the company's own members). By default the answer
 * is worked out from the file by rule and nothing leaves the server. With
 * COSEC_ASSISTANT_AI=on, the file's facts (no ID numbers are on it) and the
 * question go to the firm's AI provider; if that fails or is busy, the
 * built-in answer is given instead. Limited per person per hour.
 */

import { NextRequest } from "next/server";
import { generateDraft } from "@/lib/ai/provider";
import { PAID_BENCHMARK, costUsd, priceFor } from "@/lib/ai/pricing";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient, getUser, isAdmin } from "@/lib/supabase/server";
import { ASSISTANT_SYSTEM, assistantUser, builtInAnswer, type Answer } from "@/lib/cosec/assistant";
import { DEMO_COSEC } from "@/lib/cosec/demo";
import { demoClient, previewAsClient } from "@/lib/cosec/demo-store";
import { loadCompany } from "@/lib/cosec/load";

export const runtime = "nodejs";
export const maxDuration = 30;

const LIMIT = 30;
const WINDOW_MS = 60 * 60 * 1000;
const recent = new Map<string, number[]>();
function allowed(id: string): boolean {
  const now = Date.now();
  const list = (recent.get(id) ?? []).filter((t) => now - t < WINDOW_MS);
  if (list.length >= LIMIT) {
    recent.set(id, list);
    return false;
  }
  list.push(now);
  recent.set(id, list);
  return true;
}

const todaySg = () => new Date(Date.now() + 8 * 3_600_000).toISOString().slice(0, 10);
const aiOn = () => (process.env.COSEC_ASSISTANT_AI ?? "").trim().toLowerCase() === "on";

export async function POST(req: NextRequest) {
  const live = isSupabaseConfigured();
  const user = live ? await getUser() : null;
  if (live && !user) return Response.json({ error: "Please sign in again." }, { status: 401 });

  const body = (await req.json().catch(() => ({}))) as { slug?: unknown; question?: unknown };
  const slug = typeof body.slug === "string" && /^[a-z0-9-]{2,40}$/.test(body.slug) ? body.slug : "";
  const question = typeof body.question === "string" ? body.question.replace(/\s+/g, " ").trim().slice(0, 400) : "";
  if (!slug || !question) return Response.json({ error: "Type a question first." }, { status: 400 });

  const company = !live ? demoClient(slug) : slug === "demo" ? DEMO_COSEC : await loadCompany(slug);
  if (!company) return Response.json({ error: "That file could not be opened." }, { status: 404 });

  const today = todaySg();
  /* 0383: a client reading their own file is spoken to as "you" */
  const forClient = company.managed !== "self" && (live ? slug !== "demo" && !(await isAdmin().catch(() => false)) : previewAsClient());
  const fallback = builtInAnswer(question, company, today, forClient);
  /* The public sample file never goes to the AI; nor does anything once the hourly limit is reached. */
  if (!aiOn() || (live && slug === "demo") || (user && !allowed(user.id))) return Response.json({ answer: fallback });

  try {
    const out = await generateDraft({ system: ASSISTANT_SYSTEM, user: assistantUser(company, today, question, forClient), maxTokens: 400, temperature: 0.2, signal: AbortSignal.timeout(20_000) });
    const text = out.text.trim().slice(0, 2000);
    if (!text) return Response.json({ answer: fallback });
    if (user && live) {
      try {
        const supabase = await createClient();
        const { error } = await supabase.from("usage_log").insert({
          user_id: user.id,
          draft_id: null,
          kind: "ask",
          provider: out.provider,
          model: out.model,
          input_tokens: out.inputTokens,
          output_tokens: out.outputTokens,
          cost_usd: costUsd(priceFor(out.model), out.inputTokens, out.outputTokens),
          paid_benchmark_usd: costUsd(PAID_BENCHMARK, out.inputTokens, out.outputTokens),
        });
        if (error) console.error("[/api/cosec/assistant] could not log usage:", error.message);
      } catch (err) {
        console.error("[/api/cosec/assistant] could not log usage:", err);
      }
    }
    const answer: Answer = { text, links: fallback.links, source: "ai" };
    return Response.json({ answer });
  } catch (err) {
    console.error("[/api/cosec/assistant] the AI did not answer:", err instanceof Error ? err.name : "error");
    return Response.json({ answer: fallback });
  }
}
