import { redirect } from "next/navigation";
import { adminEmail } from "@/lib/sign/http";
import LinkWizard from "../LinkWizard";

/** 0348: make an FD Sign link, or change one (?slug=). Founders Doc admins only. */
export const metadata = { title: "Signing link" };
export const dynamic = "force-dynamic";

export default async function EditLinkPage({
  searchParams,
}: {
  searchParams: Promise<{ slug?: string }>;
}) {
  if (!(await adminEmail())) redirect("/fd-sign");
  const slug = (await searchParams).slug;
  return <LinkWizard slug={typeof slug === "string" && slug ? slug : null} />;
}
