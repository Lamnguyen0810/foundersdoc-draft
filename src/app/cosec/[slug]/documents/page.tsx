import { supabasePublishableKey, supabaseUrl } from "@/lib/supabase/config";
import { teamDocuments } from "@/lib/cosec/emails";
import { emailsFor } from "@/lib/cosec/emails-store";
import { clientFile } from "../file";
import Documents from "../sections/Documents";

export const metadata = { title: "Documents · Cosec dashboard", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

/**
 * Documents. 0374: the team also sees the documents of emails kept for the
 * team only. Those are worked out here from the emails and are never written
 * on the client's file, so a client's login cannot read them.
 */
export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { team, company } = await clientFile(slug, "/documents");
  const url = supabaseUrl();
  const key = supabasePublishableKey();
  return <Documents teamDocs={team ? teamDocuments(await emailsFor(slug), company.name) : []} storage={url && key ? { url, key } : null} />;
}
