import { notFound } from "next/navigation";
import { fcAllowed } from "@/lib/cosec/factcheck";
import FactCheck from "../FactCheck";
import "../../cosec.css";

/**
 * 0413: the Cosec fact-check page, opened by a private link (like FD Sign's signing links). No sign-in: only
 * someone holding one of the links can open it; any other address, or a switched-off link, is "page not found".
 */

export const metadata = { title: "Fact-check · Founders Doc", robots: { index: false, follow: false }, referrer: "no-referrer" as const };
export const dynamic = "force-dynamic";

export default async function FactCheckPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!(await fcAllowed(token))) notFound();
  return (
    <div className="cs fc-page">
      <header className="fc-hero">
        <div className="fc-wrap">
          <span className="fc-brand">FOUNDERS DOC</span>
          <h1>
            Cosec <span>fact-check</span>
          </h1>
          <p>What the records could not prove. Read what we found, answer, add any document or picture that helps, and press Submit. You can edit or delete an answer at any time.</p>
        </div>
      </header>
      <main className="fc-wrap fc-main">
        <FactCheck token={token} />
      </main>
    </div>
  );
}
