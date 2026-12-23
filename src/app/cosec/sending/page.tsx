import { redirect } from "next/navigation";
import Shell, { TEAM_NAV } from "../ui/Shell";
import { teamClients } from "../ui/data";
import Senders from "./Senders";
import "../cosec.css";

/**
 * Sending email (0433, team only): who the Cosec emails go out as. Each sender profile has the firm's name,
 * logo, subject tag and sign-off, the mailbox it sends from (connected here), who is copied, where the
 * "for approval" preview goes and who may approve. Nothing is fixed to one firm.
 */

export const metadata = { title: "Sending email · Cosec dashboard", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function SendingPage({ searchParams }: { searchParams: Promise<{ connected?: string; err?: string }> }) {
  const { team, preview } = await teamClients("/cosec/sending");
  if (!team) redirect("/cosec");
  const q = await searchParams;
  return (
    <Shell groups={[TEAM_NAV]} foot={preview ? "Preview · sample data only. Nothing is really sent." : undefined}>
      <header className="cs-top">
        <div className="cs-top-t">
          <h1>Sending email</h1>
          <p className="cs-meta">
            <span>Who the emails go out as, from which mailbox, and who approves them before they reach a client</span>
          </p>
        </div>
      </header>
      <Senders connected={q.connected === "1"} error={typeof q.err === "string" ? q.err.slice(0, 300) : undefined} />
    </Shell>
  );
}
