import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { isSupabaseConfigured, supabasePublishableKey, supabaseUrl } from "./config";

/**
 * Paths reachable without a session. Everything else requires one.
 *
 * The marketing site and FD AI share a domain and a deployment, so this list is
 * what keeps foundersdoc.com readable by the public while the drafting
 * workspace stays behind the gate. A page missing from this list does not leak
 * — it redirects to /login, which is the safe direction to fail.
 */
const PUBLIC_PATHS = [
  "/login",
  "/signup",
  "/auth",
  // Event recording must work for visitors who are not signed in — a page view
  // on the public website is the commonest event there is. It spends no AI
  // quota and writes through a function that decides what a row may contain,
  // so it is safe to leave open in a way that /api/generate is not.
  "/api/events",
  // "Before you go" answers (app/draft/ExitFeedback.tsx): most people who
  // leave a document half-way have no account. Checked and rate-limited in
  // the database by leave_exit_feedback() (102); spends nothing.
  "/api/exit-feedback",
  // Marking a browser as one of the team's devices (lib/team-device.ts):
  // Rachel's phone may never have signed in. It only sets a cookie.
  "/api/team-device",
  // Joining the waitlist happens before anyone has an account, by definition.
  "/api/waitlist",
  // The visitor's country for the sign-up "Came from" line (0215): asked on the
  // sign-up page, before the account exists. Returns 2 letters, stores nothing.
  "/api/geo",
  // Subscribing to the newsletter, from the forms on the public website.
  // Nearly everyone using it is not signed in. Without this the form was sent
  // to /login, which answers 200 with a page — so it looked like it worked.
  "/api/subscribe",
  // Stripe posts here from its own servers with no cookie and no session. It
  // authenticates with a signature instead, which the route verifies before it
  // reads a single byte — see the route's own notes.
  "/api/billing/webhook",
  // Zapier has no browser session. The weekly and daily analytics routes
  // authenticate independently with ANALYTICS_REPORT_SECRET and return
  // aggregate counts only; without this exception middleware would redirect
  // Zapier to /login (a 200 with the login page, not an error).
  "/api/analytics/weekly",
  "/api/analytics/daily",
  // Feedback typed in Slack arrives from Zapier with a shared secret, which
  // the route and the database both check. No browser, no session.
  "/api/feedback/slack",
  // The daily website scan, called by Vercel Cron with CRON_SECRET (no
  // session); the route refuses anyone without it (app/api/seo-scan/cron).
  "/api/seo-scan/cron",
  // 0248: the daily read of Search Console for Admin → SEO's region figures, Vercel Cron with CRON_SECRET (app/api/seo/regions/cron).
  "/api/seo/regions/cron",
  // The daily ESOP vesting alerts (123), also Vercel Cron with CRON_SECRET (app/api/esop/alerts/cron).
  "/api/esop/alerts/cron",
  // 0343: the confirm button behind a one-click answer in an ESOP email (/approve/choice). It only posts
  // a fixed, checked line in the vesting's Slack thread; nothing changes on its own.
  "/api/esop/choice",
  // 0221: the daily "waiting more than 2 days" FD Sign summary, Vercel Cron with CRON_SECRET (app/api/fd-sign/stalled).
  "/api/fd-sign/stalled",
  // 0236: the daily FD Sign status emails (premium senders), Vercel Cron with CRON_SECRET (app/api/fd-sign/status-emails).
  "/api/fd-sign/status-emails",
  // Automated SEO research sends its findings here with a private key; the
  // database checks the key and every field (104, app/api/seo/ingest).
  "/api/seo/ingest",
  // Zapier reads who vests and writes back approvals and certificate links
  // for the ESOP dashboard, with a private key per company that the database
  // checks (106, app/api/esop/zap). No session; a wrong key gets a 404.
  "/api/esop/zap",
  // FD Sign (112): people signing have no account — the private link in their
  // email is the key, checked against its hash on every request. The admin
  // routes under /api/sign check for a Founders Doc admin themselves.
  "/sign",
  "/api/sign",
  // ESOP approval from the email (117): the client's director has no account;
  // the private one-time link is the key, checked against its hash.
  "/approve",
  // "My share options" (124): option holders have no account; the private link in
  // their email plus a code to that email is the key (lib/esop/holder.ts).
  "/my-options",
  "/api/my-options",
  // 0264: "type your email, get a sign-in link" for people on a client's ESOP dashboard. Emails only an
  // address that is on a dashboard, and answers the same either way (lib/esop/access.ts).
  "/esop/access",
  "/api/esop/access",
  // 0267: OnPoint Workflows' own sign-in (an emailed code, members only) and its daily run (CRON_SECRET).
  "/onpoint/login",
  "/api/onpoint/access",
  "/api/onpoint/cron",
  // 0270: the client's "connect your email" page and its Microsoft sign-in (a signed 7-day link).
  "/onpoint/connect",
  "/api/onpoint/mail/start",
  "/api/onpoint/mail/callback",
  // 0271: the logo in OnPoint's reminder emails (mail apps load it without signing in).
  "/api/onpoint/logo",
  // The public price list (app/pricing). /billing stays the account's page.
  "/pricing",
  // The published blog posts, for the cards on the public blog page (055).
  // Read-only, and row-level security returns published rows only.
  "/api/blog",
  // 0375: the sign-up page for your own company dashboard. While sign-up is locked (supabase/159) it only
  // says "not open yet"; the form is shown to nobody who is signed out, and making a dashboard needs an account.
  "/cosec/start",
  // 0383: "type your email, get a 6-digit code" for people on a client's Cosec dashboard, as /esop/access.
  // A code goes only to an address that is on a dashboard, and the answer is the same either way.
  "/cosec/access",
  "/api/cosec/access",
  // 0429: "How will the AGM be held?" The client or cosec has no account: the private link in the email is the key,
  // checked against its hash (supabase/192); only the offered ways are accepted.
  "/cosec/agm",
  "/api/cosec/agm-answer",
  // 0437: the Cosec fact-check page (0413). Opened by a private link with no sign-in: the page and its server
  // check the link against its hash themselves (lib/cosec/factcheck), so anyone without a live link gets "not found".
  // It was missing here, so a phone that was not signed in was sent to /login.
  "/cosec/fact-check",
  "/api/cosec/factcheck",
  // 0393: FD Booking. Anyone may book a call, pay, and move or cancel it with the link in their email. The team's
  // own routes under it (admin, Outlook) check for an admin themselves; the hourly job checks CRON_SECRET.
  "/book",
  "/api/booking",
];

