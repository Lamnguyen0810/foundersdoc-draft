import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { GUIDES, guideBySlug } from "@/lib/products/esign-guides";
import GuideView, { guideMetadata } from "../GuideView";

/** /e-signature/<guide> (0242): the FD Sign guides — how to sign a PDF online, electronic vs digital
 *  signatures, witnesses. The words are in lib/products/esign-guides.ts. */

export const dynamicParams = false;

export function generateStaticParams() {
  return GUIDES.map((g) => ({ guide: g.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ guide: string }> }): Promise<Metadata> {
  const g = guideBySlug((await params).guide);
  if (!g) return {};
  return guideMetadata(g);
}

export default async function GuidePage({ params }: { params: Promise<{ guide: string }> }) {
  const g = guideBySlug((await params).guide);
  if (!g) notFound();
  return <GuideView g={g} />;
}
