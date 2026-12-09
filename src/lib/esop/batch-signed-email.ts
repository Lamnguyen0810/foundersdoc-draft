/**
 * 0356 (Rachel, 9 Dec 2026: "for the batches can we configure that once everyone has signed for that
 * batch that Aditya & Jovelle receives a notification confirmation … if he hasn't approved yet then
 * just Aditya"): the email to the company's contact once every Option Certificate of a vesting is
 * signed by everyone. Same house style as the approval and payment emails (lib/esop/payment-email.ts).
 *
 * Pure (no server code), so it can be previewed and tested on its own.
 */

import { esopSubject } from "./subjects";

const ASSETS = "https://foundersdoc.com/email/hitpay-esop";
const FONT = "Inter,-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
const HEAD = "Geist,Inter,-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";

export interface BatchSignedItem {
  company: string; // "HitPay"
  slug: string; // "hitpay"
  contact_name?: string | null; // "Aditya …"
  vest_date_text: string; // "1 Dec 2026"
  tranche: number;
  /** each certificate: the option holder and the day everyone had signed it */
  certificates: Array<{ holder: string; signed_on: string }>;
  /** the company's ESOP dashboard, where the signed copies are filed */
  dashboard: string;
}

const esc = (v: string) => v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const plain = (c?: string | null) => (c ?? "").replace(/\s*\(test\)\s*/i, "").trim() || "the company";

export function batchSignedSubject(it: Pick<BatchSignedItem, "company" | "vest_date_text" | "certificates">): string {
  return esopSubject("batch_signed", { company: it.company, vest_date_text: it.vest_date_text, count: it.certificates.length });
}

