/**
 * Creates every FD AI product in a Stripe account, from the price list in
 * src/lib/billing/plans.ts.
 *
 *   node scripts/create-stripe-products.mjs sk_test_...
 *
 * ── SAFE TO RUN TWICE ───────────────────────────────────────────────────────
 * It looks for an existing price with each lookup key first. Nothing is
 * duplicated, and nothing is changed: if a price already exists it is left
 * alone and reported, because silently re-pricing a product people are already
 * subscribed to is not something a script should decide.
 *
 * ── SWAPPING TO THE LIVE ACCOUNT ────────────────────────────────────────────
 * Run this again with the live secret key. The lookup keys are identical in
 * both accounts, so the application moves from sandbox to live by changing
 * three environment variables and nothing else:
 *   STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET, NEXT_PUBLIC_SITE_URL
 *
 * It refuses a live key unless you also pass --live, so that a key pasted from
 * the wrong tab cannot create products in the real account by accident.
 */
import Stripe from "stripe";
import { PACKS, MEMBERSHIPS, TOPUPS, money } from "../src/lib/billing/plans.ts";
import { ENVELOPE_PACKS, SIGN_PRODUCTS } from "../src/lib/billing/sign-plans.ts";

/* PowerShell and copy-paste both like to bring friends: a trailing space, a
   pair of quotes, an invisible newline. None of those are part of the key, and
   all of them produce the same unhelpful 401 from Stripe. */
