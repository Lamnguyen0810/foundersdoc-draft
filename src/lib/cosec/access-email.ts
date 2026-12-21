/**
 * The email that invites a client to open their Cosec dashboard without a password (0383).
 *
 * The same sign-in as the ESOP dashboard (0264, 0266), so a client learns it once: the invitation carries
 * NO sign-in at all. Its button opens /cosec/access, where the person types their email and gets a 6-digit
 * code at that address. A forwarded invitation is useless to anyone who cannot read that inbox.
 *
 * The email says how to log in, step by step, what is on the dashboard, and how to come back to it. It is laid
 * out as our other client emails are: the logo, a dark band with what the email is, bordered cards, the sign-off.
 * Pure, so it can be previewed and tested on its own.
 */

const ASSETS = "https://foundersdoc.com/email/hitpay-esop";
/** The Cosec emails' own pictures (public/email/cosec). */
export const COSEC_HERO = "https://foundersdoc.com/email/cosec/hero.gif";
const FONT = "Inter,-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
const esc = (v: string) => v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const plain = (c?: string | null) => (c ?? "").replace(/\s*\(test\)\s*/i, "").trim();

/** How long the 6-digit code works, as the sign-in page gives it. */
export const COSEC_CODE_MINUTES = 60;

/** "FD x Acme Cosec"; "Founders Doc Cosec" when no short name is known. The short name is the one the
 *  client is known by, not the registered name (which goes in the email itself). */
export const cosecTag = (shortName?: string | null) => (plain(shortName) ? `FD x ${plain(shortName)} Cosec` : "Founders Doc Cosec");

/** How to log in, in order, in the words the sign-in page itself uses. The same in the HTML and the plain text.
 *  Each step is drawn with a small copy of the thing to press or fill in, so nobody has to guess what to look for. */
export const COSEC_ACCESS_STEPS = [
  ["Open the sign-in page", "Press this button. It opens our secure sign-in page."],
  ["Ask for your code", "Your email address is already filled in there. Press “Email me a code”."],
  ["Enter the 6 digits", "The code arrives in a second email within a minute. Type it in and your dashboard opens."],
] as const;

/** What a client finds on the dashboard: the pages of the client's own menu, and the page each tile opens. */
export const COSEC_ACCESS_PAGES = [
  ["Overview", "Your next deadline and anything waiting on you, at a glance.", ""],
  ["Deadlines and filings", "Each filing for the year (AGM, annual return, tax), when it is due and whether it is done.", "deadlines"],
  ["People and shares", "Your current directors, company secretary and shareholders, with each shareholding.", "people"],
  ["Registers", "Your statutory registers, ready to download for a bank, an investor or an auditor.", "registers"],
  ["Documents", "Your latest ACRA Business Profile and company documents, sorted by type, with earlier versions kept.", "documents"],
  ["Emails", "Our emails with you on company secretarial matters, with their attachments.", "emails"],
  ["Requests", "Ask us for a change, such as a new director or a share transfer, and see where it stands.", "requests"],
  ["Billing", "Our invoices to the company and whether each one is paid.", "billing"],
] as const;
/** The pages a sign-in may go straight to (the tiles' links): /cosec/access?go=documents. */
export const COSEC_GO = COSEC_ACCESS_PAGES.map((p) => p[2]).filter(Boolean) as string[];

const HERO = `Geist,${FONT}`;
/** A small grey heading above a section, typed in capitals (Outlook ignores text-transform). */
const label = (t: string) => `<p style="margin:0;font-family:${FONT};font-size:11px;line-height:16px;font-weight:bold;letter-spacing:1.6px;color:#8a8a86;">${esc(t.toUpperCase())}</p>`;
/** A bordered card, as in our other emails. */
const card = (inner: string, pad = "6px 22px") =>
  `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;border:1px solid #e7e6e1;border-radius:10px;"><tr><td style="padding:${pad};">${inner}</td></tr></table>`;
