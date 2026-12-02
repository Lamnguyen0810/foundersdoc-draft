import { MANAGED } from "@/lib/products/managed-signing";
import GuideView, { guideMetadata } from "../GuideView";

/** /e-signature/managed-signing (0327): Founders Doc runs the signing for the client. The words and
 *  prices are in lib/products/managed-signing.ts. */
export const metadata = guideMetadata(MANAGED);

export default function ManagedSigningPage() {
  return <GuideView g={MANAGED} />;
}
