import { signForm } from "@/lib/sign/forms";
import FormClient from "./FormClient";
import "../../sign.css";

/**
 * 0347: an FD Sign link, /sign/form/<slug> (Rachel: "create a link for signing similar to the
 * power form (or better)"). Public: the client types their details here, then signs on the usual
 * signing page after confirming their email. The letters: lib/sign/forms.ts.
 */
export const metadata = {
  title: "Sign with Founders Doc — FD Sign",
  robots: { index: false, follow: false },
};

export default async function SignFormPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const form = signForm((await params).slug);
  if (!form) {
    return (
      <main className="fdsign">
        <div className="fs-empty">
          <h1>This link is not valid</h1>
          <p>
            Please check the link you were given, or email
            administrator@foundersdoc.com.
          </p>
        </div>
      </main>
    );
  }
  return (
    <FormClient
      slug={form.slug}
      heading={form.heading}
      intro={form.intro}
      pdf={`/${form.pdf}`}
      fdName={form.fdSignatory.name}
    />
  );
}
