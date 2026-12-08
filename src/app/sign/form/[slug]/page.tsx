import { headers } from "next/headers";
import { after } from "next/server";
import { linkOpened } from "@/lib/sign/link-notify";
import { resolveLink } from "@/lib/sign/form-pdf";
import { linkIntro, senderName, signedNote, tabTitle } from "@/lib/sign/links";
import FormClient from "./FormClient";
import "../../sign.css";

/**
 * 0347 · 0348: an FD Sign link, /sign/form/<slug> (Rachel: "create a link for signing similar to the
 * power form (or better)"). Public: the person types their details here, then signs on the usual
 * signing page after confirming their email. Links are set up on the dashboard (/fd-sign/links).
 * 0350: a Slack line when someone opens it (lib/sign/link-notify.ts).
 */
/* 0350: the tab says who it is from and what it is, e.g. "Founders Doc | Letter of Engagement" */
export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const found = await resolveLink(
    (await params).slug,
    "https://foundersdoc.com",
  ).catch(() => null);
  const title =
    found && found !== "paused" && found !== "waiting"
      ? tabTitle(senderName(found.link), found.link.heading)
      : "Sign with FD Sign";
  return {
    title: { absolute: title },
    robots: { index: false, follow: false },
  };
}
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
  /* 0353: waiting for someone to sign it once first */
  if (found === "waiting")
    return <Closed title="This link isn't ready yet" text="It's waiting for the sender to sign it first. Please try again a little later, or ask the person who sent it." />;
  if (!found)
    return (
      <Closed
        title="This link is not valid"
        text="Please check the link you were given, or ask the person who sent it."
      />
    );
  const { link } = found;
  /* 0350: "when someone clicks can we get notified" (link previews and bots are left out) */
  const ip =
    (h.get("x-forwarded-for") ?? "").split(",")[0].trim() || h.get("x-real-ip");
  const ua = h.get("user-agent");
  after(() => linkOpened(link, ip, ua));
  return (
    <FormClient
      slug={link.slug}
      heading={link.heading}
      intro={link.intro ?? linkIntro(link)}
      pdf={`/api/sign/form/${encodeURIComponent(link.slug)}/pdf`}
      note={signedNote(link)}
      from={senderName(link)}
      fromFd={link.fromFd || !link.owner}
      contact={
        link.fromFd || !link.owner
          ? "administrator@foundersdoc.com"
          : link.owner.email
      }
      pages={link.pageCount}
      askCompany={link.askCompany}
      docTitle={link.title}
    />
  );
}
