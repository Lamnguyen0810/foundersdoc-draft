import { Suspense } from "react";
import type { Metadata } from "next";
import { signAccount } from "@/lib/sign/account";
import Home from "./Home";
import Landing from "./Landing";

/* 0402: foundersdoc.com/fd-sign is the link to give people. Signed out: FD Sign's front door (Landing);
   signed in: My documents, as before. The middleware lets this one address through (OPEN_DOORS). */
export async function generateMetadata(): Promise<Metadata> {
  return (await signAccount())
    ? { title: "My documents" }
    : { title: { absolute: "FD Sign · Get documents signed online | Founders Doc" }, description: "Send PDF or Word files for e-signature. S$1.80 per envelope, no monthly fee. Signers need no account." };
}
export const dynamic = "force-dynamic";

export default async function FdSignPage() {
  if (!(await signAccount())) return <Landing />;
  return (
    <Suspense>
      <Home />
    </Suspense>
  );
}
