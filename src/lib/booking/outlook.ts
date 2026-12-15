import "server-only";
import { msConfig } from "@/lib/onpoint/mailbox";
import { seal, sign, unseal, verify } from "@/lib/onpoint/seal";
import type { Booking, BookingType, Busy } from "./core";
import type { BookingStore } from "./store";

/**
 * FD Booking and the host's Outlook calendar (0393), through Microsoft Graph, with the Microsoft app OnPoint
 * already uses (ONPOINT_MS_CLIENT_ID / ONPOINT_MS_CLIENT_SECRET / ONPOINT_TOKEN_KEY). Nothing new to pay for.
 *
 * 1. An admin presses "Connect Outlook" at /admin/booking and signs in to the calendar that takes the calls.
 *    The refresh token is kept encrypted (booking_settings.ms_token_enc), never shown anywhere.
 * 2. Free times then leave out everything that is busy in that calendar.
 * 3. A confirmed booking is added to that calendar with the booker as a guest: Outlook sends them the invitation,
 *    with a Microsoft Teams link when "Teams" is chosen. Moving or cancelling updates the same event.
 *
 * One-time set-up in Microsoft Entra (the same app): add the redirect address
 * https://foundersdoc.com/api/booking/outlook/callback and the delegated permission Calendars.ReadWrite.
 * If anything here fails, the booking still goes through: the error is shown on the admin page.
 */

const AUTH = "https://login.microsoftonline.com/organizations";
const GRAPH = "https://graph.microsoft.com/v1.0";
const SCOPES = "offline_access openid profile email https://graph.microsoft.com/User.Read https://graph.microsoft.com/Calendars.ReadWrite";
export const outlookRedirect = (origin: string) => `${origin}/api/booking/outlook/callback`;
export const outlookReady = () => Boolean(msConfig());

type Tok = { access_token?: string; refresh_token?: string; error?: string; error_description?: string };
async function tokenCall(body: Record<string, string>): Promise<Tok> {
  const res = await fetch(`${AUTH}/oauth2/v2.0/token`, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams(body), signal: AbortSignal.timeout(15_000) });
  return (await res.json().catch(() => ({ error: `HTTP ${res.status}` }))) as Tok;
}

/** where the admin signs in; the state ties the answer to this browser (a nonce cookie) */
export function connectUrl(origin: string, nonce: string): string {
  const c = msConfig();
  if (!c) throw new Error("Microsoft is not set up (ONPOINT_MS_CLIENT_ID, ONPOINT_MS_CLIENT_SECRET, ONPOINT_TOKEN_KEY).");
  const state = sign({ k: "booking-outlook", n: nonce, x: Date.now() + 20 * 60_000 }, c.key);
  const q = new URLSearchParams({ client_id: c.clientId, response_type: "code", redirect_uri: outlookRedirect(origin), response_mode: "query", scope: SCOPES, state, prompt: "select_account" });
  return `${AUTH}/oauth2/v2.0/authorize?${q}`;
}

export async function finishConnect(store: BookingStore, code: string, state: string, nonce: string, origin: string): Promise<string> {
  const c = msConfig();
  if (!c) throw new Error("Microsoft is not set up.");
  const s = verify<{ k: string; n: string }>(state, c.key);
  if (!s || s.k !== "booking-outlook" || !nonce || s.n !== nonce) throw new Error("This sign-in link has expired. Please press Connect Outlook again.");
  const tok = await tokenCall({ client_id: c.clientId, client_secret: c.clientSecret, grant_type: "authorization_code", code, redirect_uri: outlookRedirect(origin), scope: SCOPES });
  if (!tok.access_token || !tok.refresh_token) throw new Error(`Microsoft did not finish the sign-in (${tok.error ?? "no token"}).`);
  const me = (await fetch(`${GRAPH}/me?$select=mail,userPrincipalName`, { headers: { Authorization: `Bearer ${tok.access_token}` } }).then((r) => r.json()).catch(() => ({}))) as { mail?: string; userPrincipalName?: string };
  const account = (me.mail || me.userPrincipalName || "").toLowerCase();
  await store.saveSettings({ ms_account: account || "connected", ms_token_enc: seal(tok.refresh_token, c.key), ms_error: null });
  return account;
}

export async function disconnect(store: BookingStore) {
  await store.saveSettings({ ms_account: null, ms_token_enc: null, ms_error: null });
}

