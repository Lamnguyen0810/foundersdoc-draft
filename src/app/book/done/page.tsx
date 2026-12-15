import type { Metadata } from "next";
import Link from "next/link";
import { confirmSession, manage, manageToken } from "@/lib/booking/server";
import { money, when } from "@/lib/booking/core";
import { siteUrl } from "@/lib/billing/stripe";
import I from "../icons";
import "../book.css";

/**
 * /book/done (0393): back from Stripe (?session_id=…) or straight after a free booking (?t=…). Confirms the
 * booking if the webhook has not yet, and shows what was booked.
 */
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Your call is booked · Founders Doc", robots: { index: false, follow: false } };

export default async function Done({ searchParams }: { searchParams: Promise<{ session_id?: string; t?: string }> }) {
  const sp = await searchParams;
  const origin = siteUrl("https://foundersdoc.com");
  let token = sp.t ?? "";
  if (sp.session_id) {
    const b = await confirmSession(sp.session_id, origin).catch(() => null);
    if (b) token = manageToken(b.id);
  }
  const m = token ? await manage(token).catch(() => null) : null;
  if (!m || m.booking.status !== "confirmed")
    return (
      <main className="bk">
        <div className="bk-one">
          <span className="bk-kicker">FD Consult</span>
          <h1>We are confirming your booking</h1>
          <p className="bk-lead">If you paid, your confirmation email is on its way. If it does not arrive within a few minutes, please write to administrator@foundersdoc.com.</p>
          <div className="bk-actions" style={{ marginTop: 24 }}>
            <Link className="bk-btn line" href="/book">
              Back to booking
            </Link>
          </div>
        </div>
      </main>
    );
  const b = m.booking;
  const ics = `/api/booking/ics?t=${encodeURIComponent(token)}`;
  return (
    <main className="bk">
      <div className="bk-one">
        <span className="bk-tick">
          <I n="check" s={30} />
        </span>
        <span className="bk-kicker">You are booked</span>
        <h1>See you on the call, {b.name.split(" ")[0]}.</h1>
        <p className="bk-lead">A confirmation is on its way to {b.email}, with a link to move or cancel the call.</p>
        <dl className="bk-sum">
          <div>
            <dt>Call</dt>
            <dd>{m.type.name}</dd>
          </div>
          <div>
            <dt>When</dt>
            <dd>{when(b.start_at, b.end_at)}</dd>
          </div>
          <div>
            <dt>Where</dt>
            <dd>{m.join ? <a href={m.join}>Join the video call</a> : "We will send you the video call link before the call."}</dd>
          </div>
          {b.paid_at && b.amount_cents ? (
            <div>
              <dt>Paid</dt>
              <dd>{money(b.amount_cents, b.currency)}</dd>
            </div>
          ) : null}
        </dl>
        <div className="bk-actions">
          <a className="bk-btn gold" href={ics}>
            <I n="calendar" /> Add to calendar
          </a>
          <Link className="bk-btn line" href={`/book/manage/${token}`}>
            Move or cancel
          </Link>
        </div>
        <div className="bk-card-note">
          <b>Before the call</b>
          <span>Please send the documents and the specific queries at least 12 hours in advance, by replying to your confirmation email.</span>
        </div>
      </div>
    </main>
  );
}
