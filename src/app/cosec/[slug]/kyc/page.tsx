import { notFound } from "next/navigation";
import Kyc from "../sections/Kyc";
import { clientFile } from "../file";

export const metadata = { title: "KYC (locked) · Cosec dashboard", robots: { index: false, follow: false } };

/** 0412: the team's locked KYC section. A client's login never gets this page. */
export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { team } = await clientFile(slug, "/kyc");
  if (!team) notFound();
  return <Kyc />;
}
