import Link from "next/link";
import { notFound } from "next/navigation";
import { adminEmail } from "@/lib/sign/http";
import { wordMsStatus } from "@/lib/sign/word-exact";
import WordMs from "./WordMs";
import "../../../sign/sign.css";

/** /admin/sign/word (0405): connect the Microsoft account that makes exact copies of Word files. Admins only. */
export const metadata = { title: "FD Sign · Word files — Founders Doc", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function WordMsPage({ searchParams }: { searchParams: Promise<{ ms?: string }> }) {
  if (!(await adminEmail())) notFound();
  const [status, sp] = await Promise.all([wordMsStatus(), searchParams]);
  return (
    <main className="fdsign fs-adm" style={{ maxWidth: 720, margin: "0 auto", padding: "32px 16px" }}>
      <p style={{ margin: 0 }}>
        <Link href="/admin/sign">‹ FD Sign admin</Link>
      </p>
      <h1 style={{ margin: "12px 0 6px" }}>Exact copies of Word files</h1>
      <p style={{ marginTop: 0, opacity: 0.8 }}>
        When a sender uploads a Word file, Microsoft 365 turns it into a PDF exactly as it looks in Word. It works through one Founders Doc Microsoft account that signs in once here. The app can only use
        one private folder in that account&rsquo;s OneDrive, and each file is deleted straight after. If it&rsquo;s not connected or Microsoft doesn&rsquo;t answer, FD Sign uses its own converter, as before.
      </p>
      <WordMs initial={status} message={sp.ms ?? ""} />
    </main>
  );
}