/** Rows of "name | what it is", one under the other with a fine line between: easy to run an eye down. On a
 *  phone the name sits above its line instead of beside it, so the text keeps the full width. */
const rows = (items: ReadonlyArray<readonly [string, string]>, raw = false) =>
  `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;">${items
    .map(
      ([t, d], i) => `<tr>
<td class="k" width="34%" valign="top" style="width:34%;padding:13px 14px 13px 0;${i ? "border-top:1px solid #ecebe6;" : ""}font-family:${FONT};font-size:14px;line-height:21px;font-weight:600;color:#161616;">${esc(t)}</td>
<td class="v" valign="top" style="padding:13px 0;${i ? "border-top:1px solid #ecebe6;" : ""}font-family:${FONT};font-size:14px;line-height:21px;color:#555555;word-break:break-word;overflow-wrap:anywhere;">${raw ? d : esc(d)}</td></tr>`,
    )
    .join("\n")}</table>`;

/** Two tiles a row, each a page of the dashboard: a gold mark, the page's name, one line on what it is for.
 *  On a phone they stack. */
const tiles = (items: ReadonlyArray<readonly [string, string, string]>, href: (go: string) => string) => {
  /* The border is on the cell itself, so two tiles in a row are always the same height. The widths are on the
     cells (49% · 2% · 49%), never in a <colgroup>: some mail apps drop an empty <col> and the columns slip. The
     name and the line are both links, as plain inline links: a block-level link is not kept everywhere. */
  const tile = ([t, d, go]: readonly [string, string, string]) => {
    const to = esc(href(go));
    return `<td class="t" width="49%" valign="top" style="width:49%;border:1px solid #e7e6e1;border-radius:10px;padding:15px 16px 16px 16px;font-family:${FONT};">
<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td width="22" height="3" bgcolor="#f2c14e" style="width:22px;height:3px;background-color:#f2c14e;border-radius:2px;font-size:1px;line-height:1px;">&nbsp;</td></tr></table>
<p style="margin:10px 0 0 0;font-size:14.5px;line-height:20px;font-weight:600;color:#161616;"><a href="${to}" style="color:#161616;text-decoration:none;">${esc(t)}&nbsp;<span style="color:#b9b8b2;font-weight:400;">&rarr;</span></a></p>
<p style="margin:4px 0 0 0;font-size:13px;line-height:19px;color:#666666;"><a href="${to}" style="color:#666666;text-decoration:none;">${esc(d)}</a></p></td>`;
  };
  const gap = `<td class="gap" width="2%" style="width:2%;font-size:1px;line-height:1px;">&nbsp;</td>`;
  const out: string[] = [];
  for (let i = 0; i < items.length; i += 2) {
    if (i) out.push(`<tr class="gap"><td colspan="3" height="10" style="height:10px;font-size:1px;line-height:1px;">&nbsp;</td></tr>`);
    out.push(`<tr>${tile(items[i])}${gap}${items[i + 1] ? tile(items[i + 1]) : `<td class="gap" width="49%" style="width:49%;">&nbsp;</td>`}</tr>`);
  }
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="tl" style="width:100%;">${out.join("\n")}</table>`;
};

/** A quiet tinted panel for the small print: a bold lead and its line, one under the other. */
const panel = (items: ReadonlyArray<readonly [string, string]>, raw = false) =>
  `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#f6f6f4" style="width:100%;background-color:#f6f6f4;border-radius:10px;"><tr><td style="padding:8px 20px;">${items
    .map(([t, d], i) => `<p style="margin:0;padding:11px 0;${i ? "border-top:1px solid #e7e6e1;" : ""}font-family:${FONT};font-size:13.5px;line-height:20px;color:#555555;word-break:break-word;overflow-wrap:anywhere;"><b style="font-weight:600;color:#161616;">${esc(t)}</b>&nbsp;&nbsp;${raw ? d : esc(d)}</p>`)
    .join("\n")}</td></tr></table>`;

/** The outside of every Cosec email: the logo, a dark band with what the email is, the body, the sign-off. */
/** `top`: rows to put under the logo instead of the dark band (the access email's picture). */
export function cosecFrame(p: { title: string; preheader: string; eyebrow?: string; hero?: string; sub?: string; top?: string; body: string; after?: string }) {
  return `<!DOCTYPE html>
