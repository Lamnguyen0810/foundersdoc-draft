import "server-only";

/**
 * Emails go out through Zapier (SIGN_HOOK_URL, a "Catch Hook" address kept in
 * Vercel, never in code): the Zap sends each email (Gmail today, an FD mailbox
 * later). If the hook is not set, nothing is sent and the admin page shows the
 * links to copy instead.
 */

export interface SignMail {
  kind: "invite" | "completed" | "code";
  to: string;
  name: string;
  role: string;
  link: string;
  documents: string[];
  message: string | null;
  /** kind "code": the 6-digit code */
  code?: string;
  /** FD Sign for everyone (SQL 119): the account holder who sent it. Absent = Founders Doc (ESOP etc.), emails unchanged. */
  sender?: { name: string; email: string | null };
  /** a reminder for the same request */
  reminder?: boolean;
  /** 0257: a ready subject (ESOP option certificates carry the vesting's own line); absent = FD Sign's usual one */
  subject?: string;
  /** 0313: what this person is asked to do: sign (default), approve (an approver), or complete (fills in only) */
  asks?: "sign" | "approve" | "complete" | "approve-sign";
  /** 0316/0318: boxes filled in after everyone has signed, e.g. "The Day and Month will be filled in by the system once everyone has signed." */
  later?: string;
  /** 0321 (Rachel): the invite says a 6-digit code comes first, and how it is sent (absent = no code, e.g. approvers) */
  codeBy?: "email" | "whatsapp" | "sms";
}

