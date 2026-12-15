"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type Booking, type BookingSettings, type BookingType, DAY_NAMES, clock, hoursText, longDate, money, sgDate, sgTime } from "@/lib/booking/core";

/** /admin/booking (0393): the team's side of FD Booking. Every change is checked again on the server. */

type Props = {
  settings: BookingSettings & { connected: boolean };
  types: BookingType[];
  now: number;
  bookings: Booking[];
  outlook: { ready: boolean; message: string };
  stripe: "test" | "live" | "unset";
  slack: boolean;
  preview: Array<{ at: string; to: string; subject: string; html: string }> | null;
};

async function post(body: object): Promise<string> {
  const r = await fetch("/api/booking/admin", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const j = (await r.json().catch(() => ({}))) as { error?: string };
  return r.ok ? "" : j.error || "Something went wrong.";
}

export default function BookingAdmin({ settings, types, now, bookings, outlook, stripe, slack, preview }: Props) {
  const router = useRouter();
  const [tab, setTab] = useState<"bookings" | "calls" | "hours" | "connect">("bookings");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(outlook.message ? { ok: outlook.message.startsWith("ok:"), text: outlook.message.startsWith("ok:") ? `Outlook connected (${outlook.message.slice(3)}).` : outlook.message } : null);
  const [busy, setBusy] = useState(false);
  const typeName = (id: string) => types.find((t) => t.id === id)?.name ?? "Call";
  const upcoming = bookings.filter((b) => Date.parse(b.end_at) >= now);
  const past = bookings.filter((b) => Date.parse(b.end_at) < now).reverse();
  const refundDue = bookings.filter((b) => b.status === "cancelled" && b.paid_at && b.amount_cents && !b.refunded_at);

  async function act(body: object, ok: string, confirmText?: string) {
    if (confirmText && !window.confirm(confirmText)) return;
    setBusy(true);
    const e = await post(body);
    setBusy(false);
    setMsg({ ok: !e, text: e || ok });
    if (!e) router.refresh();
  }

  return (
    <main className="bk bk-admin">
      <div className="bk-wrap">
        <div className="bk-head">
          <div>
            <span className="bk-kicker">Admin</span>
            <h1>FD Booking</h1>
            <p className="bk-lead">
              Calls booked on <Link href="/book">foundersdoc.com/book</Link>. {upcoming.filter((b) => b.status === "confirmed").length} upcoming
              {refundDue.length ? `, ${refundDue.length} refund${refundDue.length > 1 ? "s" : ""} due` : ""}.
            </p>
          </div>
          <div className="bk-trust">
            <span>Stripe: {stripe === "unset" ? "not set up" : stripe === "test" ? "test mode" : "live"}</span>
            <span>Outlook: {settings.connected ? settings.ms_account : "not connected"}</span>
            <span>Slack: {slack ? "on" : "off"}</span>
          </div>
        </div>
        <div className="bk-seg" role="tablist">
          {(
            [
              ["bookings", "Bookings"],
              ["calls", "Calls and prices"],
              ["hours", "Hours and emails"],
              ["connect", "Calendar and video"],
            ] as const
          ).map(([k, l]) => (
            <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)}>
              {l}
            </button>
          ))}
        </div>
        {msg && (
          <p className={msg.ok ? "bk-ok" : "bk-err"} role="status" style={{ margin: "16px 0" }}>
            {msg.text}
          </p>
        )}

        {tab === "bookings" && (
          <section className="bk-panel">
            {!upcoming.length && <p className="bk-empty">No upcoming bookings yet.</p>}
            {[...upcoming, ...past].map((b) => (
              <article className={`bk-bk${Date.parse(b.end_at) < now ? " past" : ""}`} key={b.id}>
                <div className="bk-bk-when">
                  <b>{longDate(sgDate(Date.parse(b.start_at)))}</b>
                  <span>
                    {clock(sgTime(Date.parse(b.start_at)))} to {clock(sgTime(Date.parse(b.end_at)))}
                    {b.moved_from ? " · moved" : ""}
                  </span>
                </div>
                <div className="bk-bk-who">
                  <b>
                    {b.name}
                    {b.company ? ` · ${b.company}` : ""}
                  </b>
                  <span>
                    {typeName(b.type_id)} · <a href={`mailto:${b.email}`}>{b.email}</a>
                  </span>
                  {b.queries && (
                    <details>
                      <summary>Their queries</summary>
                      <p>{b.queries}</p>
                    </details>
                  )}
                </div>
                <div className="bk-bk-state">
                  <span className={`bk-status ${b.status}`}>{b.status === "confirmed" ? "Booked" : b.status === "held" ? "Paying now" : b.status === "cancelled" ? `Cancelled by ${b.cancelled_by === "team" ? "us" : "them"}` : b.status}</span>
                  {b.paid_at && b.amount_cents ? <small>{b.refunded_at ? `Refunded ${money(b.amount_cents, b.currency)}` : `Paid ${money(b.amount_cents, b.currency)}`}</small> : <small>Not paid</small>}
                  {b.join_url && (
                    <a href={b.join_url} target="_blank" rel="noreferrer">
                      Join link
                    </a>
                  )}
                </div>
                <div className="bk-bk-act">
                  {b.status === "confirmed" && Date.parse(b.start_at) > now && (
                    <button type="button" className="bk-btn line" disabled={busy} onClick={() => act({ action: "cancel", id: b.id }, "Cancelled. They have been emailed.", `Cancel ${b.name}'s call? They will be emailed that we had to cancel.`)}>
                      Cancel
                    </button>
                  )}
                  {b.status === "cancelled" && b.paid_at && b.amount_cents && !b.refunded_at ? (
                    <button type="button" className="bk-btn gold" disabled={busy} onClick={() => act({ action: "refund", id: b.id }, "Refunded on Stripe.", `Refund ${money(b.amount_cents, b.currency)} to ${b.name}'s card? This cannot be undone.`)}>
                      Refund {money(b.amount_cents, b.currency)}
                    </button>
                  ) : null}
                </div>
              </article>
            ))}
          </section>
        )}

        {tab === "calls" && (
          <section className="bk-panel">
            <p className="bk-note">The prices and lengths booked on /book. A change applies to new bookings only.</p>
            {types.map((t) => (
              <TypeRow key={t.id} t={t} busy={busy} save={(body) => act({ action: "type", id: t.id, ...body }, `${body.name} saved.`)} />
            ))}
          </section>
        )}

        {tab === "hours" && <Hours s={settings} busy={busy} save={(body) => act({ action: "settings", ...body }, "Saved.")} />}

        {tab === "connect" && (
          <section className="bk-panel bk-form">
            <div className="bk-card-note">
              <b>Outlook calendar</b>
              {settings.connected ? (
                <>
                  <span>
                    Connected: <b>{settings.ms_account}</b>. Times that are busy in this calendar are not offered, and each booking is added to it with the booker as a guest.
                  </span>
                  {settings.ms_error && <span className="bk-err">{settings.ms_error}</span>}
                  <div className="bk-actions">
                    <a className="bk-btn line" href="/api/booking/outlook/connect">
                      Connect a different calendar
                    </a>
                    <button type="button" className="bk-btn danger" disabled={busy} onClick={() => act({ action: "disconnect" }, "Outlook disconnected.", "Disconnect Outlook? Busy times will no longer be checked.")}>
                      Disconnect
                    </button>
                  </div>
                </>
              ) : outlook.ready ? (
                <>
                  <span>Not connected: only bookings made here count as busy. Connect the calendar that takes the calls.</span>
                  <div className="bk-actions">
                    <a className="bk-btn gold" href="/api/booking/outlook/connect">
                      Connect Outlook
                    </a>
                  </div>
                </>
              ) : (
                <span>Microsoft is not set up on this site (ONPOINT_MS_CLIENT_ID, ONPOINT_MS_CLIENT_SECRET, ONPOINT_TOKEN_KEY).</span>
              )}
            </div>
            <Video s={settings} busy={busy} connected={settings.connected} save={(body) => act({ action: "settings", ...settingsBody(settings), ...body }, "Saved.")} />
          </section>
        )}

        {preview && (
          <section className="bk-panel" style={{ marginTop: 28 }}>
            <h2>Emails sent (local preview only)</h2>
            {!preview.length && <p className="bk-note">Nothing yet.</p>}
            {preview.map((m, i) => (
              <details key={i} className="bk-mail">
                <summary>
                  <b>{m.to}</b> · {m.subject}
                </summary>
                {m.html && <iframe title={m.subject} srcDoc={m.html} />}
              </details>
            ))}
          </section>
        )}
      </div>
    </main>
  );
}

