import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient, getUser, isAdmin } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import CreateDashboard from "./CreateDashboard";
import "./esop.css";

/* /esop: the way in to the ESOP dashboards this person may open (the menu's "ESOP dashboard", and the
   sales page's button, both lead here: 0245).
     - one dashboard        straight to it (unless ?new=1: "create another")
     - several              the list, each with what kind it is; Founders Doc admins see every company's
                            and get a link to the master dashboard (/admin/master)
     - none                 the create form first, then how to get added to a company's existing one
   Anyone signed in could create one for their own company (123). 0419 (supabase/191): while self sign-up is
   closed, only Founders Doc admins see the create form; everyone else is sent to Contact Founders Doc
   (/fd-esop#get-started). Row-level security decides which companies come back, so this page cannot list one
   the person may not open. */

export const metadata = { title: "ESOP dashboards", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

type Row = { slug: string; name: string; self_serve?: boolean | null };

export default async function EsopIndex({ searchParams }: { searchParams: Promise<{ new?: string }> }) {
  const wantsNew = (await searchParams).new === "1";
  if (!isSupabaseConfigured())
    return wantsNew ? (
      <main className="esop-empty">
        <CreateDashboard first />
      </main>
    ) : (
      redirect("/esop/hitpay")
    );
  const user = await getUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(wantsNew ? "/esop?new=1" : "/esop")}`);

  const supabase = await createClient();
  /* self_serve arrived with 123; before it, the names alone */
  let list: Row[];
  const full = await supabase.from("esop_companies").select("slug, name, self_serve").order("name");
  if (full.error) list = ((await supabase.from("esop_companies").select("slug, name").order("name")).data ?? []) as Row[];
  else list = (full.data ?? []) as Row[];
  if (list.length === 1 && !wantsNew) redirect(`/esop/${list[0].slug}`);

  const admin = await isAdmin();
  const canCreate = admin || (await signupOpen(supabase));

  if (list.length === 0)
    return (
      <main className="esop-empty">
        <h1>Your ESOP dashboard</h1>
        {canCreate ? <CreateDashboard first /> : <ContactFirst />}
        <p className="esop-list-note">
          Does your company already have one? Ask its Admin to add <b>{user.email}</b>, then come back here.
        </p>
      </main>
    );

  return (
    <main className="esop-empty">
      <h1>ESOP dashboards</h1>
      {admin && (
        <p className="esop-list-note">
          You see every company&apos;s dashboard as a Founders Doc admin. <Link href="/admin/master">See them all with their next vesting ›</Link>
        </p>
      )}
      <ul className="esop-list">
        {list.map((c) => (
          <li key={c.slug}>
            <Link href={`/esop/${c.slug}`}>
              <span>
                <b>{c.name}</b>
                {c.self_serve !== undefined && c.self_serve !== null && <small>{c.self_serve ? "Self-serve" : "Run by Founders Doc"}</small>}
              </span>
              <span aria-hidden="true">Open ›</span>
            </Link>
          </li>
        ))}
      </ul>
      {canCreate && <CreateDashboard first={false} />}
    </main>
  );
}

/** 0419 (supabase/191): is self sign-up open? Closed (false) until supabase/191 says otherwise, and before it is run. */
async function signupOpen(supabase: Awaited<ReturnType<typeof createClient>>): Promise<boolean> {
  const { data, error } = await supabase.rpc("esop_signup_open");
  return !error && data === true;
}

/** 0419: in place of the create form while self sign-up is closed */
function ContactFirst() {
  return (
    <div className="esop-create">
      <h2>Get started with Founders Doc</h2>
      <p>New ESOP dashboards are set up with Founders Doc. Tell us a little about your company and your plan, and we will set yours up with you.</p>
      <Link className="e-btn g" href="/fd-esop#get-started">
        Contact Founders Doc to get started
      </Link>
    </div>
  );
}
