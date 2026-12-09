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
  /* 0357 (Rachel: "Maybe a progress bar? So more visual on the top"): every signature counts */
  const people = all.flatMap((c) => c.people);
  const signed = people.filter((p) => !!p.signed_on).length;
  return {
    total: all.length,
    done,
    open: all.length - done,
    waiting: [...new Set(waiting)],
    signatures: people.length,
    signed,
    pct: people.length ? Math.round((signed / people.length) * 100) : 0,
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

  /* 0357 (Rachel: "Maybe a progress bar? So more visual on the top"; Lam: "more professional"): a summary
     panel under the header. The bar is a table, so it shows in every email app (Outlook included). */
  /* Rachel, 9 Dec: "a progress bar visual rather than 83% which is confusing": no percentage, just
     "2 of 3 certificates completed" and the bar. */
  /* Lam, 9 Dec ("professional, visual, business use"): rounded segments, one per certificate. Completed:
     green with a tick; pending: light grey marked PENDING. Each holder's full name underneath (names
     differ in order, e.g. Tan Shi Tong), when there are up to 6 (more would crowd the line). */
  const certs = it.vestings.flatMap((v) => v.certificates);
  const part = (c: (typeof certs)[number]) =>
    certDone(c)
      ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;"><tr><td height="24" align="center" bgcolor="#1e7a3c" style="height:24px;background-color:#1e7a3c;border-radius:12px;font-family:Arial,sans-serif;font-size:13px;line-height:24px;font-weight:bold;color:#ffffff;">&#10003;</td></tr></table>`
      : `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;"><tr><td height="24" align="center" bgcolor="#f1f0ec" style="height:24px;background-color:#f1f0ec;border-radius:12px;font-family:${FONT};font-size:10.5px;line-height:24px;font-weight:bold;letter-spacing:0.8px;color:#9a9a96;">PENDING</td></tr></table>`;
  const gap = `<td width="8" style="width:8px;font-size:1px;line-height:1px;">&nbsp;</td>`;
  const each = certs.length ? Math.floor(100 / certs.length) : 100;
  const labels = certs.length > 0 && certs.length <= 6;
  const bar = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;table-layout:fixed;"><tr>${certs
    .map(
      (c, i) =>
        `${i ? gap : ""}<td width="${each}%" valign="top" style="width:${each}%;">${part(c)}${
          labels
            ? `<p style="margin:8px 0 0 0;font-family:${FONT};font-size:12.5px;line-height:17px;color:#161616;">${esc(c.holder)}</p>`
            : ""
        }</td>`,
    )
    .join("")}</tr></table>`;
  const figure = (big: string, small: string, align: "left" | "right") =>
    `<td valign="bottom" align="${align}" style="font-family:${FONT};">
<p style="margin:0;font-size:11px;line-height:16px;font-weight:bold;letter-spacing:1.4px;color:#8a8a86;">${small}</p>
<p style="margin:4px 0 0 0;font-family:${HEAD};font-size:22px;line-height:28px;font-weight:bold;letter-spacing:-0.5px;color:#161616;">${big}</p></td>`;
  const summary = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;border:1px solid #e7e6e1;border-radius:10px;"><tr><td style="padding:20px 22px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;"><tr>
${figure(`${k.done} of ${k.total}`, k.total === 1 ? "CERTIFICATE COMPLETED" : "CERTIFICATES COMPLETED", "left")}
<td valign="bottom" align="right" style="font-family:${FONT};font-size:13px;line-height:20px;padding-bottom:3px;color:${k.open ? "#9a6200" : "#1e7a3c"};">${k.open ? `${k.open} pending` : "All completed"}</td>
</tr></table>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;margin-top:16px;"><tr><td>${bar}</td></tr></table>
<p style="margin:12px 0 0 0;font-family:${FONT};font-size:13px;line-height:19px;color:#666666;">${
    k.waiting.length
      ? `Pending signature: <b style="color:#161616;font-weight:600;">${k.waiting.map(esc).join(", ")}</b>`
      : "All signatures received."
  }</p></td></tr></table>`;

  const person = (p: WeeklyPerson) =>
    `<tr>${td("padding:3px 0;font-size:14px;line-height:20px;color:#444444;", `${esc(p.name)} <span style="font-size:12.5px;color:#9a9a96;">&middot; ${esc(p.role)}</span>`)}${td(
      `padding:3px 0;font-size:13.5px;line-height:20px;white-space:nowrap;text-align:right;color:${p.signed_on ? "#444444" : "#9a6200"};`,
      p.signed_on ? `Signed ${esc(p.signed_on)}` : "Pending",
    )}</tr>`;
  const badge = (done: boolean) =>
    `<span style="display:inline-block;padding:3px 8px;border-radius:4px;font-size:11px;line-height:14px;font-weight:bold;letter-spacing:0.8px;${
      done
        ? "background-color:#e9f4ec;color:#1e7a3c;"
        : "background-color:#fdf3e1;color:#9a6200;"
    }">${done ? "COMPLETED" : "PENDING"}</span>`;

  const vesting = (v: WeeklyVesting) => {
    const cards = v.certificates
      .map((c, i) => {
        const done = certDone(c);
        return `<tr><td style="padding:14px 0;${i === v.certificates.length - 1 ? "" : "border-bottom:1px solid #ecebe6;"}">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;">
<tr>${td("padding:0 0 6px 0;font-size:15px;line-height:22px;color:#161616;", `<b style="font-weight:600;">${esc(c.holder)}</b>`)}${td("padding:0 0 6px 0;text-align:right;", badge(done))}</tr>
${c.people.map(person).join("")}</table></td></tr>`;
      })
      .join("");
    return `<tr><td class="px" style="padding:26px 32px 0 32px;font-family:${FONT};">
<p style="margin:0 0 2px 0;font-size:11px;line-height:16px;font-weight:bold;letter-spacing:1.6px;color:#8a8a86;">VESTING ${esc(v.vest_date_text.toUpperCase())} &middot; TRANCHE ${v.tranche}</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;">${cards}</table></td></tr>`;
  };

  const intro =
    k.waiting.length === 0
      ? `Please find below this week's signing status of the ${esc(company)} Option Certificates. All signatures have been received.`
      : `Please find below this week's signing status of the ${esc(company)} Option Certificates. We will continue to follow up with those yet to sign; no action is required from you.`;
  const preheader = `${k.done} of ${k.total} ${company} Option Certificates completed${k.waiting.length ? `; pending signature: ${k.waiting.join(", ")}` : ""}.`;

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
<p style="margin:0;font-size:11px;line-height:16px;font-weight:bold;letter-spacing:1.6px;color:#f2c14e;">WEEKLY SIGNING STATUS</p>
<p class="hero" style="margin:10px 0 0 0;font-family:${HEAD};font-size:26px;line-height:32px;font-weight:bold;letter-spacing:-0.6px;color:#ffffff;">Option Certificates</p>
<p style="margin:6px 0 0 0;font-size:14px;line-height:21px;color:#bdbdb8;">As at ${esc(it.today_text)}, 12:00 pm (Singapore time)</p></td></tr>

