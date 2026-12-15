import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { bookableTypes, todaySg } from "@/lib/booking/server";
import { bookingStore } from "@/lib/booking/store";
import { money } from "@/lib/booking/core";
import BookFlow from "./BookFlow";
import Includes from "../Includes";
import I from "../icons";
import "../book.css";

/** /book/<call> (0393): pick a time, give your details, pay. Public. */
export const dynamic = "force-dynamic";

async function find(slug: string) {
  const store = bookingStore();
  if (!store) return null;
  return (await bookableTypes(store).catch(() => [])).find((t) => t.slug === slug) ?? null;
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const t = await find((await params).slug);
  return { title: t ? `Book a ${t.name} · Founders Doc` : "Book a call · Founders Doc", alternates: { canonical: t ? `/book/${t.slug}` : "/book" } };
}

export default async function BookOne({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ unpaid?: string }> }) {
  const t = await find((await params).slug);
  if (!t) notFound();
  const sp = await searchParams;
  const store = bookingStore()!;
  const s = await store.settings();
  const price = t.price_cents ? money(t.price_cents, t.currency) : "Free";
  return (
    <main className="bk">
      <div className="bk-wrap bk-flow">
        <aside className="bk-side">
          <Link className="bk-back" href="/book">
            <I n="back" /> All calls
          </Link>
          <span className="bk-kicker">{t.grp === "urgent" ? "FD Urgent Consult" : "FD Consult"}</span>
          <h2>{t.name}</h2>
          <span className="bk-price">{price}</span>
          <Includes t={t} />
          <div className="bk-side-pick">
            <span>
              <I n="video" /> Video call
            </span>
            <small>{s.video === "teams" ? "Microsoft Teams link in your calendar invitation" : s.video === "link" ? "The link is in your confirmation email" : "We send you the link before the call"}</small>
          </div>
          <div className="bk-side-pick">
            <span>
              <I n="clock" /> {t.notice_hours >= 24 ? `Book at least ${Math.round(t.notice_hours / 24)} day${t.notice_hours >= 48 ? "s" : ""} ahead` : `Book at least ${t.notice_hours} hour${t.notice_hours === 1 ? "" : "s"} ahead`}
            </span>
            <small>Move or cancel online up to 1 Business Day before the call</small>
          </div>
        </aside>
        <BookFlow slug={t.slug} name={t.name} price={price} paid={t.price_cents > 0 && s.pay_first} today={todaySg()} unpaid={sp.unpaid === "1"} />
      </div>
    </main>
  );
}
