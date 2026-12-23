import { notFound } from "next/navigation";
import { agmLinkView } from "@/lib/cosec/agm-method-server";
import { listSenders } from "@/lib/cosec/sender-server";
import { senderOf } from "@/lib/cosec/sender";
import AgmAnswer from "../AgmAnswer";
import "../../cosec.css";

/**
 * 0429: "How will the AGM be held?", opened from the button in the email. No sign-in: only someone holding the
 * private link can open it; any other address, a switched-off link or one over 60 days old is "page not found".
 * 0433: the firm's name is the client's sender profile's, the same as in the email.
 */

export const metadata = { title: "How will the AGM be held?", robots: { index: false, follow: false }, referrer: "no-referrer" as const };
export const dynamic = "force-dynamic";

export default async function AgmPage({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ way?: string }> }) {
  const { token } = await params;
  const { way } = await searchParams;
  const view = await agmLinkView(token).catch(() => null);
  if (!view) notFound();
  const brand = senderOf((await listSenders().catch(() => ({ senders: [] }))).senders, view.senderId).brand;
  return (
    <div className="cs fc-page">
      <header className="fc-hero">
        <div className="fc-wrap">
          <span className="fc-brand">{brand.toUpperCase()}</span>
          <h1>
            How will the <span>AGM</span> be held?
          </h1>
          <p>
            {view.company}
            {view.uen ? ` · UEN ${view.uen}` : ""} · Financial year ended {view.fyLabel}
          </p>
        </div>
      </header>
      <main className="fc-wrap fc-main agm-main">
        <AgmAnswer token={token} view={view} brand={brand} initial={typeof way === "string" ? way : undefined} />
      </main>
    </div>
  );
}