<html lang="en" xmlns="http://www.w3.org/1999/xhtml"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="x-apple-disable-message-reformatting"><meta name="color-scheme" content="light only"><meta name="supported-color-schemes" content="light only">
<title>${esc(p.title)}</title>
<style>body{margin:0;padding:0;width:100% !important;-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%;}table{border-collapse:separate;}img{border:0;outline:none;text-decoration:none;display:block;}p{margin:0;}
@media (max-width:480px){.px{padding-left:20px !important;padding-right:20px !important;}.hero{font-size:24px !important;line-height:30px !important;}.k,.v,.t{display:block !important;width:auto !important;}.tl,.tl tbody,.tl tr{display:block !important;width:100% !important;}.t{margin:0 0 10px 0 !important;box-sizing:border-box !important;}.gap,.tl tr.gap{display:none !important;}.k{padding:13px 0 2px 0 !important;}.v{padding:0 0 13px 0 !important;border-top:0 !important;}}</style></head>
<body style="margin:0;padding:0;background-color:#f6f6f4;">
<div style="display:none;max-height:0;overflow:hidden;font-size:1px;line-height:1px;color:#f6f6f4;">${esc(p.preheader)}&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#f6f6f4" style="width:100%;background-color:#f6f6f4;"><tr><td align="center" style="padding:24px 8px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#ffffff" style="width:100%;max-width:600px;background-color:#ffffff;border:1px solid #ebebe8;">

<tr><td class="px" style="padding:24px 32px;"><img src="${ASSETS}/fd-logo.png" width="150" height="28" alt="Founders Doc" style="display:block;width:150px;height:28px;"></td></tr>

${
    p.top ??
    `<tr><td class="px" bgcolor="#161616" style="background-color:#161616;padding:30px 32px;font-family:${FONT};">
<p style="margin:0;font-size:11px;line-height:16px;font-weight:bold;letter-spacing:1.6px;color:#f2c14e;">${esc((p.eyebrow ?? "").toUpperCase())}</p>
<p class="hero" style="margin:10px 0 0 0;font-family:${HERO};font-size:26px;line-height:32px;font-weight:bold;letter-spacing:-0.6px;color:#ffffff;">${esc(p.hero ?? "")}</p>
${p.sub ? `<p style="margin:6px 0 0 0;font-size:14px;line-height:21px;color:#bdbdb8;">${esc(p.sub)}</p>` : ""}</td></tr>`
  }

${p.body}

<tr><td class="px" style="padding:30px 32px 0 32px;font-family:${FONT};font-size:15px;line-height:23px;color:#666666;">
<p style="margin:0 0 18px 0;">Should you have any questions, please reply to this email.</p>
<p style="margin:0;">Kind regards,</p><p style="margin:0;font-weight:bold;color:#161616;">Founders Doc</p></td></tr>
${p.after ?? ""}
<tr><td class="px" style="padding:26px 32px 0 32px;"><a href="https://foundersdoc.com" style="text-decoration:none;"><img src="${ASSETS}/button.png" width="176" height="42" alt="foundersdoc.com" style="display:block;width:176px;height:42px;"></a></td></tr>

<tr><td class="px" style="padding:26px 32px 28px 32px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
<td style="border-top:1px solid #ebebe8;padding-top:18px;font-family:${FONT};font-size:10px;line-height:15px;color:#9a9a96;">
<b style="color:#666666;">Confidentiality notice:</b> This message is intended only for the individual or entity to which it is addressed and may contain privileged and confidential information. If you are not the intended recipient, please notify us by return email, delete this message, and do not disseminate, distribute or copy any information contained herein.</td></tr></table></td></tr>