function settingsBody(s: BookingSettings) {
  return {
    hours: Object.fromEntries(["1", "2", "3", "4", "5", "6", "7"].map((d) => [d, hoursText(s.hours, d)])),
    days_off: s.days_off.join(", "),
    days_ahead: s.days_ahead,
    step_minutes: s.step_minutes,
    host_name: s.host_name,
    notify_email: s.notify_email ?? "",
    video: s.video,
    video_link: s.video_link ?? "",
    pay_first: s.pay_first,
    reminder_hours: s.reminder_hours.join(", "),
  };
}

function TypeRow({ t, busy, save }: { t: BookingType; busy: boolean; save: (b: { name: string; minutes: number; price: string; notice_hours: number; buffer_minutes: number; active: boolean }) => void }) {
  const [f, setF] = useState({ name: t.name, minutes: t.minutes, price: String(t.price_cents / 100), notice_hours: t.notice_hours, buffer_minutes: t.buffer_minutes, active: t.active });
  const changed = f.name !== t.name || f.minutes !== t.minutes || f.price !== String(t.price_cents / 100) || f.notice_hours !== t.notice_hours || f.buffer_minutes !== t.buffer_minutes || f.active !== t.active;
  return (
    <div className="bk-typerow">
      <label className="bk-field">
        <span>Call</span>
        <input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
      </label>
      <label className="bk-field">
        <span>Minutes</span>
        <input type="number" min={5} max={480} value={f.minutes} onChange={(e) => setF({ ...f, minutes: Number(e.target.value) })} />
      </label>
      <label className="bk-field">
        <span>Price ({t.currency.toUpperCase()})</span>
        <input inputMode="decimal" value={f.price} onChange={(e) => setF({ ...f, price: e.target.value })} />
      </label>
      <label className="bk-field">
        <span>Notice (hours)</span>
        <input type="number" min={0} max={720} value={f.notice_hours} onChange={(e) => setF({ ...f, notice_hours: Number(e.target.value) })} />
      </label>
      <label className="bk-field">
        <span>Gap after (min)</span>
        <input type="number" min={0} max={240} value={f.buffer_minutes} onChange={(e) => setF({ ...f, buffer_minutes: Number(e.target.value) })} />
      </label>
      <label className="bk-check">
        <input type="checkbox" checked={f.active} onChange={(e) => setF({ ...f, active: e.target.checked })} /> On /book
      </label>
      <button type="button" className="bk-btn gold" disabled={!changed || busy} onClick={() => save(f)}>
        Save
      </button>
    </div>
  );
}

