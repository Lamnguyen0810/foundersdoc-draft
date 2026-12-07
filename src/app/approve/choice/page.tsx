import type { Metadata } from "next";
import { choiceWords, readChoice } from "@/lib/esop/email-choice";
import "../approve.css";

/**
 * /approve/choice?c=&r=&q=&a=&by=&n= (0343): the page behind a one-click answer in an ESOP email
 * ("Yes, include Jovelle", "Upgrade to Premium"). No login. Opening it records nothing (email scanners
 * open every link): only the button (a form POST to /api/esop/choice) tells Founders Doc, in Slack.
 */
export const metadata: Metadata = { title: "Your answer · Founders Doc", robots: { index: false, follow: false }, referrer: "no-referrer" };
export const dynamic = "force-dynamic";

export default async function ChoicePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const c = readChoice(sp);
  const done = sp.done === "1";
  const failed = sp.e === "1";
  const w = c ? choiceWords(c) : null;
  return (
    <main className="apv">
      <div className="apv-card">
        <div className="apv-top">
          <b>Founders Doc</b>
          <span>ESOP Administration</span>
        </div>
        {!c || !w ? (
          <section className="apv-body">
            <h1>This link isn&apos;t valid</h1>
            <p>Please use the button in the email, or simply reply to it and we&apos;ll take care of it.</p>
          </section>
        ) : done ? (
          <section className="apv-body">
            <p className="apv-ok">✅</p>
            <h1>Thank you</h1>
            <p>{w.done}</p>
            <p className="apv-small">You can close this page.</p>
          </section>
        ) : (
          <section className="apv-body">
            <p className="apv-eyebrow">ESOP · {c.ref}</p>
            <h1>{w.title}</h1>
            <p>{w.ask}</p>
            {failed && <p className="apv-err">That didn&apos;t go through. Please press the button again, or reply to the email.</p>}
            <form method="post" action="/api/esop/choice">
              {Object.entries({ c: c.company, r: c.ref, q: c.q, a: c.a, by: c.by, n: c.name }).map(([k, v]) => (
                <input key={k} type="hidden" name={k} value={v} />
              ))}
              <button className="apv-btn" type="submit">
                {w.button}
              </button>
            </form>
            <p className="apv-small">Founders Doc will be told straight away. No login needed.</p>
          </section>
        )}
      </div>
    </main>
  );
}