</table></td></tr></table></body></html>`;
}

/** A section of an email: a small heading, then a card of rows. Also used for the review notes on a draft. */
export function cosecSection(title: string, items: ReadonlyArray<readonly [string, string]>, opts: { note?: string; raw?: boolean } = {}) {
  return `<tr><td class="px" style="padding:30px 32px 0 32px;">
${label(title)}
${opts.note ? `<p style="margin:6px 0 0 0;font-family:${FONT};font-size:13px;line-height:20px;color:#8a8a86;">${esc(opts.note)}</p>` : ""}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;margin-top:12px;"><tr><td>${card(rows(items, opts.raw))}</td></tr></table></td></tr>`;
}

/** The invitation: a button to the sign-in page (with the email filled in). It signs nobody in by itself.
 *  `heroSrc`: where the picture is read from, when it travels inside the email itself (a draft sent by hand). */
export function cosecAccessEmail(p: { company: string; shortName?: string | null; email: string; name?: string | null; origin?: string; after?: string; heroSrc?: string }) {
  const company = plain(p.company) || "your company";
  /* 0423 (Rachel, 21 Dec 2026): the sign-in link people see is /fd-cosec/clients-access (the same page as /cosec/access) */
  const page = `${p.origin ?? "https://foundersdoc.com"}/fd-cosec/clients-access?email=${encodeURIComponent(p.email)}`;
  const bare = page.split("?")[0];
  const shown = bare.replace(/^https?:\/\//, "");
  const subject = `${cosecTag(p.shortName)}: Your Dashboard Access`;
  const dear = `Dear ${plain(p.name) || "Client"},`;
  const intro = `We have set up a company secretarial dashboard for ${company}${/\.$/.test(company) ? "" : "."} It brings the company’s filing deadlines, statutory records, documents and our correspondence with you together in one secure place, and is kept up to date by our team.`;
  const notes: Array<[string, string]> = [
    /* 0394 (Rachel: "we ask them for the code"): the code is typed on our sign-in page, so the warning is about anyone asking for it elsewhere */
    ["Your code", `Enter it on the sign-in page. It works once and expires after ${COSEC_CODE_MINUTES} minutes. Founders Doc staff will never ask you for it by phone, email or message, so please keep it to yourself.`],
    ["Coming back", `Go to ${shown} and follow steps 2 and 3.`],
    ["Who can log in", "Only the email addresses we have invited. If a colleague needs access, reply to this email and we will add them."],
    ["Making changes", "You can view and download everything. To change a record, send us a request from the dashboard or reply to this email."],
  ];
  /* a small copy of what each step asks for: the button itself, the page's own button, six boxes for the code */
  /* 0389: a button that reads as a button in every mail app. It keeps its own width (not a bar across the
     email), the room around its words is on the cell (classic Outlook ignores it on a link), and a darker lower
     edge lifts it even where round corners are dropped. Classic Outlook draws the rounded one in its own
     language; if a mail app strips those comments, the table version is simply the one shown. */
  const cta = (text: string, dark = false, align: "left" | "center" = "left") => {
    const fill = dark ? "#161616" : "#f2c14e";
    const edge = dark ? "#000000" : "#c99a2c";
    const ink = dark ? "#ffffff" : "#161616";
    return `<!--[if mso]><v:roundrect xmlns:v="urn:schemas-microsoft-com:vml" xmlns:w="urn:schemas-microsoft-com:office:word" href="${esc(page)}" style="height:50px;v-text-anchor:middle;width:270px;" arcsize="22%" strokecolor="${edge}" strokeweight="1px" fillcolor="${fill}"><w:anchorlock/><center style="font-family:Arial,Helvetica,sans-serif;font-size:16px;font-weight:bold;color:${ink};">${text} &rarr;</center></v:roundrect><![endif]-->
<!--[if !mso]><!-- --><table role="presentation" cellpadding="0" cellspacing="0" border="0"${align === "center" ? ' align="center" style="margin:0 auto;"' : ""}><tr>
<td align="center" bgcolor="${fill}" style="background-color:${fill};border:1px solid ${edge};border-bottom:3px solid ${edge};border-radius:10px;padding:13px 30px 12px 30px;mso-padding-alt:13px 30px 12px 30px;">
<a href="${esc(page)}" style="display:inline-block;font-family:${FONT};font-size:16px;line-height:24px;font-weight:bold;color:${ink};text-decoration:none;white-space:nowrap;">${text} &rarr;</a></td></tr></table><!--<![endif]-->`;
  };
  const pill = `<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td bgcolor="#161616" style="background-color:#161616;border-radius:8px;padding:8px 14px;font-family:${FONT};font-size:12.5px;line-height:18px;font-weight:bold;color:#ffffff;white-space:nowrap;">Email me a code</td></tr></table>`;
  const boxes = `<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>${Array.from({ length: 6 }, () => `<td width="30" height="36" align="center" valign="middle" style="width:30px;height:36px;border:1px solid #d9d8d3;border-radius:7px;font-family:'Courier New',Courier,monospace;font-size:18px;line-height:36px;color:#c4c3be;">&bull;</td><td width="6" style="width:6px;font-size:1px;line-height:1px;">&nbsp;</td>`).join("")}</tr></table>`;
  const seen = [cta("Open the dashboard"), pill, boxes];
  /* the numbered gold discs are the ones our other emails use */
  const steps = COSEC_ACCESS_STEPS.map(
    ([t, d], i) => `<tr>
<td width="50" valign="top" style="width:50px;padding-top:${i ? 24 : 0}px;"><img src="${ASSETS}/step-${i + 1}.png" width="34" height="34" alt="${i + 1}" style="display:block;width:34px;height:34px;"></td>
<td valign="top" style="padding-top:${i ? 28 : 4}px;font-family:${FONT};">
<p style="margin:0 0 4px 0;font-family:${HERO};font-size:17px;line-height:24px;font-weight:bold;letter-spacing:-0.3px;color:#161616;">${esc(t)}</p>
<p style="margin:0 0 12px 0;font-size:14.5px;line-height:22px;color:#666666;">${esc(d)}</p>
${seen[i]}</td></tr>`,
  ).join("\n");
  const top = `<tr><td style="border-top:1px solid #ecebe6;border-bottom:1px solid #ecebe6;font-size:0;line-height:0;">
<a href="${esc(page)}" style="text-decoration:none;"><img src="${esc(p.heroSrc ?? COSEC_HERO)}" width="600" alt="Welcome. Your company secretarial dashboard is ready." style="display:block;width:100%;max-width:600px;height:auto;font-family:${FONT};font-size:20px;line-height:28px;color:#161616;"></a></td></tr>`;
  const body = `<tr><td class="px" style="padding:28px 32px 0 32px;font-family:${FONT};font-size:15px;line-height:23px;color:#666666;">
<p style="margin:0 0 14px 0;color:#161616;">${esc(dear)}</p>
<p style="margin:0;">${esc(intro)}</p></td></tr>

<tr><td class="px" style="padding:30px 32px 0 32px;">
${label("Log in, in three steps")}
<p style="margin:6px 0 0 0;font-family:${FONT};font-size:13px;line-height:20px;color:#8a8a86;">About one minute. No password is needed.</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;margin-top:12px;"><tr><td>${card(
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;">
${steps}
</table>`,
    "22px 22px 24px 22px",
  )}</td></tr></table></td></tr>

