import type { Metadata } from "next";
import AccessForm from "../../esop/access/AccessForm";
import { COSEC_GO } from "@/lib/cosec/access-email";
import "../../approve/approve.css";

/**
 * /cosec/access (0383): type your email, get a 6-digit code at that address, type it, and your company's
 * dashboard opens. For people on a client's Cosec dashboard, so they never need a password. The same page and
 * form as /esop/access. Public: the answer never says who is a client. 0387: ?go=documents (a tile in the
 * access email) opens that page of the dashboard after signing in; only the dashboard's own pages are taken.
 */
export const metadata: Metadata = { title: "Open your company dashboard · Founders Doc", robots: { index: false, follow: false } };

export default async function CosecAccessPage({ searchParams }: { searchParams: Promise<{ email?: string; go?: string }> }) {
  const sp = await searchParams;
  return (
    <main className="apv">
      <div className="apv-card">
        <div className="apv-top">
          <b>Founders Doc</b>
          <span>Company secretarial dashboard</span>
        </div>
        <section className="apv-body">
          <p className="apv-eyebrow">Sign in</p>
          <h1>Open your company dashboard</h1>
          <p>Enter the email address we have for you. We will send a 6-digit code to it; enter the code here and your dashboard opens. No password is needed.</p>
          <AccessForm initial={(sp.email ?? "").slice(0, 200)} api="/api/cosec/access" home="/cosec/access" go={COSEC_GO.includes(sp.go ?? "") ? sp.go : undefined} />
          <p className="apv-small">
            The code goes only to that email address. Need help? Reply to any of our emails, or write to <a href="mailto:fd.legal@foundersdoc.com">fd.legal@foundersdoc.com</a>.
          </p>
        </section>
      </div>
    </main>
  );
}