function Hours({ s, busy, save }: { s: BookingSettings; busy: boolean; save: (b: ReturnType<typeof settingsBody>) => void }) {
  const [f, setF] = useState(settingsBody(s));
  return (
    <section className="bk-panel bk-form">
      <p className="bk-note">Singapore time. Several ranges in a day: 09:00-12:00, 13:00-18:00. Leave a day empty when closed.</p>
      <div className="bk-hours">
        {["1", "2", "3", "4", "5", "6", "7"].map((d) => (
          <label className="bk-field" key={d}>
            <span>{DAY_NAMES[Number(d)]}</span>
            <input value={f.hours[d] ?? ""} placeholder="Closed" onChange={(e) => setF({ ...f, hours: { ...f.hours, [d]: e.target.value } })} />
          </label>
        ))}
      </div>
      <label className="bk-field">
        <span>
          Days off <em>(public holidays, leave: 2026-12-25, 2027-01-01)</em>
        </span>
        <textarea value={f.days_off} onChange={(e) => setF({ ...f, days_off: e.target.value })} />
      </label>
      <div className="bk-row">
        <label className="bk-field">
          <span>Days ahead people can book</span>
          <input type="number" min={1} max={365} value={f.days_ahead} onChange={(e) => setF({ ...f, days_ahead: Number(e.target.value) })} />
        </label>
        <label className="bk-field">
          <span>Start times every</span>
          <select value={f.step_minutes} onChange={(e) => setF({ ...f, step_minutes: Number(e.target.value) })}>
            <option value={15}>15 minutes</option>
            <option value={30}>30 minutes</option>
            <option value={60}>60 minutes</option>
          </select>
        </label>
      </div>
      <div className="bk-row">
        <label className="bk-field">
          <span>
            Reminder emails <em>(hours before the call)</em>
          </span>
          <input value={f.reminder_hours} onChange={(e) => setF({ ...f, reminder_hours: e.target.value })} />
        </label>
        <label className="bk-field">
          <span>
            Tell the team at <em>(an email for each booking; optional)</em>
          </span>
          <input type="email" value={f.notify_email} onChange={(e) => setF({ ...f, notify_email: e.target.value })} />
        </label>
      </div>
      <label className="bk-check">
        <input type="checkbox" checked={f.pay_first} onChange={(e) => setF({ ...f, pay_first: e.target.checked })} /> Pay by card when booking (off: book now, we invoice later)
      </label>
      <div className="bk-actions">
        <button type="button" className="bk-btn gold" disabled={busy} onClick={() => save(f)}>
          Save hours and emails
        </button>
      </div>
    </section>
  );
}

function Video({ s, busy, connected, save }: { s: BookingSettings; busy: boolean; connected: boolean; save: (b: { video: string; video_link: string }) => void }) {
  const [video, setVideo] = useState(s.video);
  const [link, setLink] = useState(s.video_link ?? "");
  return (
    <div className="bk-card-note">
      <b>Video call</b>
      <label className="bk-check">
        <input type="radio" name="video" checked={video === "teams"} disabled={!connected} onChange={() => setVideo("teams")} /> Microsoft Teams: a new link for each call, in the Outlook invitation {connected ? "" : "(connect Outlook first)"}
      </label>
      <label className="bk-check">
        <input type="radio" name="video" checked={video === "link"} onChange={() => setVideo("link")} /> One fixed link for every call (e.g. a Zoom personal meeting room)
      </label>
      {video === "link" && (
        <label className="bk-field">
          <span>Link</span>
          <input value={link} placeholder="https://…" onChange={(e) => setLink(e.target.value)} />
        </label>
      )}
      <label className="bk-check">
        <input type="radio" name="video" checked={video === "later"} onChange={() => setVideo("later")} /> We send the link ourselves before each call
      </label>
      <div className="bk-actions">
        <button type="button" className="bk-btn gold" disabled={busy} onClick={() => save({ video, video_link: link })}>
          Save video call
        </button>
      </div>
    </div>
  );
}
