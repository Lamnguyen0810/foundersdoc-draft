import { headers } from "next/headers";
import { resolveLink } from "@/lib/sign/form-pdf";
import { senderName, signedNote } from "@/lib/sign/links";
import FormClient from "./FormClient";
import "../../sign.css";

/**
 * 0347 · 0348: an FD Sign link, /sign/form/<slug> (Rachel: "create a link for signing similar to the
 * power form (or better)"). Public: the person types their details here, then signs on the usual
 * signing page after confirming their email. Links are set up on the dashboard (/fd-sign/links).
 */
export const metadata = {
  title: "Sign with Founders Doc — FD Sign",
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

function Closed({ title, text }: { title: string; text: string }) {
  return (
    <main className="fdsign">
      <div className="fs-empty">
        <h1>{title}</h1>
        <p>{text}</p>
      </div>
    </main>
  );
}

export default async function SignFormPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const slug = (await params).slug;
  const h = await headers();
  const origin = `${h.get("x-forwarded-proto") ?? "https"}://${h.get("x-forwarded-host") ?? h.get("host") ?? "foundersdoc.com"}`;
  const found = await resolveLink(slug, origin).catch(() => null);
  if (found === "paused")
    return (
      <Closed
        title="This link is paused"
        text="Please ask the person who sent it for a new link."
      />
    );
  if (!found)
    return (
      <Closed
        title="This link is not valid"
        text="Please check the link you were given, or ask the person who sent it."
      />
    );
  const { link } = found;
  return (
    <FormClient
      slug={link.slug}
      heading={link.heading}
      intro={link.intro ?? "Please read and sign. It takes about 2 minutes."}
      pdf={`/api/sign/form/${encodeURIComponent(link.slug)}/pdf`}
      note={signedNote(link)}
      from={senderName(link)}
      askCompany={link.askCompany}
      docTitle={link.title}
    />
  );
}