/** The static marketing pages, served from `public/` (see next.config.ts). */
const SITE_PAGES = [
  "/",
  "/about",
  "/contact",
  "/fd-consult",
  // 0388: the FD Menu (services and prices)
  "/fd-menu",
  "/resources",
  "/podcast",
  "/coming-soon",
  "/terms-of-service",
  "/nda-vs-confidentiality-agreement",
  "/before-you-sign-an-nda",
  "/can-breaching-an-nda-be-expensive",
  "/what-is-a-term-sheet",
  "/is-a-term-sheet-legally-binding",
  "/term-sheet-checklist",
  "/term-sheet-mistakes",
  "/how-to-draft-an-nda-online",
];

/**
 * Sections of the marketing site that are public all the way down.
 *
 * The blog index lives at /resources and every article is linked as
 * /resources/<slug>/. Listing articles one by one in SITE_PAGES is how they came
 * to be gated: next.config.ts grew a third article and this file did not, so the
 * whole blog answered with a redirect to /login. Middleware runs BEFORE the
 * rewrites, so what arrives here is the pretty URL, not the .html target.
 *
 * A prefix cannot drift. Nothing private has ever lived under /resources or
 * /templates (the public template pages, lib/templates).
 */
const PUBLIC_PREFIXES = ["/resources", "/templates", "/e-signature", "/esop-software", "/fd-esop", "/fd-cosec"];

/**
 * The drafting screen itself, and only itself.
 *
 * Anybody may open /draft, pick a document and answer the questions — the
 * account is asked for at Generate, not at the door (see DraftChat's guest
 * notes). Everything underneath stays gated: /draft/<id> is somebody's
 * document, and the API routes that spend credits check for a user
 * themselves. Exact match, so a trailing path never inherits the exception.
 */
const OPEN_DOOR = "/draft";

/**
 * 0402: other single pages a visitor may open signed out, each by its exact address only.
 * /fd-sign shows FD Sign's front door when nobody is signed in (app/fd-sign/page.tsx);
 * everything under it (/fd-sign/new, /fd-sign/d/…) still needs an account.
 */
const OPEN_DOORS = ["/fd-sign"];

export function isPublic(pathname: string): boolean {
  const path = pathname.length > 1 && pathname.endsWith("/") ? pathname.slice(0, -1) : pathname;
  if (path === OPEN_DOOR || OPEN_DOORS.includes(path)) return true;
  if (SITE_PAGES.includes(path)) return true;
  if (PUBLIC_PREFIXES.some((p) => path === p || path.startsWith(`${p}/`))) return true;
  // The rewrite target, in case anyone reaches the file directly.
  if (path.endsWith(".html")) return true;
  return PUBLIC_PATHS.some((p) => path === p || path.startsWith(`${p}/`));
}

/**
 * Refreshes the auth cookie on every request and redirects anonymous users to
 * /login. When Supabase is not configured the app runs unauthenticated, so this
 * is a no-op — see config.ts for why.
 */
export async function updateSession(request: NextRequest): Promise<NextResponse> {
  try {
    return await checkSession(request);
  } catch (err) {
    // NOTHING thrown in here may reach Vercel. Middleware runs before every
    // route, so an uncaught throw is MIDDLEWARE_INVOCATION_FAILED on every URL
    // on the domain — the marketing site included — which is a far worse
    // outcome than a broken login. Fail towards a readable public site: serve
    // the public pages, and send gated ones to /login (itself public, so no
    // redirect loop) where the person sees a real message instead of a 500.
    console.error("[middleware] auth check failed; serving without a session.", err);
    if (isPublic(request.nextUrl.pathname)) return NextResponse.next({ request });
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.searchParams.set("next", request.nextUrl.pathname);
    url.searchParams.set("error", "auth-unavailable");
    return NextResponse.redirect(url);
  }
}

async function checkSession(request: NextRequest): Promise<NextResponse> {
  if (!isSupabaseConfigured()) return NextResponse.next({ request });

  let response = NextResponse.next({ request });

  const supabase = createServerClient(supabaseUrl()!, supabasePublishableKey()!, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        for (const { name, value } of cookiesToSet) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of cookiesToSet) {
          response.cookies.set(name, value, options);
        }
      },
    },
  });

  // Do not put any logic between createServerClient and getUser(): it is what
  // refreshes an expired token, and skipping it logs users out at random.
  const {
    data: { user },
  } = await supabase.auth.getUser();

  /* /pricing's buy buttons link to /billing. Without an account the next
     step is the free trial, so sign-up — not the log-in page. */
  if (!user && request.nextUrl.pathname.replace(/\/$/, "") === "/billing") {
    const url = request.nextUrl.clone();
    url.pathname = "/signup";
    url.search = "?from=pricing";
    return NextResponse.redirect(url);
  }

  if (!user && !isPublic(request.nextUrl.pathname)) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.searchParams.set("next", request.nextUrl.pathname);
    return NextResponse.redirect(url);
  }

  return response;
}
