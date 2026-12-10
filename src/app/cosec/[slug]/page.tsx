import { notFound, redirect } from "next/navigation";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { getUser, isAdmin } from "@/lib/supabase/server";
import { DEMO_COSEC } from "@/lib/cosec/demo";
import { loadCompany } from "@/lib/cosec/load";
import CosecView from "../CosecView";
import "../cosec.css";

/**
 * A cosec client's dashboard: /cosec/<slug> (0364; first client: Clout
 * Kitchen's ESOP company). Signed-in people only; the database gives the
 * row only to Founders Doc admins and the company's own members (157).
 * /cosec/demo, or no Supabase (local preview): sample data, nothing saved.
 */

export const metadata = { title: "Cosec dashboard", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

const todaySg = () => new Date(Date.now() + 8 * 3_600_000).toISOString().slice(0, 10);

export default async function CosecClientPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!isSupabaseConfigured() || slug === "demo") return <CosecView company={DEMO_COSEC} today={todaySg()} team preview />;

  const user = await getUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(`/cosec/${slug}`)}`);
  const company = await loadCompany(slug);
  if (!company) notFound();
  return <CosecView company={company} today={todaySg()} team={await isAdmin()} />;
}
