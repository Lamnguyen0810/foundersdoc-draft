"use client";

import { useCallback, useEffect, useState } from "react";
import { visitLine } from "@/lib/cosec/visits";
import Icon from "../../ui/Icon";
import { day } from "../../ui/format";

/**
 * Settings → Client access (0383, team only): the email addresses that may open this dashboard with their
 * own login, and the "Email access" button that sends one of them the access email. Adding an address sends
 * nothing by itself. The person signs in at /cosec/access with a 6-digit code, as for the ESOP dashboard.
 */

type Member = { email: string; added: string; visit?: { last_at: string; visits: number } };
type Say = { tone: "ok" | "bad"; text: string } | null;

export default function ClientAccess({ slug }: { slug: string }) {
  const [members, setMembers] = useState<Member[] | null>(null);
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState("");
  const [asking, setAsking] = useState("");
  const [say, setSay] = useState<Say>(null);

  const call = useCallback(async (url: string, method: string, body?: object) => {
    const res = await fetch(url, { method, headers: body ? { "Content-Type": "application/json" } : undefined, body: body ? JSON.stringify(body) : undefined });
    const j = (await res.json().catch(() => ({}))) as { members?: Member[]; message?: string; error?: string };
    return { ok: res.ok, ...j };
  }, []);

  useEffect(() => {
    let live = true;
    void call(`/api/cosec/members?slug=${encodeURIComponent(slug)}`, "GET")
      .then((r) => live && (r.ok ? setMembers(r.members ?? []) : (setMembers([]), setSay({ tone: "bad", text: r.error || "Could not read the list." }))))
      .catch(() => live && (setMembers([]), setSay({ tone: "bad", text: "Could not read the list." })));
    return () => {
      live = false;
    };
  }, [call, slug]);

  async function run(key: string, work: () => Promise<Say>) {
    setBusy(key);
    setSay(null);
    try {
      setSay(await work());
    } catch {
      setSay({ tone: "bad", text: "Something went wrong. Please try again." });
    } finally {
      setBusy("");
      setAsking("");
    }
  }

  const add = (e: React.FormEvent) => {
    e.preventDefault();
    const v = email.trim().toLowerCase();
    if (!v) return;
    void run("add", async () => {
      const r = await call("/api/cosec/members", "POST", { slug, email: v });
      if (!r.ok) return { tone: "bad", text: r.error || "Could not add it." };
      setMembers(r.members ?? []);
      setEmail("");
      return { tone: "ok", text: `${v} added. Nothing has been emailed: press “Email access” when you are ready.` };
    });
  };
  const remove = (m: Member) =>
    void run(`rm:${m.email}`, async () => {
      const r = await call("/api/cosec/members", "DELETE", { slug, email: m.email });
      if (!r.ok) return { tone: "bad", text: r.error || "Could not remove it." };
      setMembers(r.members ?? []);
      return { tone: "ok", text: `${m.email} can no longer open this dashboard.` };
    });
  const invite = (m: Member) =>
    void run(`mail:${m.email}`, async () => {
      const r = await call("/api/cosec/access-invite", "POST", { company: slug, email: m.email });
      return r.ok ? { tone: "ok", text: `Access email sent to ${m.email}.` } : { tone: "bad", text: r.error || "Could not send it." };
    });

  const n = members?.length ?? 0;
  return (
    <section className="cs-box">
      <div className="cs-box-h">
        <h3>Client access</h3>
        <span className={`cs-pill ${n ? "ok" : "mute"}`}>{members === null ? "…" : n ? `${n} login${n === 1 ? "" : "s"}` : "Off"}</span>
      </div>
      <p className="cs-note">
        The email addresses that can open this dashboard with their own login. They see the client view and can send a request; they cannot change any record. Adding an address sends nothing. “Email access” sends that person the access email;
        they sign in with a 6-digit code sent to their address, with no password.
      </p>

      {n > 0 && (
        <ul className="cs-acc">
          {(members ?? []).map((m) => (
            <li key={m.email}>
              <span className="cs-acc-who">
                <b>{m.email}</b>
                <small>
                  Added {day(m.added.slice(0, 10))} · <span className={m.visit ? "cs-acc-seen" : undefined}>{visitLine(m.visit)}</span>
                </small>
              </span>
              <span className="cs-acc-act">
                {asking === m.email ? (
                  <>
                    <span className="cs-acc-ask">Remove this login?</span>
                    <button type="button" className="cs-btn sm danger-line" disabled={!!busy} onClick={() => remove(m)}>
                      {busy === `rm:${m.email}` ? "Removing…" : "Yes, remove"}
                    </button>
                    <button type="button" className="cs-btn sm" disabled={!!busy} onClick={() => setAsking("")}>
                      Keep
                    </button>
                  </>
                ) : (
                  <>
                    <button type="button" className="cs-btn sm" disabled={!!busy} onClick={() => invite(m)}>
                      <Icon name="mail" /> {busy === `mail:${m.email}` ? "Sending…" : "Email access"}
                    </button>
                    <button type="button" className="cs-btn sm" disabled={!!busy} onClick={() => setAsking(m.email)}>
                      Remove
                    </button>
                  </>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}

      <form className="cs-acc-add" onSubmit={add}>
        <input type="email" required aria-label="Email address to add" placeholder="name@client.com" value={email} onChange={(e) => setEmail(e.target.value)} />
        <button type="submit" className="cs-btn sm gold" disabled={!!busy}>
          <Icon name="plus" /> {busy === "add" ? "Adding…" : "Add login"}
        </button>
      </form>
      {say && (
        <p className={say.tone === "ok" ? "cs-acc-ok" : "cs-err"} role="status">
          {say.text}
        </p>
      )}
    </section>
  );
}