const esc = (v: string) => v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** The whole email, ready for the Zap's Gmail step (Body = this one field). */
export function emailHtml(p: { heading: string; documents: string[]; message: string | null; link: string; button: string; from?: string; asks?: "sign" | "approve" | "complete" | "approve-sign"; later?: string; codeBy?: "email" | "whatsapp" | "sms" }): string {
  const docs = p.documents.map(esc).join("<br>");
  const steps = p.codeBy ? codeSteps(p.codeBy, p.asks) : "";
  const later = p.later ? `<p style="margin:12px 0 0 0;font-size:13px;line-height:20px;color:#666666;">&#9203; ${esc(p.later)}</p>` : "";
  const link = esc(p.link);
  const msg = p.message ? `<p style="margin:14px 0 0 0;white-space:pre-line;">${esc(p.message)}</p>` : "";
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>FD Sign</title></head>
<body style="margin:0;padding:0;background-color:#f6f6f4;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#f6f6f4" style="width:100%;background-color:#f6f6f4;"><tr><td align="center" style="padding:24px 8px;">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" bgcolor="#ffffff" style="width:600px;max-width:600px;background-color:#ffffff;border:1px solid #ebebe8;">
<tr><td style="padding:22px 32px;border-bottom:1px solid #ecebe6;"><img src="https://foundersdoc.com/email/hitpay-esop/fd-logo.png" width="150" height="28" alt="Founders Doc" style="display:block;width:150px;height:28px;border:0;"></td></tr>
<tr><td style="padding:30px 32px 0 32px;font-family:Arial,Helvetica,sans-serif;">
<p style="margin:0;display:inline-block;background-color:#161616;color:#ffffff;font-size:11px;font-weight:bold;letter-spacing:2px;padding:5px 10px;">FD SIGN</p>
<p style="margin:14px 0 0 0;font-size:24px;line-height:30px;font-weight:bold;color:#161616;">${esc(p.heading)}</p></td></tr>
<tr><td style="padding:14px 32px 0 32px;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:23px;color:#666666;">
<p style="margin:0 0 10px 0;">${p.documents.length > 1 ? "Documents:" : "Document:"}</p>
<p style="margin:0;padding:12px 14px;background-color:#f4f4f4;border-radius:8px;color:#161616;font-weight:bold;">${docs}</p>${later}${msg}</td></tr>
<tr><td style="padding:22px 32px 0 32px;"><table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td bgcolor="#161616" style="background-color:#161616;border-radius:8px;">
<a href="${link}" style="display:inline-block;padding:13px 24px;font-family:Arial,Helvetica,sans-serif;font-size:15px;font-weight:bold;color:#ffffff;text-decoration:none;">${esc(p.button)} &rarr;</a></td></tr></table></td></tr>${steps}
<tr><td style="padding:18px 32px 0 32px;font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:18px;color:#9a9a96;">
<p style="margin:0;">Or open this private link: <a href="${link}" style="color:#666666;word-break:break-all;">${link}</a></p>
<p style="margin:10px 0 0 0;">This link is personal to you; please don't forward it.${p.asks === "approve" ? " No signature is needed from you: please review the document and approve it." : p.asks === "complete" ? " No signature is needed from you: please fill in your part." : p.asks === "approve-sign" ? " Please review the document: your signature also counts as your approval. Electronic signatures are recognised in Singapore under the Electronic Transactions Act 2010." : " Electronic signatures are recognised in Singapore under the Electronic Transactions Act 2010."}</p></td></tr>
<tr><td style="padding:24px 32px 28px 32px;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:23px;color:#666666;">
${
    p.from
      ? `<p style="margin:0 0 14px 0;"><b style="color:#161616;">Questions?</b> Just reply to this email to reach ${esc(p.from)}.</p><p style="margin:0;font-size:12px;line-height:18px;color:#9a9a96;">Sent with FD Sign by Founders Doc on behalf of ${esc(p.from)}. Founders Doc will never ask for your password.</p>`
      : `<p style="margin:0 0 14px 0;"><b style="color:#161616;">Questions?</b> Just reply to this email.</p><p style="margin:0;">Best,</p><p style="margin:0;font-weight:bold;color:#161616;">Founders Doc</p>`
  }</td></tr>
</table></td></tr></table></body></html>`;
}

/**
 * 0321 (Rachel, 30 Nov): "tell them they need to do the verification code so they aren't confused".
 * Under the button: the three steps, with the button's exact words on the signing page.
 */
export function codeSteps(by: "email" | "whatsapp" | "sms", asks?: "sign" | "approve" | "complete" | "approve-sign"): string {
  const press = by === "email" ? "Email me a code" : `Send me a code by ${by === "sms" ? "SMS" : "WhatsApp"}`;
  const where = by === "email" ? "We email you a 6-digit code (from FD Sign, within a minute; please check your junk folder if it isn't there)" : `We send a 6-digit code to your mobile by ${by === "sms" ? "SMS" : "WhatsApp"}`;
  const then = asks === "complete" ? "fill in your part" : asks === "approve-sign" ? "review, approve and sign" : "review and sign";
  const li = (n: number, t: string) =>
    `<tr><td valign="top" style="padding:4px 10px 4px 0;font-family:Arial,Helvetica,sans-serif;font-size:13px;line-height:20px;font-weight:bold;color:#161616;width:18px;">${n}.</td><td style="padding:4px 0;font-family:Arial,Helvetica,sans-serif;font-size:13px;line-height:20px;color:#444444;">${t}</td></tr>`;
  return `
<tr><td style="padding:20px 32px 0 32px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;background-color:#f7f7f5;border:1px solid #ecebe6;border-radius:8px;"><tr><td style="padding:14px 16px;">
<p style="margin:0 0 6px 0;font-family:Arial,Helvetica,sans-serif;font-size:13px;line-height:20px;font-weight:bold;color:#161616;">&#128274; Before you ${asks === "complete" ? "fill it in" : "sign"}: a quick check that it&#39;s you</p>
<table role="presentation" cellpadding="0" cellspacing="0" border="0">${li(1, "Open the document with the button above.")}${li(2, `Press <b style="color:#161616;">${esc(press)}</b>. ${esc(where)}.`)}${li(3, `Enter the code on the page (it works for 10 minutes), then ${then}.`)}</table>
</td></tr></table></td></tr>`;
}

/** The code email: the code large, what it is for, and that it expires. */
export function codeHtml(p: { name: string; code: string; documents: string[] }): string {
  const docs = p.documents.map(esc).join("<br>");
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>FD Sign code</title></head>
<body style="margin:0;padding:0;background-color:#f6f6f4;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#f6f6f4" style="width:100%;background-color:#f6f6f4;"><tr><td align="center" style="padding:24px 8px;">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" bgcolor="#ffffff" style="width:600px;max-width:600px;background-color:#ffffff;border:1px solid #ebebe8;">
<tr><td style="padding:22px 32px;border-bottom:1px solid #ecebe6;"><img src="https://foundersdoc.com/email/hitpay-esop/fd-logo.png" width="150" height="28" alt="Founders Doc" style="display:block;width:150px;height:28px;border:0;"></td></tr>
<tr><td style="padding:30px 32px 0 32px;font-family:Arial,Helvetica,sans-serif;">
<p style="margin:0;display:inline-block;background-color:#161616;color:#ffffff;font-size:11px;font-weight:bold;letter-spacing:2px;padding:5px 10px;">FD SIGN</p>
<p style="margin:14px 0 0 0;font-size:24px;line-height:30px;font-weight:bold;color:#161616;">Your signing code</p>
<p style="margin:10px 0 0 0;font-size:15px;line-height:23px;color:#666666;">Hi ${esc(p.name.split(/\s+/)[0] ?? "")}, enter this code on the signing page to confirm it's you:</p></td></tr>
<tr><td style="padding:18px 32px 0 32px;"><p style="margin:0;display:inline-block;padding:14px 22px;background-color:#f4f4f4;border-radius:10px;font-family:'Courier New',Courier,monospace;font-size:32px;line-height:36px;font-weight:bold;letter-spacing:8px;color:#161616;">${esc(p.code)}</p></td></tr>
<tr><td style="padding:16px 32px 0 32px;font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:22px;color:#666666;">
<p style="margin:0;">It works for 10 minutes. For: <b style="color:#161616;">${docs}</b></p>
<p style="margin:12px 0 0 0;font-size:12px;line-height:18px;color:#9a9a96;">Didn't ask for this? You can ignore this email: nobody can sign without the code. Never share it with anyone, including Founders Doc.</p></td></tr>
<tr><td style="padding:24px 32px 28px 32px;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:23px;color:#666666;"><p style="margin:0;">Best,</p><p style="margin:0;font-weight:bold;color:#161616;">Founders Doc</p></td></tr>
</table></td></tr></table></body></html>`;
}

