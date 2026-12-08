import { redirect } from "next/navigation";
import { adminEmail } from "@/lib/sign/http";
import LinksHome from "./LinksHome";

/** 0348: FD Sign links (our own PowerForms), for Founders Doc admins. */
export const metadata = { title: "Signing links" };
export const dynamic = "force-dynamic";

export default async function LinksPage() {
  if (!(await adminEmail())) redirect("/fd-sign");
  return <LinksHome />;
}
