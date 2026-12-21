import { notFound } from "next/navigation";
import Generate from "../sections/Generate";
import { clientFile } from "../file";

export const metadata = { title: "Generate document · Cosec dashboard", robots: { index: false, follow: false } };

/** 0424: company secretarial papers filled in from the file. The team's only; a client's login never gets this page. */
export default async function Page({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ doc?: string }> }) {
  const { slug } = await params;
  const { doc } = await searchParams;
  const { team } = await clientFile(slug, "/generate");
  if (!team) notFound();
  return <Generate initial={typeof doc === "string" ? doc : undefined} />;
}