const key = (process.argv[2] ?? "").trim().replace(/^["']|["']$/g, "");
const allowLive = process.argv.includes("--live");

if (!key) {
  console.error("usage: node scripts/create-stripe-products.mjs <sk_test_... | sk_live_...> [--live]");
  process.exit(1);
}

if (!/^sk_(test|live)_/.test(key)) {
  console.error(
    "\nThat does not look like a SECRET key.\n\n" +
      (key.startsWith("pk_")
        ? "  It starts with pk_, which is the PUBLISHABLE key — the one meant for browsers.\n" +
          "  You need the one starting sk_, on the same page, behind 'Reveal'.\n"
        : key.startsWith("rk_")
          ? "  It starts with rk_, a restricted key. It may not be allowed to create products.\n" +
            "  Use the standard secret key (sk_test_…) instead.\n"
          : "  A secret key starts with sk_test_ or sk_live_.\n") +
      "\n  Stripe → Developers → API keys → Secret key → Reveal.\n",
  );
  process.exit(1);
}
if (key.startsWith("sk_live_") && !allowLive) {
  console.error(
    "That is a LIVE key. This creates real products in the real account.\n" +
      "If that is what you want, run it again with --live on the end.",
  );
  process.exit(1);
}

const stripe = new Stripe(key);
const mode = key.startsWith("sk_live_") ? "LIVE" : "test";

/* Prove the key works before creating anything. Ten half-finished products
   because the key was wrong is a worse place to be than a clear message. */
try {
  const account = await stripe.accounts.retrieve();
  console.log(
    `\nCreating FD AI products in the ${mode} account` +
      (account.settings?.dashboard?.display_name
        ? ` — ${account.settings.dashboard.display_name}`
        : "") +
      `.\n`,
  );
} catch (err) {
  /* Stripe reports an auth failure in more than one shape depending on how the
     request died, so check all of them rather than the one that happened to
     show up in testing. */
  const unauthorised =
    err?.statusCode === 401 ||
    err?.raw?.statusCode === 401 ||
    err?.type === "StripeAuthenticationError" ||
    err?.rawType === "authentication_error";

  if (unauthorised) {
    console.error(
      "\nStripe rejected that key (401).\n\n" +
        "  The key is wrong, revoked, or from a different account. The three usual causes:\n\n" +
        "    1. It was rotated. A rotated key stops working immediately — if you rolled this\n" +
        "       one after it was shared anywhere, you need the new one.\n" +
        "    2. It was copied truncated. A secret key is long; check the whole thing came.\n" +
        "    3. It is from the other mode. A sandbox key cannot touch the live account,\n" +
        "       and the toggle at the top of the Stripe dashboard decides which you are\n" +
        "       looking at.\n\n" +
        "  Stripe → Developers → API keys → Secret key → Reveal.\n" +
        "  Never paste it into a chat, an email or a commit — only into this command.\n",
    );
  } else {
    console.error("\nCould not reach Stripe:", err?.message ?? err, "\n");
  }
  process.exit(1);
}

/** Every product this app sells, flattened into one shape. */
const ITEMS = [
  ...PACKS.map((p) => ({
    lookupKey: p.lookupKey,
    name: `FD AI — ${p.label}`,
    description: `${p.credits} document${p.credits === 1 ? "" : "s"}. ${p.blurb}`,
    amountCents: p.amountCents,
    recurring: false,
    metadata: { credits: String(p.credits), kind: "pack" },
  })),
  ...MEMBERSHIPS.map((m) => ({
    lookupKey: m.lookupKey,
    name: `FD AI ${m.label} membership`,
    description: m.blurb,
    amountCents: m.amountCents,
    recurring: true,
    metadata: {
      tier: m.tier,
      monthly_credits: String(m.monthlyCredits ?? 0),
      kind: "membership",
    },
  })),
  /* 0225: FD Sign's own plans, a monthly subscription of their own. tier = sign_*; no FD AI credits. */
  ...SIGN_PRODUCTS.map((p) => ({
    lookupKey: p.lookupKey,
    name: `FD Sign ${p.label.replace(/^Sign /, "")}`,
    description: `${p.requests} signing requests a month. Signing code by email, WhatsApp or SMS. ${p.blurb}`,
    amountCents: p.amountCents,
    recurring: true,
    metadata: { tier: p.tier, monthly_credits: "0", kind: "fd_sign" },
  })),
  /* 0401: FD Sign is paid per envelope: one price, S$1.80 an envelope, quantity chosen at checkout; never expire. */
  ...ENVELOPE_PACKS.map((p) => ({
    lookupKey: p.lookupKey,
    name: "FD Sign — envelope",
    description: "One FD Sign envelope: one document sent for signing, any number of signers. Never expires.",
    amountCents: p.amountCents,
    recurring: false,
    metadata: { envelopes: String(p.envelopes), kind: "fd_sign_envelopes" },
  })),
  ...TOPUPS.map((t) => ({
    lookupKey: t.lookupKey,
    name: `FD AI — member top-up, ${t.label}`,
    description: `${t.blurb} Members only.`,
    amountCents: t.amountCents,
    recurring: false,
    metadata: { credits: String(t.credits), kind: "topup" },
  })),
];

let created = 0;
let existed = 0;

for (const item of ITEMS) {
  const found = await stripe.prices.list({ lookup_keys: [item.lookupKey], active: true, limit: 1 });

  if (found.data[0]) {
    const live = found.data[0];
    const same = live.unit_amount === item.amountCents;
    console.log(
      `  = ${item.lookupKey.padEnd(24)} exists at ${money(live.unit_amount ?? 0)}` +
        (same ? "" : `  ⚠ price list says ${money(item.amountCents)}`),
    );
    existed++;
    continue;
  }

  const product = await stripe.products.create({
    name: item.name,
    description: item.description,
    metadata: item.metadata,
  });

  await stripe.prices.create({
    product: product.id,
    currency: "sgd",
    unit_amount: item.amountCents,
    lookup_key: item.lookupKey,
    ...(item.recurring ? { recurring: { interval: "month" } } : {}),
    metadata: item.metadata,
  });

  console.log(
    `  + ${item.lookupKey.padEnd(24)} created at ${money(item.amountCents)}` +
      (item.recurring ? " / month" : ""),
  );
  created++;
}

console.log(`\n${created} created, ${existed} already there.\n`);

if (created > 0) {
  console.log("Next:");
  console.log("  1. Stripe → Developers → Webhooks → add an endpoint at");
  console.log("     https://foundersdoc.com/api/billing/webhook");
  console.log("     Events: checkout.session.completed, invoice.paid,");
  console.log("             customer.subscription.created, customer.subscription.updated,");
  console.log("             customer.subscription.deleted, charge.refunded");
  console.log("  2. Copy the signing secret into STRIPE_WEBHOOK_SECRET in Vercel.");
  console.log("  3. Stripe → Settings → Billing → Customer portal → activate it,");
  console.log("     so members can change or cancel their own plan.\n");
}
