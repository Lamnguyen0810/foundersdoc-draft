import { SIGN_PLANS } from "@/lib/billing/sign-plans";
import type { Guide } from "./esign-guides";
import { FD_SIGN_RECORD } from "./esign-law";

/**
 * Managed signing (0327): Founders Doc runs a signing for the client on FD Sign. It sets up the
 * document, sends it, follows up with each signer, fills in the date and files the signed copy.
 * A service, not a plan: one fixed price per document by the number of signatories, asked for by
 * email. Drawn like the guides (app/e-signature/GuideView) at /e-signature/managed-signing.
 *
 * Prices from FD_Sign_pricing_by_signatories (1 Dec 2026). Change them here only.
 */

export const MANAGED_PATH = "/e-signature/managed-signing";

export const MANAGED_PRICES = {
  upTo3: 150,
  upTo6: 280,
  upTo10: 400,
  /** for each signatory after the 10th */
  extra: 35,
};

const P = MANAGED_PRICES;
const MAIL = "administrator@foundersdoc.com";
export const MANAGED_REQUEST = `mailto:${MAIL}?subject=${encodeURIComponent("Managed signing request")}&body=${encodeURIComponent(
  "Hi Founders Doc,\n\nPlease run the signing of the attached document.\n\nCompany:\nNumber of people who sign:\nNeeded by:\n\nThank you",
)}`;
const SELF = `S$${((SIGN_PLANS.sign_personal.amountCents ?? 0) / 100).toFixed(2).replace(/\.00$/, "")} a month`;

export const MANAGED: Guide = {
  slug: "managed-signing",
  short: "Managed signing",
  kicker: "FD Sign · Done for you",
  title: "Managed Signing Service in Singapore | FD Sign",
  description: `Founders Doc runs the signing for you: sets up the document, sends it, follows up with every signer and files the signed copy. From S$${P.upTo3} per document.`,
  h1: "Managed signing: we run the signing for you",
  lead: "Getting many people to sign one document takes time: investors in different time zones, directors who miss the email, pages that need dating. With managed signing, the Founders Doc team sets up the document on FD Sign, sends it, follows up with each signer and sends you the signed copy with its audit trail. One fixed price per document.",
  sections: [
    {
      id: "included",
      h2: "What we do for you",
      steps: [
        { title: "Set up the document", text: "We check the document is ready to sign, add each signer and approver in the right order, and place every signature, name, date and initial box." },
        { title: "Send it and follow up", text: "We send it, see who has opened and who has signed, and follow up with anyone who has not, until everyone has signed. Updates can go to your Slack channel." },
        { title: "Date and file it", text: "When everyone has signed, we fill in the date where it is needed and send you the signed PDF with its audit trail, ready for your records." },
      ],
    },
    {
      id: "pricing",
      h2: "Price per document",
      intro: "One fixed price for each document, set by the number of people who sign it. We confirm the price before anything is sent.",
      points: [
        { label: "1 to 3 signatories", text: `S$${P.upTo3}` },
        { label: "4 to 6 signatories", text: `S$${P.upTo6}` },
        { label: "7 to 10 signatories", text: `S$${P.upTo10}` },
        { label: "More than 10 signatories", text: `S$${P.upTo10}, plus S$${P.extra} for each signatory after the 10th` },
      ],
      gold: true,
    },
    {
      id: "who",
      h2: "Who it suits",
      list: [
        "Fundraising rounds with many investors",
        "Directors' and shareholders' resolutions",
        "Option certificates and grant letters for an employee share plan",
        "Any document where chasing signatures takes up your team's time",
      ],
    },
    {
      id: "self",
      h2: "Managed signing or do it yourself",
      points: [
        { label: "Do it yourself with FD Sign", text: `Send it yourself, from ${SELF}. Suits a few documents a month with signers who reply quickly.` },
        { label: "Managed signing", text: "We do the setting up, sending and following up. Suits documents with many signers, signers in other countries, or a busy team." },
      ],
    },
    {
      id: "record",
      h2: "What every signed copy records",
      points: FD_SIGN_RECORD,
    },
  ],
  faqs: [
    { q: "How do I ask for managed signing?", a: `Email ${MAIL} with the document and the list of people who sign, or press "Request managed signing". We confirm the price before anything is sent.` },
    { q: "Do the signers need an account?", a: "No. Each signer gets a private link and a code by email, and signs on a phone, a tablet or a computer." },
    { q: "Is a document signed this way valid in Singapore?", a: "For most contracts, yes. Under section 8 of the Electronic Transactions Act 2010, an electronic signature meets a legal need for a signature if the method identifies the signer, shows their intention, and is reliable enough for the purpose. A few documents, such as wills and land transfers, are excluded and are signed in ink." },
    { q: "What do we get at the end?", a: "The signed PDF, with an audit trail page that records who signed, when and which version, and a document ID on every page." },
    { q: "Can you draft or review the document too?", a: "Yes, through FD Consult. Drafting and review are quoted separately." },
  ],
  band: { title: "Let us run your next signing", text: "Send us the document and who needs to sign it. We confirm the price and do the rest." },
  cta: { href: MANAGED_REQUEST, label: "Request managed signing" },
  offers: [
    { name: "Managed signing, 1 to 3 signatories", price: P.upTo3 },
    { name: "Managed signing, 4 to 6 signatories", price: P.upTo6 },
    { name: "Managed signing, 7 to 10 signatories", price: P.upTo10 },
  ],
};