export function batchSignedEmail(it: BatchSignedItem) {
  const company = plain(it.company);
  const hitpay = it.slug.toLowerCase() === "hitpay" || /hitpay/i.test(company);
  const n = it.certificates.length;
  const first = (it.contact_name ?? "").trim().split(/\s+/)[0];
  const subject = batchSignedSubject(it);
  const url = esc(it.dashboard);
  const certs = n === 1 ? "Option Certificate" : "Option Certificates";

  const logos = `<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
<td valign="middle"><img src="${ASSETS}/fd-logo.png" width="150" height="28" alt="Founders Doc" style="display:block;width:150px;height:28px;"></td>${
    hitpay
      ? `<td valign="middle" style="padding:0 16px;"><table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td width="1" height="24" bgcolor="#dcdcd8" style="width:1px;height:24px;background-color:#dcdcd8;font-size:1px;line-height:1px;">&nbsp;</td></tr></table></td>
<td valign="middle"><img src="${ASSETS}/hitpay-logo.png" width="98" height="24" alt="HitPay" style="display:block;width:98px;height:24px;"></td>`
      : ""
  }</tr></table>`;

  const rows = it.certificates
    .map(
      (c, i) => `<tr><td style="padding:12px 0;${i === n - 1 ? "" : "border-bottom:1px solid #ecebe6;"}font-family:${FONT};font-size:15px;line-height:22px;color:#161616;"><b style="font-weight:600;">${esc(c.holder)}</b> <span style="font-size:13px;color:#8a8a86;">&middot; Tranche ${it.tranche}</span></td>
<td align="right" style="padding:12px 0;${i === n - 1 ? "" : "border-bottom:1px solid #ecebe6;"}font-family:${FONT};font-size:14px;line-height:22px;white-space:nowrap;color:#1e7a3c;">&#10003; Signed ${esc(c.signed_on)}</td></tr>`,
    )
    .join("");

  const preheader = `All ${n} ${company} ${certs} for the vesting on ${it.vest_date_text} are signed and filed on your ESOP dashboard.`;

  const html = `<!DOCTYPE html>
<html lang="en" xmlns="http://www.w3.org/1999/xhtml"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="x-apple-disable-message-reformatting"><meta name="color-scheme" content="light only"><meta name="supported-color-schemes" content="light only">
<title>${esc(subject)}</title>
<style>body{margin:0;padding:0;width:100% !important;-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%;}table{border-collapse:collapse;}img{border:0;outline:none;text-decoration:none;display:block;}p{margin:0;}
@media (max-width:480px){.px{padding-left:20px !important;padding-right:20px !important;}.hero{font-size:24px !important;line-height:30px !important;}}</style></head>
<body style="margin:0;padding:0;background-color:#f6f6f4;">
<div style="display:none;max-height:0;overflow:hidden;font-size:1px;line-height:1px;color:#f6f6f4;">${esc(preheader)}&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#f6f6f4" style="width:100%;background-color:#f6f6f4;"><tr><td align="center" style="padding:24px 8px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#ffffff" style="width:100%;max-width:600px;background-color:#ffffff;border:1px solid #ebebe8;">

<tr><td style="padding:24px 32px;">${logos}</td></tr>

<tr><td class="px" bgcolor="#161616" style="background-color:#161616;padding:30px 32px;font-family:${FONT};">
<p style="margin:0;"><span style="display:inline-block;background-color:#e6f4ea;color:#1e7a3c;font-size:11px;font-weight:bold;letter-spacing:1.6px;padding:5px 10px;border-radius:4px;">ALL SIGNED</span></p>
<p class="hero" style="margin:14px 0 0 0;font-family:${HEAD};font-size:28px;line-height:34px;font-weight:bold;letter-spacing:-0.8px;color:#ffffff;">${n === 1 ? "The Option Certificate is" : `All ${n} Option Certificates are`} signed</p>
<p style="margin:8px 0 0 0;font-size:15px;line-height:22px;color:#bdbdb8;">Vesting on ${esc(it.vest_date_text)} &middot; Tranche ${it.tranche}</p></td></tr>

<tr><td class="px" style="padding:28px 32px 0 32px;font-family:${FONT};font-size:15px;line-height:23px;color:#666666;">
<p style="margin:0 0 14px 0;color:#161616;">Hi ${esc(first || "there")},</p>
<p style="margin:0;">Good news: everyone has signed the ${n === 1 ? "" : `<b style="color:#161616;">${n}</b> `}${esc(company)} ${certs} for the vesting on <b style="color:#161616;">${esc(it.vest_date_text)}</b>. The signed ${n === 1 ? "copy is" : "copies are"} now filed on your ESOP dashboard, on each option holder's page.</p></td></tr>

<tr><td class="px" style="padding:24px 32px 0 32px;font-family:${FONT};">
<p style="margin:0 0 2px 0;font-size:11px;line-height:16px;font-weight:bold;letter-spacing:1.6px;color:#8a8a86;">SIGNED OPTION CERTIFICATES</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;">${rows}</table></td></tr>

<tr><td class="px" style="padding:26px 32px 0 32px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
<td align="center" bgcolor="#f2c14e" style="background-color:#f2c14e;border-radius:10px;">
<a href="${url}" style="display:block;padding:16px 18px;font-family:${FONT};font-size:16px;line-height:22px;font-weight:bold;color:#161616;text-decoration:none;">Open your ESOP dashboard &rarr;</a></td></tr></table></td></tr>

<tr><td class="px" style="padding:30px 32px 0 32px;font-family:${FONT};font-size:15px;line-height:23px;color:#666666;">
<p style="margin:0 0 18px 0;">Nothing else is needed from you for this vesting. If anything doesn't look right, just reply to this email.</p>
<p style="margin:0;">Best,</p><p style="margin:0;font-weight:bold;color:#161616;">Founders Doc</p></td></tr>

<tr><td class="px" style="padding:26px 32px 0 32px;"><a href="https://foundersdoc.com" style="text-decoration:none;"><img src="${ASSETS}/button.png" width="176" height="42" alt="foundersdoc.com" style="display:block;width:176px;height:42px;"></a></td></tr>

<tr><td class="px" style="padding:26px 32px 28px 32px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
<td style="border-top:1px solid #ebebe8;padding-top:18px;font-family:${FONT};font-size:10px;line-height:15px;color:#9a9a96;">
<b style="color:#666666;">Confidentiality notice:</b> This message is intended only for the individual or entity to which it is addressed and may contain privileged and confidential information. If you are not the intended recipient, please notify us by return email, delete this message, and do not disseminate, distribute or copy any information contained herein.</td></tr></table></td></tr>

</table></td></tr></table></body></html>`;

  const text = [
    `Hi ${first || "there"},`,
    "",
    `Good news: everyone has signed the ${n === 1 ? "" : `${n} `}${company} ${certs} for the vesting on ${it.vest_date_text}. The signed ${n === 1 ? "copy is" : "copies are"} now filed on your ESOP dashboard, on each option holder's page.`,
    "",
    ...it.certificates.map((c) => `  - ${c.holder} (Tranche ${it.tranche}): signed ${c.signed_on}`),
    "",
    `Your ESOP dashboard: ${it.dashboard}`,
    "",
    "Nothing else is needed from you for this vesting. If anything doesn't look right, just reply to this email.",
    "",
    "Best,",
    "Founders Doc",
  ].join("\n");
  return { subject, html, text };
}