export function isHookConfigured(): boolean {
  return /^https:\/\/hooks\.zapier\.com\//.test(process.env.SIGN_HOOK_URL?.trim() ?? "");
}

export async function notify(mail: SignMail): Promise<boolean> {
  const hook = process.env.SIGN_HOOK_URL?.trim();
  if (!hook || !isHookConfigured()) return false;
  const n = mail.documents.length;
  const what = n === 1 ? mail.documents[0] : `${n} documents`;
  if (mail.kind === "code") {
    return post(hook, {
      ...mail,
      documents_text: mail.documents.join("\n"),
      count: n,
      /* 0258: an option certificate's code carries the vesting's own line; any other code keeps FD Sign's */
      subject: mail.subject?.trim() || `Your FD Sign code: ${mail.code}`,
      heading: "Your signing code",
      button: "",
      from_name: "Founders Doc",
      reply_to: "legal@foundersdoc.com",
      cc: "",
      html: codeHtml({ name: mail.name, code: mail.code ?? "", documents: mail.documents }),
    });
  }
  const from = mail.sender?.name;
  /* 0334: "Founders Doc, please review and approve", never "Founders, …" */
  const first = /^founders doc$/i.test(mail.name.trim()) ? mail.name.trim() : mail.name.split(/\s+/)[0];
  /* 0313: an approver is asked to approve, someone who only fills in to complete; everyone else to sign */
  const asks = mail.asks ?? "sign";
  const verb = asks === "approve" ? "approve" : asks === "complete" ? "complete" : asks === "approve-sign" ? "approve and sign" : "sign";
  const waits = asks === "approve" ? "your approval" : asks === "complete" ? "you to complete it" : asks === "approve-sign" ? "your approval and signature" : "your signature";
  const heading =
    mail.kind === "invite"
      ? from
        ? mail.reminder
          ? `Reminder: ${from} is waiting for ${waits}`
          : `${from} sent you a document to ${verb}`
        : `${first}, please review and ${verb}`
      : "All parties have signed";
  const button = mail.kind === "invite" ? (asks === "approve-sign" ? (n === 1 ? "Review, approve & sign" : `Review, approve & sign ${n} documents`) : n === 1 ? `Review & ${verb}` : `Review & ${verb} ${n} documents`) : mail.role === "Sender" ? "Open in FD Sign" : "Download the signed copy";
  const subject =
    mail.subject?.trim() ||
    (mail.kind === "invite" ? (from ? `${mail.reminder ? "Reminder: " : ""}${from} sent you a document to ${verb}: ${what}` : `Please ${verb}: ${what}`) : `Signed: ${what}`);
  const plain: Partial<SignMail> = { ...mail };
  delete plain.sender;
  delete plain.reminder;
  delete plain.asks;
  delete plain.later;
  delete plain.codeBy;
  const payload = {
    ...plain,
    documents_text: mail.documents.join("\n"),
    count: n,
    subject,
    heading,
    button,
    from_name: from ? `${from} via FD Sign` : "Founders Doc",
    reply_to: (from && mail.sender?.email) || "legal@foundersdoc.com",
    /* 0254: signing emails are never copied to anyone; the field is always there so the Zap can map it */
    cc: "",
    /* the finished email: the Gmail step's Body is just this field */
    html: emailHtml({ heading, documents: mail.documents, message: mail.message, link: mail.link, button, asks, ...(from ? { from } : {}), ...(mail.kind === "invite" && mail.later ? { later: mail.later } : {}), ...(mail.kind === "invite" && mail.codeBy ? { codeBy: mail.codeBy } : {}) }),
  };
  return post(hook, payload);
}

/** Any other finished email (e.g. the ESOP approval email) through the same Zap: To / Subject / Html. */
export async function sendEmail(p: { kind: string; to: string; name: string; subject: string; html: string; text: string; link: string; cc?: string[] }): Promise<boolean> {
  const hook = process.env.SIGN_HOOK_URL?.trim();
  if (!hook || !isHookConfigured()) return false;
  return post(hook, {
    ...p,
    role: "",
    documents: [],
    documents_text: "",
    count: 0,
    message: null,
    heading: p.subject,
    button: "",
    from_name: "Founders Doc",
    reply_to: "legal@foundersdoc.com",
    /* 0254: the CC line, as one comma-separated field for the Zap's email step ("" = nobody) */
    cc: (p.cc ?? []).join(", "),
  });
}

async function post(hook: string, payload: Record<string, unknown>): Promise<boolean> {
  try {
    const res = await fetch(hook, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(10000),
    });
    return res.ok;
  } catch (e) {
    console.error("[sign] email hand-over failed:", e);
    return false;
  }
}