async function access(store: BookingStore): Promise<string | null> {
  const c = msConfig();
  const s = await store.settings();
  if (!c || !s.ms_token_enc) return null;
  const refresh = unseal(s.ms_token_enc, c.key);
  if (!refresh) {
    await store.saveSettings({ ms_error: "The Outlook connection can no longer be read. Please connect Outlook again." });
    return null;
  }
  const tok = await tokenCall({ client_id: c.clientId, client_secret: c.clientSecret, grant_type: "refresh_token", refresh_token: refresh, scope: SCOPES });
  if (!tok.access_token) {
    await store.saveSettings({ ms_error: `Outlook stopped answering (${tok.error ?? "no token"}). Please connect Outlook again.` });
    return null;
  }
  if (tok.refresh_token && tok.refresh_token !== refresh) await store.saveSettings({ ms_token_enc: seal(tok.refresh_token, c.key), ms_error: null });
  else if (s.ms_error) await store.saveSettings({ ms_error: null });
  return tok.access_token;
}

async function graph<T>(token: string, path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`${GRAPH}${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", Prefer: 'outlook.timezone="UTC"', ...(init.headers ?? {}) },
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) throw new Error(`Microsoft Graph ${res.status}: ${(await res.text()).slice(0, 200)}`);
  return (res.status === 202 || res.status === 204 ? {} : await res.json()) as T;
}

/** busy times in the connected calendar; [] when nothing is connected or Outlook does not answer */
export async function outlookBusy(store: BookingStore, from: number, to: number): Promise<Busy[]> {
  const token = await access(store).catch(() => null);
  if (!token) return [];
  try {
    type Ev = { start: { dateTime: string }; end: { dateTime: string }; showAs?: string; isCancelled?: boolean };
    const q = new URLSearchParams({ startDateTime: new Date(from).toISOString(), endDateTime: new Date(to).toISOString(), $select: "start,end,showAs,isCancelled", $top: "250" });
    const r = await graph<{ value: Ev[] }>(token, `/me/calendarView?${q}`);
    return (r.value ?? [])
      .filter((e) => !e.isCancelled && e.showAs !== "free")
      .map((e) => ({ start: Date.parse(`${e.start.dateTime.replace(/Z?$/, "")}Z`), end: Date.parse(`${e.end.dateTime.replace(/Z?$/, "")}Z`) }))
      .filter((b) => Number.isFinite(b.start) && Number.isFinite(b.end));
  } catch (e) {
    await store.saveSettings({ ms_error: e instanceof Error ? e.message.slice(0, 300) : "Outlook did not answer." });
    return [];
  }
}

/** add the booked call to the host's calendar, with the booker as a guest; Outlook sends them the invitation */
export async function outlookAdd(store: BookingStore, b: Booking, t: BookingType, teams: boolean, manage: string): Promise<{ id: string; joinUrl: string | null } | null> {
  const token = await access(store).catch(() => null);
  if (!token) return null;
  try {
    const r = await graph<{ id: string; onlineMeeting?: { joinUrl?: string } | null }>(token, "/me/events", {
      method: "POST",
      body: JSON.stringify({
        subject: `Founders Doc: ${t.name} with ${b.name}${b.company ? ` (${b.company})` : ""}`,
        body: { contentType: "text", content: `${t.name} booked on foundersdoc.com.\n\nMove or cancel: ${manage}` },
        start: { dateTime: b.start_at.replace(/Z$/, ""), timeZone: "UTC" },
        end: { dateTime: b.end_at.replace(/Z$/, ""), timeZone: "UTC" },
        attendees: [{ emailAddress: { address: b.email, name: b.name }, type: "required" }],
        ...(teams ? { isOnlineMeeting: true, onlineMeetingProvider: "teamsForBusiness" } : {}),
        allowNewTimeProposals: false,
        reminderMinutesBeforeStart: 15,
      }),
    });
    return { id: r.id, joinUrl: r.onlineMeeting?.joinUrl ?? null };
  } catch (e) {
    await store.saveSettings({ ms_error: e instanceof Error ? e.message.slice(0, 300) : "Outlook did not add the call." });
    return null;
  }
}

export async function outlookMove(store: BookingStore, b: Booking): Promise<void> {
  if (!b.ms_event_id) return;
  const token = await access(store).catch(() => null);
  if (!token) return;
  await graph(token, `/me/events/${encodeURIComponent(b.ms_event_id)}`, {
    method: "PATCH",
    body: JSON.stringify({ start: { dateTime: b.start_at.replace(/Z$/, ""), timeZone: "UTC" }, end: { dateTime: b.end_at.replace(/Z$/, ""), timeZone: "UTC" } }),
  }).catch(async (e) => store.saveSettings({ ms_error: e instanceof Error ? e.message.slice(0, 300) : "Outlook did not move the call." }));
}

export async function outlookCancel(store: BookingStore, b: Booking, comment: string): Promise<void> {
  if (!b.ms_event_id) return;
  const token = await access(store).catch(() => null);
  if (!token) return;
  await graph(token, `/me/events/${encodeURIComponent(b.ms_event_id)}/cancel`, { method: "POST", body: JSON.stringify({ comment }) }).catch(async (e) =>
    store.saveSettings({ ms_error: e instanceof Error ? e.message.slice(0, 300) : "Outlook did not cancel the call." }),
  );
}
