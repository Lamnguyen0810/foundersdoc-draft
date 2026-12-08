import { redirect } from "next/navigation";
import { signAccount } from "@/lib/sign/account";
import LinksHome from "./LinksHome";

/** 0348 · 0349: Signing links (our own PowerForms), for every FD Sign account. */
export const metadata = { title: "Signing links" };
export const dynamic = "force-dynamic";

export default async function LinksPage() {
  if (!(await signAccount())) redirect("/login?next=/fd-sign/links");
  return <LinksHome />;
}
