/**
 * The email that invites a client to open their Cosec dashboard without a password (0383).
 *
 * The same sign-in as the ESOP dashboard (0264, 0266), so a client learns it once: the invitation carries
 * NO sign-in at all. Its button opens /cosec/access, where the person types their email and gets a 6-digit
 * code at that address. A forwarded invitation is useless to anyone who cannot read that inbox.
 *
 * The email says how to log in, step by step, what is on the dashboard, and how to come back to it.
 * Pure, so it can be previewed and tested on its own.
 */

const ASSETS = "https://foundersdoc.com/email/hitpay-esop";
const FONT = "Inter,-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
const esc = (v: string) => v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const plain = (c?: string | null) => (c ?? "").replace(/\s*\(test\)\s*/i, "").trim();

/** How long the 6-digit code works, as the sign-in page gives it. */
export const COSEC_CODE_MINUTES = 60;

/** "FD x Acme Cosec"; "Founders Doc Cosec" when no short name is known. The short name is the one the
 *  client is known by, not the registered name (which goes in the email itself). */
export const cosecTag = (shortName?: string | null) => (plain(shortName) ? `FD x ${plain(shortName)} Cosec` : "Founders Doc Cosec");

/** How to log in, in order. The same words in the email's HTML and its plain text. */
export const COSEC_ACCESS_STEPS = [
  ["Press “Open the dashboard”", "The button is just below these steps."],
  ["Confirm your email address", "Please use the address this email was sent to."],
  ["Enter the 6-digit code", "We will send the code to that address straight away."],
  ["Your dashboard opens", "No password is needed."],
] as const;

/** What a client finds on the dashboard: the pages of the client's own menu. */
export const COSEC_ACCESS_PAGES = [
  ["Overview", "Your next deadline and anything waiting on you, at a glance."],
  ["Deadlines and filings", "Each filing for the year (AGM, annual return, tax), when it is due and whether it is done."],
  ["People and shares", "Your current directors, company secretary and shareholders, with each shareholding."],
  ["Registers", "Your statutory registers, ready to download for a bank, an investor or an auditor."],
  ["Documents", "Your latest ACRA Business Profile and company documents, sorted by type, with earlier versions kept."],
  ["Emails", "Our emails with you on company secretarial matters, with their attachments."],
  ["Requests", "Ask us for a change, such as a new director or a share transfer, and see where it stands."],
  ["Billing", "Our invoices to the company and whether each one is paid."],
] as const;

const label = (t: string) => `<p style="margin:0;font-family:${FONT};font-size:11px;line-height:16px;font-weight:bold;letter-spacing:1.2px;color:#9a9a96;">${esc(t.toUpperCase())}</p>`;

