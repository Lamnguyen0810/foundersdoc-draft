import { redirect } from "next/navigation";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { getUser, isAdmin } from "@/lib/supabase/server";
import Shell, { TEAM_NAV } from "../ui/Shell";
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
    <Shell groups={[TEAM_NAV]}>
      <header className="cs-top">
        <div className="cs-top-t">
          <h1>Add a cosec client</h1>
          <p className="cs-meta">
            <span>From the ACRA Business Profile the client sends</span>
          </p>
        </div>
      </header>
      <NewClient preview={!live} />
    </Shell>
  );
}
