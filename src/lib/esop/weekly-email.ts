/**
 * 0357 (Rachel, 9 Dec 2026: "in future can he get a weekly update on Friday, 12pm on who signed &
 * hasn't signed"): the Friday email to the company's contact while any Option Certificate of a
 * vesting is still waiting for a signature. Each certificate, who has signed (with the day) and who
 * hasn't yet. Same house style as the other ESOP emails (lib/esop/batch-signed-email.ts).
 *
 * Pure (no server code), so it can be previewed and tested on its own.
 */

import { esopSubject } from "./subjects";

const ASSETS = "https://foundersdoc.com/email/hitpay-esop";
const FONT =
  "Inter,-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
const HEAD =
  "Geist,Inter,-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";

export interface WeeklyPerson {
  name: string;
  role: string; // "Director", "Option Holder"
  signed_on: string | null; // "7 Dec 2026", or null = not yet
}
export interface WeeklyVesting {
  vest_date_text: string; // "1 Dec 2026"
  tranche: number;
  certificates: Array<{ holder: string; people: WeeklyPerson[] }>;
}
export interface WeeklyItem {
  company: string;
  slug: string;
  contact_name?: string | null;
  today_text: string; // "11 Dec 2026"
  vestings: WeeklyVesting[];
  dashboard: string;
}

const esc = (v: string) =>
  v
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
const plain = (c?: string | null) =>
  (c ?? "").replace(/\s*\(test\)\s*/i, "").trim() || "the company";

/** A certificate is done once everyone on it has signed. */
export const certDone = (c: WeeklyVesting["certificates"][number]) =>
  c.people.length > 0 && c.people.every((p) => !!p.signed_on);

/** Counts across every vesting in the email. */
export function weeklyCounts(it: Pick<WeeklyItem, "vestings">) {
  const all = it.vestings.flatMap((v) => v.certificates);
  const done = all.filter(certDone).length;
  const waiting = all.flatMap((c) =>
    c.people.filter((p) => !p.signed_on).map((p) => p.name),
  );
  return {
    total: all.length,
    done,
    open: all.length - done,
    waiting: [...new Set(waiting)],
  };
}

export function weeklySubject(
  it: Pick<WeeklyItem, "company" | "vestings">,
): string {
  return esopSubject("weekly", {
    company: it.company,
    vest_date_text:
      it.vestings.length === 1 ? it.vestings[0].vest_date_text : "",
  });
}

export function weeklyEmail(it: WeeklyItem) {
  const company = plain(it.company);
  const hitpay = it.slug.toLowerCase() === "hitpay" || /hitpay/i.test(company);
  const first = (it.contact_name ?? "").trim().split(/\s+/)[0];
  const subject = weeklySubject(it);
  const url = esc(it.dashboard);
  const k = weeklyCounts(it);
  const td = (css: string, inner: string) =>
    `<td style="font-family:${FONT};${css}">${inner}</td>`;

  const logos = `<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
<td valign="middle"><img src="${ASSETS}/fd-logo.png" width="150" height="28" alt="Founders Doc" style="display:block;width:150px;height:28px;"></td>${
    hitpay
      ? `<td valign="middle" style="padding:0 16px;"><table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td width="1" height="24" bgcolor="#dcdcd8" style="width:1px;height:24px;background-color:#dcdcd8;font-size:1px;line-height:1px;">&nbsp;</td></tr></table></td>
<td valign="middle"><img src="${ASSETS}/hitpay-logo.png" width="98" height="24" alt="HitPay" style="display:block;width:98px;height:24px;"></td>`
      : ""
  }</tr></table>`;

  const stat = (big: string, small: string, last = false) =>
    `<td width="33%" valign="top" style="width:33%;padding:16px 16px 15px 16px;${last ? "" : "border-right:1px solid #ecebe6;"}font-family:${FONT};">
<p style="margin:0;font-family:${HEAD};font-size:24px;line-height:28px;font-weight:bold;letter-spacing:-0.6px;color:#161616;">${big}</p>
<p style="margin:4px 0 0 0;font-size:12px;line-height:16px;color:#8a8a86;">${small}</p></td>`;
  const stats = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;border:1px solid #ecebe6;border-radius:10px;"><tr>
${stat(String(k.total), k.total === 1 ? "Certificate" : "Certificates")}${stat(String(k.done), "Fully signed")}${stat(String(k.open), "Still open", true)}</tr></table>`;

  const person = (p: WeeklyPerson) =>
    `<tr>${td("padding:3px 0;font-size:14px;line-height:20px;color:#666666;", `${esc(p.name)} <span style="font-size:12.5px;color:#9a9a96;">&middot; ${esc(p.role)}</span>`)}${td(
      `padding:3px 0;font-size:13.5px;line-height:20px;white-space:nowrap;text-align:right;color:${p.signed_on ? "#1e7a3c" : "#b26a00"};`,
      p.signed_on
        ? `&#10003; Signed ${esc(p.signed_on)}`
        : "&#9203; Not signed yet",
    )}</tr>`;

  const vesting = (v: WeeklyVesting) => {
    const cards = v.certificates
      .map((c, i) => {
        const done = certDone(c);
        return `<tr><td style="padding:12px 0;${i === v.certificates.length - 1 ? "" : "border-bottom:1px solid #ecebe6;"}">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;">
<tr>${td("padding:0 0 4px 0;font-size:15px;line-height:22px;color:#161616;", `<b style="font-weight:600;">${esc(c.holder)}</b>`)}${td(
          `padding:0 0 4px 0;font-size:12px;line-height:22px;text-align:right;font-weight:bold;letter-spacing:0.8px;color:${done ? "#1e7a3c" : "#b26a00"};`,
          done ? "DONE" : "WAITING",
        )}</tr>
${c.people.map(person).join("")}</table></td></tr>`;
      })
      .join("");
    return `<tr><td class="px" style="padding:24px 32px 0 32px;font-family:${FONT};">
<p style="margin:0 0 2px 0;font-size:11px;line-height:16px;font-weight:bold;letter-spacing:1.6px;color:#8a8a86;">VESTING ${esc(v.vest_date_text.toUpperCase())} &middot; TRANCHE ${v.tranche}</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;">${cards}</table></td></tr>`;
  };

  const waitingLine =
    k.waiting.length === 0
      ? "Every certificate is signed."
      : `Still to sign: <b style="color:#161616;">${k.waiting.map(esc).join(", ")}</b>. We follow up with them, so nothing is needed from you unless you'd like to give them a nudge.`;
  const preheader = `${k.done} of ${k.total} ${company} Option Certificates fully signed${k.waiting.length ? `; still to sign: ${k.waiting.join(", ")}` : ""}.`;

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
<p style="margin:0;"><span style="display:inline-block;background-color:#f2c14e;color:#161616;font-size:11px;font-weight:bold;letter-spacing:1.6px;padding:5px 10px;border-radius:4px;">WEEKLY UPDATE</span></p>
<p class="hero" style="margin:14px 0 0 0;font-family:${HEAD};font-size:28px;line-height:34px;font-weight:bold;letter-spacing:-0.8px;color:#ffffff;">Option Certificates: who has signed</p>
<p style="margin:8px 0 0 0;font-size:15px;line-height:22px;color:#bdbdb8;">As of ${esc(it.today_text)}, 12pm Singapore time</p></td></tr>

