import type { Metadata } from "next";
import Link from "next/link";
import { bookableTypes } from "@/lib/booking/server";
import { bookingStore } from "@/lib/booking/store";
import { type BookingType, money } from "@/lib/booking/core";
import I from "./icons";
import Includes from "./Includes";
import "./book.css";

/**
 * /book (0393): every call that can be booked, as on the FD Menu: FD Consult and FD Urgent Consult. Pick one, then a
 * time, then pay. Public.
 */
export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Book a call with a lawyer · Founders Doc",
  description: "Book an FD Consult call with a Founders Doc lawyer: pick a length, pick a time, pay online. Urgent calls at short notice.",
  alternates: { canonical: "/book" },
};

const GROUPS: Array<{ grp: BookingType["grp"]; title: string; sub: string }> = [
  { grp: "consult", title: "FD Consult", sub: "Select the consultation call based on your needs." },
  { grp: "urgent", title: "FD Urgent Consult", sub: "In a rush? Book an urgent consult here." },
  { grp: "other", title: "Other calls", sub: "" },
];

export default async function BookPage() {
  const store = bookingStore();
  const types = store ? await bookableTypes(store).catch(() => []) : [];
  return (
    <main className="bk">
      <div className="bk-wrap">
        <div className="bk-head">
          <div>
            <span className="bk-kicker">FD Consult</span>
            <h1>
              Book a call with <em>a lawyer.</em>
            </h1>
            <p className="bk-lead">We answer your legal queries and review documents live, so you can move forward with clarity.</p>
          </div>
          <div className="bk-trust">
            <span>
              <I n="calendar" /> Pick a time that suits you
            </span>
            <span>
              <I n="lock" /> Pay securely by card
            </span>
            <span>
              <I n="clock" /> Move or cancel online
            </span>
          </div>
        </div>
        {!types.length && <p className="bk-err">Booking is not open yet. Please write to us at administrator@foundersdoc.com.</p>}
        {GROUPS.map((g) => {
          const list = types.filter((t) => t.grp === g.grp);
          if (!list.length) return null;
          return (
            <section className="bk-grp" key={g.grp} aria-label={g.title}>
              <div className="bk-grp-h">
                <h2>{g.title}</h2>
                {g.sub && <p>{g.sub}</p>}
              </div>
              <div className="bk-cards">
                {list.map((t) => (
                  <Link className={`bk-card${t.grp === "urgent" ? " urgent" : ""}`} href={`/book/${t.slug}`} key={t.id}>
                    <div className="bk-card-top">
                      <span className="bk-len">
                        <I n={t.grp === "urgent" ? "bolt" : "clock"} /> {t.minutes} min
                      </span>
                      {t.grp === "urgent" && <span className="bk-tag">Urgent</span>}
                    </div>
                    <span className="bk-price">{t.price_cents ? money(t.price_cents, t.currency) : "Free"}</span>
                    <Includes t={t} />
                    <span className="bk-go">
                      Choose a time <I n="arrow" />
                    </span>
                  </Link>
                ))}
              </div>
            </section>
          );
        })}
        <div className="bk-card-note">
          <b>Before the call</b>
          <span>Please send the documents and the specific queries at least 12 hours in advance.</span>
          <span>If parties wish to reschedule the call, please inform us at least 1 Business Day in advance, failing which the booking will be cancelled and is non-refundable.</span>
        </div>
      </div>
    </main>
  );
}
