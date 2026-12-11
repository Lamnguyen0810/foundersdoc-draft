import { supabasePublishableKey, supabaseUrl } from "@/lib/supabase/config";
import { emailsFor } from "@/lib/cosec/emails-store";
import Emails from "../sections/Emails";

export const metadata = { title: "Emails · Cosec dashboard", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

/** A client's emails (0374). The database decides which rows this login may read. */
export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const url = supabaseUrl();
  const key = supabasePublishableKey();
  return <Emails emails={await emailsFor(slug)} storage={url && key ? { url, key } : null} />;
}
