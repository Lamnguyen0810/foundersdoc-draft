import Link from "next/link";
import { redirect } from "next/navigation";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { getUser, isAdmin } from "@/lib/supabase/server";
import { loadCompanies, signupOpen } from "@/lib/cosec/load";
import Shell from "../ui/Shell";
import Icon from "../ui/Icon";
import StartForm from "./StartForm";
import "../cosec.css";

/**
 * /cosec/start (0375; Rachel, 11 Dec 2026): anyone can create an account and
 * get their own company dashboard, without speaking to anyone.
 *
 * LOCKED until it is approved (supabase/159: cosec_config.self_signup). While
 * it is locked the public sees "not open yet" and only a Founders Doc admin
 * sees the form, so the team can try it end to end first.
 */

export const metadata = { title: "Create your company dashboard · Founders Doc", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

const POINTS: [string, string][] = [
  ["Your deadlines, worked out for you", "AGM, annual return, ECI and Form C-S / C, from your financial year end."],
  ["Officers, shareholders and registers", "Filled in from your ACRA Business Profile, and kept in one place."],
  ["Your company documents", "Bizfile, registers and resolutions, with earlier versions kept under the latest."],
  ["Help when you want it", "Send Founders Doc a request for a change, and see where it stands."],
];

function Intro({ children }: { children: React.ReactNode }) {
  return (
    <section className="cs-box cs-start">
      <div>
        <span className="cs-eyebrow">Company dashboard</span>
        <h2>Keep your company in order, in one place</h2>
        <ul>
          {POINTS.map(([t, d]) => (
            <li key={t}>
              <Icon name="check" size={15} />
              <span>
                <b>{t}</b>
                <span className="cs-sub">{d}</span>
              </span>
            </li>
          ))}
        </ul>
      </div>
      <div className="cs-start-cta">{children}</div>
    </section>
  );
}

export default async function StartPage() {
  const live = isSupabaseConfigured();
  /* The local preview can be looked at as a visitor would see it while locked: COSEC_PREVIEW_AS=visitor. */
  const asVisitor = !live && process.env.COSEC_PREVIEW_AS === "visitor";
  const user = live ? await getUser() : null;
  const admin = live ? !!user && (await isAdmin()) : !asVisitor;
  const open = live ? await signupOpen() : false;

  if (live && user && !admin && open) {
    const mine = (await loadCompanies()).find((c) => c.managed === "self" && c.ownerId === user.id);
    if (mine) redirect(`/cosec/${mine.slug}`);
  }
  const form = admin || (open && !!user);

  return (
    <Shell groups={[]} foot="Founders Doc is not your company secretary unless you engage us.">
      <header className="cs-top">
        <div className="cs-top-t">
          <h1>Create your company dashboard</h1>
          <p className="cs-meta">
            <span>For Singapore companies</span>
            <span>Your deadlines, officers and documents in one place</span>
          </p>
        </div>
      </header>

      {admin && (
        <p className={`cs-banner ${open ? "ok" : "warn"}`}>
          <Icon name="info" />
          <span>
            <b>{open ? "Sign-up is open to the public." : "Sign-up is locked."}</b> {open ? "Anyone with an account can make one dashboard here." : "Only the Founders Doc team can see this form for now. The public sees “not open yet”."}
          </span>
        </p>
      )}

      {form ? (
        <StartForm preview={!live} />
      ) : open ? (
        <Intro>
          <a className="cs-btn gold" href="/signup?from=cosec">
            Create an account
          </a>
          <Link className="cs-btn" href="/login?next=%2Fcosec%2Fstart">
            Sign in
          </Link>
        </Intro>
      ) : (
        <Intro>
          <p className="cs-note">
            <b>Not open yet.</b> We are getting this ready. In the meantime, we would be glad to help you directly.
          </p>
          {/* 0421: to FD Cosec's Get started, which writes the email to Founders Doc */}
          <a className="cs-btn gold" href="/fd-cosec#get-started">
            Contact Founders Doc to get started
          </a>
          <a className="cs-btn" href="/fd-consult">
            Book a consultation
          </a>
        </Intro>
      )}
    </Shell>
  );
}
