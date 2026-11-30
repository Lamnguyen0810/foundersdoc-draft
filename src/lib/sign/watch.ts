import "server-only";
import type { SignStore } from "./store";
import { teamNotice } from "./slack";
import { alsoSigns, approvesOnly, parseOrder } from "./order";

/**
 * 0321 (Rachel, 30 Nov): "a notification in Private channel when someone accesses an envelope".
 * A request can post its progress to one Slack channel the sender chooses (e.g. the client's private
 * channel): who opened it (and opened it again), who confirmed their code, who signed / approved /
 * filled in, and when everyone has. The channel is kept as a "slack_updates" line on the request
 * (a channel ID, not a secret; "off" stops it), set when sending or later on the document page.
 * Lines carry the document's title and people's names and roles: never links, codes or IPs.
 * 0323 (Rachel: "We sent to Justin already?? … make sure the notif says Hong lam"): each line also says which
 * email address the link went to, so a test is never mistaken for the real person: a Founders Doc address in
 * full (hong.lam@foundersdoc.com), any other masked (j***@clouted.com). A request whose title says SIMULATION
 * starts with "🧪 SIMULATION".
 * Through the same Zap as the other FD Sign lines (teamNotice); the Zapier Slack app must be a member
 * of a private channel to post there.
 */

/** A Slack channel ID: C… (public or private) or G… (older private channels). */
export const SLACK_CHANNEL_ID = /^[CG][A-Z0-9]{8,12}$/;

export function cleanChannel(v: unknown): string | null | "bad" {
  const s = String(v ?? "").trim().toUpperCase();
  if (!s) return null;
  return SLACK_CHANNEL_ID.test(s) ? s : "bad";
}

/** The channel this request posts to, or null. */
export async function watchChannel(store: SignStore, envelopeId: string): Promise<string | null> {
  const line = (await store.events(envelopeId).catch(() => [])).filter((e) => e.event === "slack_updates").pop();
  const v = (line?.detail ?? "").trim();
  return SLACK_CHANNEL_ID.test(v) ? v : null;
}

export async function setWatchChannel(store: SignStore, envelopeId: string, channel: string | null): Promise<void> {
  await store.addEvent({ envelope_id: envelopeId, signer_id: null, event: "slack_updates", ip: null, user_agent: null, detail: channel ?? "off" });
}

/** 0323: who the link went to: our own addresses in full, anyone else's masked (never a client's full address) */
export function sentTo(email: string): string {
  const e = email.trim().toLowerCase();
  const [user = "", domain = ""] = e.split("@");
  if (domain === "foundersdoc.com") return e;
  return `${user.slice(0, 1)}***@${domain}`;
}

/* "opened it again": at most one line per person and document every 15 minutes (per server) */
const seen = new Map<string, number>();
const AGAIN_MS = 15 * 60_000;

export type WatchStep = "opened" | "again" | "code" | "signed" | "completed";

export async function watchLine(store: SignStore, envelopeId: string, position: number, step: WatchStep): Promise<void> {
  try {
    const channel = await watchChannel(store, envelopeId);
    if (!channel) return;
    if (step === "again") {
      const k = `${envelopeId}:${position}`;
      const now = Date.now();
      if ((seen.get(k) ?? 0) > now - AGAIN_MS) return;
      seen.set(k, now);
      if (seen.size > 5000) seen.clear();
    }
    if (step === "opened") seen.set(`${envelopeId}:${position}`, Date.now());
    const env = await store.envelope(envelopeId);
    if (!env) return;
    const all = await store.signers(envelopeId);
    const me = all.find((s) => s.position === position);
    const title = `*${env.title}*`;
    const who = me ? `*${me.name}* (${me.role}, ${sentTo(me.email)})` : "";
    const sim = /simulation/i.test(env.title) ? "🧪 *SIMULATION* · " : "";
    const done = all.filter((s) => s.status === "signed").length;
    let text: string;
    if (step === "completed") text = `📄 FD Sign · ${title} · everyone has signed (${all.length}/${all.length}). The signed copies are on their way.`;
    else if (!me) return;
    else if (step === "opened") text = `👀 FD Sign · ${who} opened ${title}`;
    else if (step === "again") text = `👀 FD Sign · ${who} opened ${title} again`;
    else if (step === "code") text = `🔐 FD Sign · ${who} confirmed their 6-digit code on ${title}`;
    else {
      const line = (await store.events(envelopeId)).filter((e) => e.event === "order").pop();
      const o = parseOrder(line?.detail ?? null, all.length);
      const did = alsoSigns(o, position) ? "approved and signed" : approvesOnly(o, position) ? "approved" : me.signature_kind ? "signed" : "filled in";
      const icon = did === "approved" ? "👍" : did === "filled in" ? "📝" : "✍️";
      text = `${icon} FD Sign · ${who} ${did} ${title} (${done} of ${all.length} done)`;
    }
    await teamNotice(sim + text, channel);
  } catch (e) {
    console.error("[sign] slack updates failed:", e);
  }
}
