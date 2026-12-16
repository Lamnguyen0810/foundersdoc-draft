import "server-only";
import { teamNotice } from "./slack";
import { sentTo } from "./watch";
import type { FormDetails } from "./forms";
import type { SignLink } from "./links";
import { isBot, isPrefetch, openedLine, postOpened, viewingLine, type Visitor } from "./link-who";

/**
 * 0350 (Rachel, 8 Dec 2026: "when someone clicks can we get notified"): Slack lines for an FD Sign link,
 * in the link's Slack channel (Signing links → Edit → Details), or SIGN_FORM_SLACK_CHANNEL for a Founders
 * Doc link without one. Someone opened the link, then who started signing (name, company, email masked as
 * on the other FD Sign lines); after that the request's own lines follow (code confirmed, signed, done).
 * Link previews (WhatsApp, Slack, Telegram …) and bots are not counted, and the same visitor opening it
 * again within 15 minutes is one line. 0381: the "opened" line says who, as far as that can be known.
 */
export const linkChannel = (
  link: Pick<SignLink, "slackChannel" | "fromFd">,
): string | null =>
  link.slackChannel ||
  (link.fromFd ? process.env.SIGN_FORM_SLACK_CHANNEL?.trim() || null : null);

export { isBot } from "./link-who";

const seen = new Map<string, number>();
const AGAIN_MS = 15 * 60_000;

/**
 * 0381: the line now says what is known about who opened it (lib/sign/link-who.ts): a signed-in team
 * member by name, who a personal copy of the link was made for, the country, the device and where
 * they came from. A browser loading the page ahead of time is not counted at all.
 */
export async function linkOpened(
  link: SignLink,
  ip: string | null,
  ua: string | null,
  who: Omit<Visitor, "ua"> = {},
): Promise<void> {
  const channel = linkChannel(link);
  if (!channel || isBot(ua) || isPrefetch(who.purpose)) return;
  /* 0397: a Founders Doc link posts only with a name and email (signed in, or given on this device before) */
  if (!postOpened(link, who)) return;
  const k = `${link.slug}:${ip ?? "?"}:${who.account?.email ?? who.known?.email ?? ""}:${who.madeFor ?? ""}`;
  const now = Date.now();
  if ((seen.get(k) ?? 0) > now - AGAIN_MS) return;
  seen.set(k, now);
  if (seen.size > 5000) seen.clear();
  await teamNotice(openedLine(link.title, { ...who, ua }), channel).catch(() => false);
}

/** 0382: on a link that asks who they are first, the visitor has given their name and email. */
export async function linkViewed(
  link: SignLink,
  d: { name: string; email: string },
  ua: string | null,
  who: Omit<Visitor, "ua"> = {},
): Promise<void> {
  const channel = linkChannel(link);
  if (!channel) return;
  /* the same person saying so again within 15 minutes is one line */
  const k = `view:${link.slug}:${d.email.trim().toLowerCase()}`;
  const now = Date.now();
  if ((seen.get(k) ?? 0) > now - AGAIN_MS) return;
  seen.set(k, now);
  await teamNotice(viewingLine(link.title, d, { ...who, ua }), channel).catch(() => false);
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
