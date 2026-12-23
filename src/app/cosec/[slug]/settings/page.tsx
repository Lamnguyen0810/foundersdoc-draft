import { notFound } from "next/navigation";
import Settings from "../sections/Settings";
import { clientFile } from "../file";

export const metadata = { title: "Settings · Cosec dashboard", robots: { index: false, follow: false } };

/** Settings: the team's (and a self-kept dashboard's owner). 0434: a client's own login gets "page not found", as for the other team pages. */
export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { team, self } = await clientFile(slug, "/settings");
  if (!team && !self) notFound();
  return <Settings />;
}
