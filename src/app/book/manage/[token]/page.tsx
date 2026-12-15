import type { Metadata } from "next";
import Link from "next/link";
import { manage, todaySg } from "@/lib/booking/server";
import { money, when } from "@/lib/booking/core";
import Manage from "./Manage";
import "../../book.css";

/** /book/manage/<link> (0393): the booker's own page, from their email: see the call, move it, or cancel it. */
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Your booking · Founders Doc", robots: { index: false, follow: false } };

export default async function ManagePage({ params }: { params: Promise<{ token: string }> }) {
  const token = (await params).token;
  const m = await manage(token).catch(() => null);
  if (!m)
    return (
      <main className="bk">
        <div className="bk-one">
          <h1>This link does not open a booking</h1>
          <p className="bk-lead">Please use the link in your confirmation email, or write to administrator@foundersdoc.com.</p>
          <div className="bk-actions" style={{ marginTop: 24 }}>
            <Link className="bk-btn line" href="/book">
              Book a call
            </Link>
          </div>
        </div>
      </main>
    );
  const b = m.booking;
  return (
    <main className="bk">
      <div className="bk-one">
        <span className="bk-kicker">Your booking</span>
        <h1>{m.type.name}</h1>
        <dl className="bk-sum">
          <div>
            <dt>Status</dt>
            <dd>
              <span className={`bk-status ${b.status}`}>{b.status === "confirmed" ? "Booked" : "Cancelled"}</span>
            </dd>
          </div>
          <div>
            <dt>When</dt>
            <dd>{when(b.start_at, b.end_at)}</dd>
          </div>
          {b.status === "confirmed" && (
            <div>
              <dt>Where</dt>
              <dd>{m.join ? <a href={m.join}>Join the video call</a> : "We will send you the video call link before the call."}</dd>
            </div>
          )}
          <div>
            <dt>Name</dt>
            <dd>
              {b.name}
              {b.company ? `, ${b.company}` : ""}
            </dd>
          </div>
          {b.paid_at && b.amount_cents ? (
            <div>
              <dt>Paid</dt>
              <dd>
                {money(b.amount_cents, b.currency)}
                {b.refunded_at ? " (refunded)" : ""}
              </dd>
            </div>
          ) : null}
        </dl>
        {b.status === "confirmed" ? (
          <Manage token={token} slug={m.type.slug} today={todaySg()} canChange={m.canChange} deadline={when(m.deadline, m.deadline).split(" to ")[0]} paid={Boolean(b.paid_at && b.amount_cents)} />
        ) : (
          <div className="bk-actions">
            <Link className="bk-btn gold" href="/book">
              Book another time
            </Link>
          </div>
        )}
      </div>
    </main>
  );
}
