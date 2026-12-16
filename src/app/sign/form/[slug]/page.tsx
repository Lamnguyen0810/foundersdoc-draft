import { cookies, headers } from "next/headers";
import { after } from "next/server";
import { linkOpened } from "@/lib/sign/link-notify";
import { cleanMadeFor } from "@/lib/sign/link-who";
import { OPENED_DAYS, openedBefore, openedCookie, passOk, viewCookie, viewSecret } from "@/lib/sign/link-view";
import { getUser } from "@/lib/supabase/server";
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
  const found = await resolveLink((await params).slug).catch(() => null);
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
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ for?: string | string[] }>;
}) {
  const slug = (await params).slug;
  const h = await headers();
  const found = await resolveLink(slug).catch(() => null);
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
  /* 0381: who opened it, as far as that can be known. Someone signed in to FD AI (a team member trying
     the link) is named; the sign-in is only looked up when the browser carries one, so a client's visit
     costs nothing extra. Read here, because none of this can be read once the page has been sent. */
  const jar = await cookies();
  /* 0382: a link that asks who they are first: has this browser already said? */
  const gate = link.askFirst && !passOk(viewSecret(), link.slug, jar.get(viewCookie(link.slug))?.value);
  const signedIn = jar.getAll().some((c) => /^sb-.+-auth-token/.test(c.name));
  const user = signedIn ? await getUser().catch(() => null) : null;
  const who = {
    acceptLanguage: h.get("accept-language"),
    purpose: h.get("sec-purpose") ?? h.get("purpose") ?? h.get("x-purpose") ?? h.get("x-moz"),
    secFetchDest: h.get("sec-fetch-dest"),
    country: h.get("x-vercel-ip-country"),
    referer: h.get("referer"),
    host: h.get("x-forwarded-host") ?? h.get("host"),
    madeFor: cleanMadeFor((await searchParams).for),
    account: user?.email ? { email: user.email, name: (user.user_metadata as { full_name?: string } | null)?.full_name ?? null } : null,
    asked: gate,
  };
  /* 0397: once per browser */
  const again = openedBefore(jar.get(openedCookie(link.slug))?.value);
  if (!again) after(() => linkOpened(link, ip, ua, who));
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
      gate={gate}
      openedCookie={openedCookie(link.slug)}
      openedDays={OPENED_DAYS}
    />
  );
}
