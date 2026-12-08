import "server-only";
import { teamNotice } from "./slack";
import { sentTo } from "./watch";
import type { FormDetails } from "./forms";
import type { SignLink } from "./links";

/**
 * 0350 (Rachel, 8 Dec 2026: "when someone clicks can we get notified"): Slack lines for an FD Sign link,
 * in the link's Slack channel (Signing links → Edit → Details), or SIGN_FORM_SLACK_CHANNEL for a Founders
 * Doc link without one. Someone opened the link, then who started signing (name, company, email masked as
 * on the other FD Sign lines); after that the request's own lines follow (code confirmed, signed, done).
 * Link previews (WhatsApp, Slack, Telegram …) and bots are not counted, and the same visitor opening it
 * again within 15 minutes is one line.
 */
export const linkChannel = (
  link: Pick<SignLink, "slackChannel" | "fromFd">,
): string | null =>
  link.slackChannel ||
  (link.fromFd ? process.env.SIGN_FORM_SLACK_CHANNEL?.trim() || null : null);

const BOT =
  /bot|crawl|spider|preview|facebookexternalhit|whatsapp|slack|telegram|discord|skype|linkedin|embedly|vkshare|pinterest|curl|wget|python|node-fetch|go-http/i;
export const isBot = (ua: string | null | undefined) => !ua || BOT.test(ua);

const seen = new Map<string, number>();
const AGAIN_MS = 15 * 60_000;

export async function linkOpened(
  link: SignLink,
  ip: string | null,
  ua: string | null,
): Promise<void> {
  const channel = linkChannel(link);
  if (!channel || isBot(ua)) return;
  const k = `${link.slug}:${ip ?? "?"}`;
  const now = Date.now();
  if ((seen.get(k) ?? 0) > now - AGAIN_MS) return;
  seen.set(k, now);
  if (seen.size > 5000) seen.clear();
  await teamNotice(
    `🔗 FD Sign link · someone opened *${link.title}*`,
    channel,
  ).catch(() => false);
}

export async function linkStarted(
  link: SignLink,
  d: FormDetails,
  attached: string | null,
): Promise<void> {
  const channel = linkChannel(link);
  if (!channel) return;
  const test = /\btest\b/i.test(`${d.name} ${d.company}`) ? "🧪 TEST · " : "";
  const org = d.company && d.company !== d.name ? `${d.company}, ` : "";
  await teamNotice(
    `${test}📝 FD Sign link · *${d.name}* (${org}${sentTo(d.email)}) is signing *${link.title}*${attached ? ` · attached their ${attached}` : ""}`,
    channel,
  ).catch(() => false);
}
