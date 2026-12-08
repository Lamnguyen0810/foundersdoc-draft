import "server-only";
import {
  createSend,
  reissueLink,
  voidEnvelope,
  SignError,
  type Who,
} from "./service";
import { allowance, blockReason } from "./allowance";
import { signStore } from "./store";
import { cleanChannel } from "./watch";
import { firstFields, type SignLink } from "./links";
import { linkStore } from "./links-store";
import { linkChannel } from "./link-notify";

/**
 * 0353 (Lam, 8 Dec 2026: "I create it but Rachel will open the link to sign first, then others will sign"):
 * a link can wait for one person (e.g. the Director) to sign it once. They get their own FD Sign request
 * (email, 6-digit code, audit trail as always) with their signature boxes. Until it is completed the link
 * says it isn't ready; then their signature (drawn, or their typed name) goes on every copy, exactly as
 * "sign once now", and the link is live.
 */
export const firstCreator = (slug: string) =>
  `FD Sign link (signs first): ${slug}`;

/** Their request: the link's document with their boxes; emailed to them. Returns its id and their link. */
export async function sendFirst(
  link: SignLink,
  original: Uint8Array,
  origin: string,
  who: Who,
): Promise<{ envelopeId: string; url: string } | null> {
  const store = signStore();
  if (
    store === "no-secret-key" ||
    link.first.mode !== "invite" ||
    !link.first.email ||
    !link.first.name
  )
    return null;
  const owner = link.owner && !link.fromFd ? link.owner : null;
  /* it is one signing request on the owner's plan, like any other */
  if (owner) {
    const allow = await allowance(
      { id: owner.id, email: owner.email, name: owner.name, confirmed: true },
      store,
    );
    const why = blockReason(allow);
    if (why) throw new SignError(why, 429);
  }
  const channel = cleanChannel(linkChannel(link));
  const res = await createSend(store, {
    docs: [
      {
        title: `${link.title} – signed once for the signing link`.slice(0, 200),
        fileName: `${link.title.replace(/[^\w .()&,–-]+/g, "").trim() || "document"}.pdf`,
        bytes: original,
        esopHolderId: null,
        esopTranche: null,
        signers: [
          {
            name: link.first.name,
            email: link.first.email,
            role: link.first.title || "Signs first",
          },
        ],
        fields: firstFields(link),
        ...(channel && channel !== "bad" ? { slackChannel: channel } : {}),
      },
    ],
    batch: false,
    message: `Please sign this once. Your signature will then be on every copy signed through the link "${link.title}", so you won't need to sign each one.`,
    createdBy: firstCreator(link.slug),
    ...(owner
      ? {
          createdByName: owner.email,
          owner: {
            id: owner.id,
            email: owner.email,
            name: owner.name,
            folderId: null,
          },
        }
      : {}),
    origin,
    who,
  });
  const envelopeId = res.envelopeIds[0];
  if (!envelopeId) return null;
  return { envelopeId, url: res.links[0]?.link ?? "" };
}

/** A fresh private link for the first signer (to copy into Slack or WhatsApp); their old one stops working. */
export async function firstLink(
  link: SignLink,
  origin: string,
  who: Who,
): Promise<string | null> {
  const store = signStore();
  if (
    store === "no-secret-key" ||
    link.first.mode !== "invite" ||
    !link.first.envelopeId
  )
    return null;
  const s = (await store.signers(link.first.envelopeId))[0];
  if (!s) return null;
  return (
    (await reissueLink(store, s.id, origin, who, link.first.envelopeId))
      ?.link ?? null
  );
}

/** Cancel the first signer's request (the link's document or boxes changed, or someone else signs first now). */
export async function cancelFirst(
  envelopeId: string,
  who: Who,
  by: string,
): Promise<void> {
  const store = signStore();
  if (store === "no-secret-key") return;
  await voidEnvelope(store, envelopeId, who, by).catch(() => false);
}

/** Has the first signer signed? Then their signature goes on the link and it is live. Returns the link as it now is. */
export async function checkFirst(link: SignLink): Promise<SignLink> {
  if (link.first.mode !== "invite" || !link.first.envelopeId) return link;
  const store = signStore();
  const links = linkStore();
  if (store === "no-secret-key" || !links) return link;
  const env = await store.envelope(link.first.envelopeId).catch(() => null);
  if (env?.status !== "completed") return link;
  const s = (await store.signers(link.first.envelopeId))[0];
  if (!s) return link;
  const png =
    s.signature_kind === "draw"
      ? await store.signaturePng(s.id).catch(() => null)
      : null;
  const name = (s.typed_name || s.name || link.first.name || "").trim();
  await links.firstSigned(link.slug, name, png);
  return (await links.get(link.slug)) ?? link;
}
