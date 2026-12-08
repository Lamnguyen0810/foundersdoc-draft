import { redirect } from "next/navigation";
import { signAccount } from "@/lib/sign/account";
import { adminEmail } from "@/lib/sign/http";
import LinkWizard from "../LinkWizard";

/** 0348 · 0349: make a signing link, or change one (?slug=). Any FD Sign account. */
export const metadata = { title: "Signing link" };
export const dynamic = "force-dynamic";

export default async function EditLinkPage({
  searchParams,
}: {
  searchParams: Promise<{ slug?: string }>;
}) {
  const me = await signAccount();
  if (!me) redirect("/login?next=/fd-sign/links/edit");
  const slug = (await searchParams).slug;
  return (
    <LinkWizard
      slug={typeof slug === "string" && slug ? slug : null}
      me={{ name: me.name, email: me.email }}
      admin={!!(await adminEmail())}
    />
  );
}
