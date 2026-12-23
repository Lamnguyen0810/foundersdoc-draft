import { notFound } from "next/navigation";
import { supabasePublishableKey, supabaseUrl } from "@/lib/supabase/config";
import { teamDocuments } from "@/lib/cosec/emails";
import { emailsFor } from "@/lib/cosec/emails-store";
import Generate from "../sections/Generate";
import { clientFile } from "../file";

export const metadata = { title: "Generate document · Cosec dashboard", robots: { index: false, follow: false } };

/** 0424: company secretarial papers filled in from the file. The team's only; a client's login never gets this page.
 *  0431: the documents of emails kept for the team only are passed too (as on Documents), so the constitution is
 *  found wherever it came in, and storage, so the constitution can be uploaded straight from "How will the AGM be held?". */
export default async function Page({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ doc?: string }> }) {
  const { slug } = await params;
  const { doc } = await searchParams;
  const { team, company } = await clientFile(slug, "/generate");
  if (!team) notFound();
  const url = supabaseUrl();
  const key = supabasePublishableKey();
  return <Generate initial={typeof doc === "string" ? doc : undefined} teamDocs={teamDocuments(await emailsFor(slug), company.name)} storage={url && key ? { url, key } : null} />;
}