/** The invitation: a button to the sign-in page (with the email filled in). It signs nobody in by itself. */
export function cosecAccessEmail(p: { company: string; shortName?: string | null; email: string; name?: string | null; origin?: string }) {
  const company = plain(p.company) || "your company";
  const page = `${p.origin ?? "https://foundersdoc.com"}/cosec/access?email=${encodeURIComponent(p.email)}`;
  const bare = page.split("?")[0];
  const shown = bare.replace(/^https?:\/\//, "");
  const subject = `${cosecTag(p.shortName)}: Your Dashboard Access`;
  const dear = `Dear ${plain(p.name) || "Client"},`;
  const intro = `We have set up a company secretarial dashboard for ${company}${/\.$/.test(company) ? "" : "."} It brings the company’s filing deadlines, statutory records, documents and our correspondence with you together in one secure place, and is kept up to date by our team.`;
  const notes: Array<[string, string]> = [
    ["Your code", `It works once and expires after ${COSEC_CODE_MINUTES} minutes. We will never ask you for it, so please do not share it.`],
    ["Who can log in", "Only the email addresses we have invited. If a colleague needs access, reply to this email and we will add them."],
    ["Making changes", "You can view and download everything. To change a record, send us a request from the dashboard or reply to this email."],
  ];
  const steps = COSEC_ACCESS_STEPS.map(
    ([t, d], i) => `<tr>
<td width="28" valign="top" style="width:28px;padding:0 12px ${i === COSEC_ACCESS_STEPS.length - 1 ? 0 : 14}px 0;"><table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td width="28" height="28" align="center" valign="middle" bgcolor="#161616" style="width:28px;height:28px;background-color:#161616;border-radius:14px;font-family:${FONT};font-size:13px;line-height:28px;font-weight:bold;color:#ffffff;">${i + 1}</td></tr></table></td>
<td valign="top" style="padding:0 0 ${i === COSEC_ACCESS_STEPS.length - 1 ? 0 : 14}px 0;font-family:${FONT};font-size:15px;line-height:22px;color:#161616;"><b>${esc(t)}</b><br><span style="font-size:13px;line-height:20px;color:#666666;">${esc(d)}</span></td></tr>`,
  ).join("\n");
  const pages = COSEC_ACCESS_PAGES.map(
    ([t, d], i) => `<tr><td style="padding:${i ? 10 : 0}px 0 ${i === COSEC_ACCESS_PAGES.length - 1 ? 0 : 10}px 0;${i ? "border-top:1px solid #ecebe6;" : ""}font-family:${FONT};font-size:14px;line-height:21px;color:#666666;"><b style="color:#161616;">${esc(t)}</b><br>${esc(d)}</td></tr>`,
  ).join("\n");
  const html = `<!DOCTYPE html>
<html lang="en" xmlns="http://www.w3.org/1999/xhtml"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="x-apple-disable-message-reformatting"><meta name="color-scheme" content="light only"><meta name="supported-color-schemes" content="light only">
<title>${esc(subject)}</title>
<style>body{margin:0;padding:0;width:100% !important;-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%;}table{border-collapse:collapse;}img{border:0;outline:none;text-decoration:none;display:block;}p{margin:0;}
@media (max-width:480px){.px{padding-left:20px !important;padding-right:20px !important;}.hero{font-size:24px !important;line-height:30px !important;}}</style></head>
<body style="margin:0;padding:0;background-color:#f6f6f4;">
<div style="display:none;max-height:0;overflow:hidden;font-size:1px;line-height:1px;color:#f6f6f4;">The company secretarial dashboard for ${esc(company)} is ready. How to log in is inside.&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#f6f6f4" style="width:100%;background-color:#f6f6f4;"><tr><td align="center" style="padding:24px 8px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#ffffff" style="width:100%;max-width:600px;background-color:#ffffff;border:1px solid #ebebe8;">
<tr><td class="px" style="padding:24px 32px;border-bottom:1px solid #ecebe6;"><img src="${ASSETS}/fd-logo.png" width="150" height="28" alt="Founders Doc" style="display:block;width:150px;height:28px;"></td></tr>

<tr><td class="px" style="padding:32px 32px 0 32px;font-family:${FONT};">
${label("Company secretarial dashboard")}
<p class="hero" style="margin:8px 0 0 0;font-size:28px;line-height:34px;font-weight:bold;letter-spacing:-0.4px;color:#161616;">Your dashboard is ready</p>
<p style="margin:6px 0 0 0;font-size:15px;line-height:22px;color:#666666;">${esc(company)}</p>
<p style="margin:24px 0 0 0;font-size:15px;line-height:23px;color:#161616;">${esc(dear)}</p>
<p style="margin:12px 0 0 0;font-size:15px;line-height:23px;color:#666666;">${esc(intro)}</p></td></tr>

<tr><td class="px" style="padding:28px 32px 0 32px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#f6f6f4" style="width:100%;background-color:#f6f6f4;border-radius:10px;"><tr><td style="padding:20px 22px;">
${label("How to log in")}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;margin-top:14px;">
${steps}
</table></td></tr></table></td></tr>

<tr><td class="px" style="padding:24px 32px 0 32px;"><table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td bgcolor="#F5B82E" style="background-color:#F5B82E;border-radius:8px;">
<a href="${esc(page)}" style="display:inline-block;padding:14px 26px;font-family:${FONT};font-size:15px;font-weight:bold;color:#161616;text-decoration:none;">Open the dashboard &rarr;</a></td></tr></table></td></tr>
<tr><td class="px" style="padding:14px 32px 0 32px;font-family:${FONT};font-size:13px;line-height:20px;color:#666666;">
<p style="margin:0;"><b style="color:#161616;">To return later</b>, go to <a href="${esc(bare)}" style="color:#161616;">${esc(shown)}</a> and follow the same steps.</p></td></tr>

<tr><td class="px" style="padding:32px 32px 0 32px;">
${label("What you will find")}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;margin-top:12px;">
${pages}
</table></td></tr>

<tr><td class="px" style="padding:32px 32px 0 32px;">
${label("Good to know")}
${notes.map(([t, d]) => `<p style="margin:10px 0 0 0;font-family:${FONT};font-size:14px;line-height:21px;color:#666666;"><b style="color:#161616;">${esc(t)}.</b> ${esc(d)}</p>`).join("\n")}</td></tr>

<tr><td class="px" style="padding:28px 32px 0 32px;font-family:${FONT};font-size:15px;line-height:23px;color:#666666;">
<p style="margin:0 0 18px 0;">Should you have any questions, please reply to this email.</p>
<p style="margin:0;">Kind regards,</p><p style="margin:0;font-weight:bold;color:#161616;">Founders Doc</p></td></tr>

<tr><td class="px" style="padding:26px 32px 28px 32px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
<td style="border-top:1px solid #ebebe8;padding-top:18px;font-family:${FONT};font-size:10px;line-height:15px;color:#9a9a96;">
<b style="color:#666666;">Confidentiality notice:</b> This message is intended only for the individual or entity to which it is addressed and may contain privileged and confidential information. If you are not the intended recipient, please notify us by return email, delete this message, and do not disseminate, distribute or copy any information contained herein.</td></tr></table></td></tr>

</table></td></tr></table></body></html>`;
  const text = [
    dear,
    "",
    intro,
    "",
    "HOW TO LOG IN",
    ...COSEC_ACCESS_STEPS.map(([t, d], i) => `${i + 1}. ${i === 0 ? `Open this link: ${page}` : `${t}. ${d}`}`),
    "",
    `To return later, go to ${bare} and follow the same steps.`,
    "",
    "WHAT YOU WILL FIND",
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
  const html = `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light only"><meta name="supported-color-schemes" content="light only">
<title>${esc(subject)}</title>
<style>body{margin:0;padding:0;width:100% !important;-webkit-text-size-adjust:100%;}table{border-collapse:collapse;}img{border:0;outline:none;text-decoration:none;display:block;}p{margin:0;}</style>
</head>
<body style="margin:0;padding:0;background-color:#f6f6f4;">
<div style="display:none;max-height:0;overflow:hidden;font-size:1px;line-height:1px;color:#f6f6f4;">Your sign-in code is ${esc(p.code)}.&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#f6f6f4" style="width:100%;background-color:#f6f6f4;"><tr><td align="center" style="padding:24px 8px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#ffffff" style="width:100%;max-width:600px;background-color:#ffffff;border:1px solid #ebebe8;">
<tr><td style="padding:24px 32px;border-bottom:1px solid #ecebe6;"><img src="${ASSETS}/fd-logo.png" width="150" height="28" alt="Founders Doc" style="display:block;width:150px;height:28px;"></td></tr>
<tr><td style="padding:32px 32px 0 32px;font-family:${FONT};">
<p style="margin:0;font-size:24px;line-height:30px;font-weight:bold;color:#161616;">Your sign-in code</p>
<p style="margin:12px 0 0 0;font-size:15px;line-height:23px;color:#666666;">Enter this code on the sign-in page to open the company secretarial dashboard for ${esc(company)}${/\.$/.test(company) ? "" : "."}</p></td></tr>
<tr><td style="padding:18px 32px 0 32px;"><p style="margin:0;display:inline-block;padding:14px 22px;background-color:#f4f4f2;border-radius:10px;font-family:'Courier New',Courier,monospace;font-size:32px;line-height:36px;font-weight:bold;letter-spacing:8px;color:#161616;">${esc(p.code)}</p></td></tr>
<tr><td style="padding:16px 32px 0 32px;font-family:${FONT};font-size:13px;line-height:20px;color:#666666;">
<p style="margin:0;">The code works once and expires after ${COSEC_CODE_MINUTES} minutes. If you did not ask for it, you can ignore this email: nobody can sign in without the code. Please do not share it with anyone; we will never ask you for it.</p></td></tr>
<tr><td style="padding:26px 32px 28px 32px;font-family:${FONT};font-size:15px;line-height:23px;color:#666666;">
<p style="margin:0;">Kind regards,</p><p style="margin:0;font-weight:bold;color:#161616;">Founders Doc</p></td></tr>
</table></td></tr></table></body></html>`;
  const text = [
    `Your sign-in code: ${p.code}`,
    "",
    `Enter it on the sign-in page to open the company secretarial dashboard for ${company}${/\.$/.test(company) ? "" : "."} The code works once and expires after ${COSEC_CODE_MINUTES} minutes.`,
    "",
    "If you did not ask for it, you can ignore this email. Please do not share the code with anyone; we will never ask you for it.",
    "",
    "Kind regards,",
    "Founders Doc",
  ].join("\n");
  return { subject, html, text };
}
