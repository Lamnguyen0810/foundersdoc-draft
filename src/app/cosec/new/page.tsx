import Link from "next/link";
import { redirect } from "next/navigation";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { getUser, isAdmin } from "@/lib/supabase/server";
import NewClient from "./NewClient";
import "../cosec.css";

/** /cosec/new: add a cosec client from their ACRA Business Profile (0366). Founders Doc admins only. */
export const metadata = { title: "Add a cosec client", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function NewCosecClientPage() {
  const live = isSupabaseConfigured();
  if (live) {
    if (!(await getUser())) redirect("/login?next=/cosec/new");
    if (!(await isAdmin())) redirect("/cosec");
  }
  return (
    <div className="cs">
      <aside className="cs-side">
        <div className="cs-brand">FOUNDERS DOC</div>
        <p className="cs-sec">FD team</p>
        <nav>
          <Link href="/cosec">All cosec clients</Link>
          <Link href="/cosec/new">+ Add client</Link>
        </nav>
      </aside>
      <main className="cs-main">
        <header className="cs-top">
          <div>
            <h1>Add a cosec client</h1>
            <p className="cs-meta">From the ACRA Business Profile the client sends</p>
          </div>
        </header>
        <NewClient preview={!live} />
      </main>
    </div>
  );
}