<tr><td class="px" style="padding:30px 32px 0 32px;">
${label("Inside your dashboard")}
<p style="margin:6px 0 0 0;font-family:${FONT};font-size:13px;line-height:20px;color:#8a8a86;">Press any tile to go straight to that page. You will sign in first.</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;margin-top:12px;"><tr><td>${tiles(COSEC_ACCESS_PAGES, (go) => (go ? `${page}&go=${go}` : page))}</td></tr></table></td></tr>

<tr><td class="px" style="padding:20px 32px 0 32px;">
${label("Good to know")}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;margin-top:12px;"><tr><td>${panel(
    notes.map(([t, d]) => [t, t === "Coming back" ? `Go to <a href="${esc(bare)}" style="color:#161616;">${esc(shown)}</a> and follow steps 2 and 3.` : esc(d)] as const),
    true,
  )}</td></tr></table></td></tr>

<tr><td class="px" align="center" style="padding:24px 32px 0 32px;">${cta("Open the dashboard", true, "center")}</td></tr>`;
  const html = cosecFrame({
    title: subject,
    preheader: `The company secretarial dashboard for ${company} is ready. Log in, in three steps.`,
    top,
    body,
    after: p.after,
  });
  const text = [
    dear,
    "",
    intro,
    "",
    "LOG IN, IN THREE STEPS (about one minute, no password)",
    ...COSEC_ACCESS_STEPS.map(([t, d], i) => `${i + 1}. ${t}. ${i === 0 ? `Open this link: ${page}` : d}`),
    "",
    "INSIDE YOUR DASHBOARD",
    ...COSEC_ACCESS_PAGES.map(([t, d]) => `- ${t}: ${d}`),
    "",
    "GOOD TO KNOW",
    ...notes.map(([t, d]) => `- ${t}. ${d}`),
    "",
    "Should you have any questions, please reply to this email.",
    "",
    "Kind regards,",
    "Founders Doc",
  ].join("\n");
  return { subject, html, text };
}

/** The 6-digit code, in the subject too, so it can be read off a phone's notification. */
export function cosecCodeEmail(p: { company: string; shortName?: string | null; code: string }) {
  const company = plain(p.company) || "your company";
  const subject = `${cosecTag(p.shortName)}: Your Sign-in Code ${p.code}`;
  const body = `<tr><td class="px" style="padding:28px 32px 0 32px;font-family:${FONT};font-size:15px;line-height:23px;color:#666666;">