<tr><td class="px" style="padding:28px 32px 0 32px;font-family:${FONT};font-size:15px;line-height:23px;color:#666666;">
<p style="margin:0 0 14px 0;color:#161616;">Dear ${esc(first || "Sir/Madam")},</p>
<p style="margin:0;">${intro}</p></td></tr>

<tr><td class="px" style="padding:22px 32px 0 32px;">${summary}</td></tr>

${it.vestings.map(vesting).join("")}

<tr><td class="px" style="padding:26px 32px 0 32px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
<td align="center" bgcolor="#f2c14e" style="background-color:#f2c14e;border-radius:10px;">
<a href="${url}" style="display:block;padding:16px 18px;font-family:${FONT};font-size:15px;line-height:22px;font-weight:bold;color:#161616;text-decoration:none;">View on the ESOP dashboard</a></td></tr></table></td></tr>

<tr><td class="px" style="padding:30px 32px 0 32px;font-family:${FONT};font-size:15px;line-height:23px;color:#666666;">
<p style="margin:0 0 18px 0;">This update is sent every Friday while any Option Certificate remains pending. You will also receive a confirmation once all certificates of a vesting have been signed. Should you have any questions, please reply to this email.</p>
<p style="margin:0;">Kind regards,</p><p style="margin:0;font-weight:bold;color:#161616;">Founders Doc</p></td></tr>

<tr><td class="px" style="padding:26px 32px 0 32px;"><a href="https://foundersdoc.com" style="text-decoration:none;"><img src="${ASSETS}/button.png" width="176" height="42" alt="foundersdoc.com" style="display:block;width:176px;height:42px;"></a></td></tr>

<tr><td class="px" style="padding:26px 32px 28px 32px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
<td style="border-top:1px solid #ebebe8;padding-top:18px;font-family:${FONT};font-size:10px;line-height:15px;color:#9a9a96;">
<b style="color:#666666;">Confidentiality notice:</b> This message is intended only for the individual or entity to which it is addressed and may contain privileged and confidential information. If you are not the intended recipient, please notify us by return email, delete this message, and do not disseminate, distribute or copy any information contained herein.</td></tr></table></td></tr>

</table></td></tr></table></body></html>`;

  const text = [
    `Dear ${first || "Sir/Madam"},`,
    "",
    `Please find below this week's signing status of the ${company} Option Certificates, as at ${it.today_text}, 12:00 pm (Singapore time).`,
    `${k.done} of ${k.total} completed.${k.waiting.length ? ` Pending signature: ${k.waiting.join(", ")}.` : ""}`,
    "",
    ...it.vestings.flatMap((v) => [
      `Vesting ${v.vest_date_text} (Tranche ${v.tranche})`,
      ...v.certificates.flatMap((c) => [
        `  ${c.holder}: ${certDone(c) ? "completed" : "pending"}`,
        ...c.people.map(
          (p) =>
            `    - ${p.name} (${p.role}): ${p.signed_on ? `signed ${p.signed_on}` : "pending"}`,
        ),
      ]),
      "",
    ]),
    `ESOP dashboard: ${it.dashboard}`,
    "",
    "This update is sent every Friday while any Option Certificate remains pending. You will also receive a confirmation once all certificates of a vesting have been signed. Should you have any questions, please reply to this email.",
    "",
    "Kind regards,",
    "Founders Doc",
  ].join("\n");
  return { subject, html, text };
}