<tr><td class="px" style="padding:28px 32px 0 32px;font-family:${FONT};font-size:15px;line-height:23px;color:#666666;">
<p style="margin:0 0 14px 0;color:#161616;">Hi ${esc(first || "there")},</p>
<p style="margin:0;">Here is this week's update on the ${esc(company)} Option Certificates still being signed. ${waitingLine}</p></td></tr>

<tr><td class="px" style="padding:22px 32px 0 32px;">${stats}</td></tr>
${it.vestings.map(vesting).join("")}

<tr><td class="px" style="padding:26px 32px 0 32px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
<td align="center" bgcolor="#f2c14e" style="background-color:#f2c14e;border-radius:10px;">
<a href="${url}" style="display:block;padding:16px 18px;font-family:${FONT};font-size:16px;line-height:22px;font-weight:bold;color:#161616;text-decoration:none;">Open your ESOP dashboard &rarr;</a></td></tr></table></td></tr>

<tr><td class="px" style="padding:30px 32px 0 32px;font-family:${FONT};font-size:15px;line-height:23px;color:#666666;">
<p style="margin:0 0 18px 0;">You'll get this update every Friday while any certificate is still open, and a separate email once all certificates of a vesting are signed. Questions? Just reply to this email.</p>
<p style="margin:0;">Best,</p><p style="margin:0;font-weight:bold;color:#161616;">Founders Doc</p></td></tr>

<tr><td class="px" style="padding:26px 32px 0 32px;"><a href="https://foundersdoc.com" style="text-decoration:none;"><img src="${ASSETS}/button.png" width="176" height="42" alt="foundersdoc.com" style="display:block;width:176px;height:42px;"></a></td></tr>

<tr><td class="px" style="padding:26px 32px 28px 32px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
<td style="border-top:1px solid #ebebe8;padding-top:18px;font-family:${FONT};font-size:10px;line-height:15px;color:#9a9a96;">
<b style="color:#666666;">Confidentiality notice:</b> This message is intended only for the individual or entity to which it is addressed and may contain privileged and confidential information. If you are not the intended recipient, please notify us by return email, delete this message, and do not disseminate, distribute or copy any information contained herein.</td></tr></table></td></tr>

</table></td></tr></table></body></html>`;

  const text = [
    `Hi ${first || "there"},`,
    "",
    `Here is this week's update on the ${company} Option Certificates still being signed (as of ${it.today_text}, 12pm Singapore time).`,
    `${k.done} of ${k.total} fully signed.${k.waiting.length ? ` Still to sign: ${k.waiting.join(", ")}.` : ""}`,
    "",
    ...it.vestings.flatMap((v) => [
      `Vesting ${v.vest_date_text} (Tranche ${v.tranche})`,
      ...v.certificates.flatMap((c) => [
        `  ${c.holder}: ${certDone(c) ? "done" : "waiting"}`,
        ...c.people.map(
          (p) =>
            `    - ${p.name} (${p.role}): ${p.signed_on ? `signed ${p.signed_on}` : "not signed yet"}`,
        ),
      ]),
      "",
    ]),
    `Your ESOP dashboard: ${it.dashboard}`,
    "",
    "You'll get this update every Friday while any certificate is still open, and a separate email once all certificates of a vesting are signed. Questions? Just reply to this email.",
    "",
    "Best,",
    "Founders Doc",
  ].join("\n");
  return { subject, html, text };
}
