/**
 * 0343 (Rachel, 7 Dec 2026): one-click answers in an ESOP email ("Yes, include Jovelle", "Upgrade to Premium").
 * The person presses a button in the email, sees one confirm screen (email scanners open every link, so
 * opening it never records anything), and Founders Doc is told in the vesting's Slack thread.
 * Only the questions and answers listed here exist; names are plain words. Pure, so it can be tested.
 */
export interface Choice {
  company: string; // the dashboard's slug, e.g. "hitpay"
  ref: string; // the vesting, e.g. "B8-T2"
  q: "finance-copy" | "premium" | "plan";
  /* 0344: plan = which paid tier (Rachel, 7 Dec: three tiers; employees' own access is the top one) */
  a: "yes" | "no" | "standard" | "premium";
  by: string; // who answers, e.g. "Aditya"
  name: string; // who the copy is for (finance-copy), e.g. "Jovelle"
}

const WORD = /^[\p{L}][\p{L} .'-]{0,39}$/u;
const SLUG = /^[a-z0-9-]{2,40}$/;
const REF = /^B\d{1,3}-T\d{1,2}$/;

/** the choice in a button's link, or null when anything is off (no partial answers) */
export function readChoice(p: Record<string, string | string[] | undefined>): Choice | null {
  const v = (k: string) => {
    const x = p[k];
    return (Array.isArray(x) ? x[0] : (x ?? "")).trim();
  };
  const company = v("c").toLowerCase();
  const ref = v("r").toUpperCase();
  const q = v("q");
  const a = v("a");
  const by = v("by");
  const name = v("n");
  if (!SLUG.test(company) || !REF.test(ref) || !WORD.test(by)) return null;
  if (q === "finance-copy" && (a === "yes" || a === "no") && WORD.test(name)) return { company, ref, q, a, by, name };
  if (q === "premium" && a === "yes") return { company, ref, q, a, by, name: "" };
  if (q === "plan" && (a === "standard" || a === "premium")) return { company, ref, q, a, by, name: "" };
  return null;
}

/** the button's link, for the email */
export function choiceLink(origin: string, c: Choice): string {
  const u = new URLSearchParams({ c: c.company, r: c.ref, q: c.q, a: c.a, by: c.by, ...(c.name ? { n: c.name } : {}) });
  return `${origin}/approve/choice?${u.toString()}`;
}

/** what the confirm screen asks, and what it says afterwards */
export function choiceWords(c: Choice): { title: string; ask: string; button: string; done: string; slack: string } {
  if (c.q === "finance-copy" && c.a === "yes")
    return {
      title: `Send ${c.name} a copy?`,
      ask: `${c.name} will receive a copy of the signed Option Certificates for this vesting and for future vestings.`,
      button: `Yes, include ${c.name}`,
      done: `Thank you, ${c.by}. We'll send ${c.name} a copy of the signed certificates once everyone has signed, and for future vestings.`,
      slack: `📧 ${c.by} pressed *Yes, include ${c.name}* in the email: send ${c.name} a copy of the signed certificates (this vesting + future ones)`,
    };
  if (c.q === "finance-copy")
    return {
      title: `No copy for ${c.name}?`,
      ask: `Signed copies will keep going to the signers and Founders Doc only.`,
      button: "Confirm",
      done: `Thank you, ${c.by}. Noted: no copy will be sent to ${c.name}.`,
      slack: `📧 ${c.by} pressed *No, thank you* in the email: no copy of the signed certificates for ${c.name}`,
    };
  if (c.q === "plan") {
    const tier = c.a === "premium" ? "Premium" : "Standard";
    return {
      title: `Upgrade to ${tier}`,
      ask:
        c.a === "premium"
          ? "Premium includes downloads, the Excel export and each employee's own access. Founders Doc will be in touch with the details to set it up."
          : "Standard includes opening and downloading every document and the Excel export. Founders Doc will be in touch with the details to set it up.",
      button: "Confirm upgrade",
      done: `Thank you, ${c.by}. We'll be in touch shortly with the details to set up ${tier}.`,
      slack: `💎 ${c.by} requested *${tier}* in the email – please follow up with the details`,
    };
  }
  return {
    title: "Upgrade to Premium?",
    ask: "Founders Doc will be in touch with the details to set up Premium for your ESOP dashboard.",
    button: "Yes, I'm interested",
    done: `Thank you, ${c.by}. We'll be in touch shortly with the details to set up Premium.`,
    slack: `💎 ${c.by} pressed *Upgrade to Premium* in the email – please follow up with the details`,
  };
}