<p style="margin:0;">Enter this code on the sign-in page to open the company secretarial dashboard for ${esc(company)}${/\.$/.test(company) ? "" : "."}</p></td></tr>
<tr><td class="px" style="padding:20px 32px 0 32px;">${card(
    `<p style="margin:0;font-family:${FONT};font-size:11px;line-height:16px;font-weight:bold;letter-spacing:1.4px;color:#8a8a86;">YOUR 6-DIGIT CODE</p>
<p style="margin:8px 0 0 0;font-family:'Courier New',Courier,monospace;font-size:34px;line-height:40px;font-weight:bold;letter-spacing:8px;color:#161616;">${esc(p.code)}</p>`,
    "20px 22px",
  )}</td></tr>
<tr><td class="px" style="padding:16px 32px 0 32px;font-family:${FONT};font-size:14px;line-height:21px;color:#666666;">
<p style="margin:0;">Enter it on the sign-in page. It works once and expires after ${COSEC_CODE_MINUTES} minutes. Founders Doc staff will never ask you for it by phone, email or message, so please keep it to yourself.</p>
<p style="margin:10px 0 0 0;">If you did not ask for a code, you can ignore this email: nobody can sign in without it.</p></td></tr>`;
  const html = cosecFrame({ title: subject, preheader: `Your sign-in code is ${p.code}.`, eyebrow: "Company secretarial dashboard", hero: "Your sign-in code", sub: company, body });
  const text = [
    `Your sign-in code: ${p.code}`,
    "",
    `Enter it on the sign-in page to open the company secretarial dashboard for ${company}${/\.$/.test(company) ? "" : "."} The code works once and expires after ${COSEC_CODE_MINUTES} minutes.`,
    "",
    "Founders Doc staff will never ask you for the code by phone, email or message, so please keep it to yourself. If you did not ask for a code, you can ignore this email.",
    "",
    "Should you have any questions, please reply to this email.",
    "",
    "Kind regards,",
    "Founders Doc",
  ].join("\n");
  return { subject, html, text };
}
