"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { signNew } from "@/lib/cosec/edit";
import type { CosecCompany } from "@/lib/cosec/types";
import Icon, { type IconName } from "./Icon";

/**
 * The client file's state on the page and the team's editing kit (0368):
 * the file, a save that sends the whole file back (refused if someone else
 * saved first), a pop-up form, a row menu and a short "Saved" note.
 */

type Change = (c: CosecCompany) => CosecCompany;
type FileCtx = {
  company: CosecCompany;
  /** A Founders Doc admin. */
  team: boolean;
  /** May change this file: the team, or the owner of a dashboard they made themselves (0375). */
  edit: boolean;
  /** A dashboard its owner made by signing up and keeps themselves. */
  self: boolean;
  preview: boolean;
  today: string;
  /** Apply a change and save it. Resolves to an error message, or null when saved. */
  save: (change: Change, saved?: string) => Promise<string | null>;
};

const Ctx = createContext<FileCtx | null>(null);
export const useFile = () => {
  const c = useContext(Ctx);
  if (!c) throw new Error("useFile outside FileProvider");
  return c;
};

export function FileProvider({ company, team, edit = team, self = false, preview, today, actor = "FD", children }: { company: CosecCompany; team: boolean; edit?: boolean; self?: boolean; preview: boolean; today: string; actor?: string; children: ReactNode }) {
  const router = useRouter();
  const [note, setNote] = useState<string | null>(null);

  const save = useCallback(
    async (change: Change, saved = "Saved") => {
      let next: CosecCompany;
      try {
        next = signNew(company, change(company), actor);
      } catch (e) {
        return e instanceof Error ? e.message : "That did not work.";
      }
      try {
        const res = await fetch(`/api/cosec/companies/${company.slug}`, {
          method: "PUT",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ ...next, version: company.version }),
        });
        const j = (await res.json().catch(() => null)) as {
          error?: string;
        } | null;
        if (!res.ok) return j?.error ?? "Could not save.";
      } catch {
        return "Could not reach the server. Check the connection and try again.";
      }
      setNote(saved);
      router.refresh();
      return null;
    },
    [company, router, actor],
  );

  useEffect(() => {
    if (!note) return;
    const t = setTimeout(() => setNote(null), 2600);
    return () => clearTimeout(t);
  }, [note]);

  return (
    <Ctx.Provider value={{ company, team, edit, self, preview, today, save }}>
      {children}
      {note &&
        createPortal(
          <div className="cs-saved" role="status">
            <Icon name="check" /> {note}
          </div>,
          document.body,
        )}
    </Ctx.Provider>
  );
}

/* ── Pop-up form ─────────────────────────────────────────────────────── */

/**
 * A form in a pop-up. `change` turns what was typed into a change to the
 * file; it may throw an Error with a message for the team.
 */
export function FormModal({
  title,
  intro,
  submit = "Save",
  saved,
  danger,
  wide,
  change,
  onClose,
  children,
}: {
  title: string;
  intro?: ReactNode;
  submit?: string;
  saved?: string;
  danger?: boolean;
  wide?: boolean;
  change: (f: FormData) => Change;
  onClose: () => void;
  children?: ReactNode;
}) {
  const { save, preview } = useFile();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const box = useRef<HTMLFormElement>(null);
  const id = useId();

  useEffect(() => {
    const first = box.current?.querySelector<HTMLElement>(
      "input:not([type=hidden]),select,textarea,button[type=submit]",
    );
    first?.focus();
    const esc = (e: KeyboardEvent) => e.key === "Escape" && !busy && onClose();
    window.addEventListener("keydown", esc);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", esc);
      document.body.style.overflow = "";
    };
  }, [busy, onClose]);

  async function submitForm(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    let fn: Change;
    try {
      fn = change(new FormData(e.currentTarget));
    } catch (err) {
      setBusy(false);
      return setError(err instanceof Error ? err.message : "Check the form.");
    }
    const msg = await save(fn, saved);
    setBusy(false);
    if (msg) setError(msg);
    else onClose();
  }

  return createPortal(
    <div
      className="cs-overlay"
      onMouseDown={(e) => e.target === e.currentTarget && !busy && onClose()}
    >
      <form
        ref={box}
        className={`cs-modal${wide ? " wide" : ""}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={id}
        onSubmit={submitForm}
        noValidate
      >
        <div className="cs-modal-h">
          <h3 id={id}>{title}</h3>
          <button
            type="button"
            className="cs-icon-btn"
            aria-label="Close"
            onClick={onClose}
            disabled={busy}
          >
            <Icon name="x" />
          </button>
        </div>
        <div className="cs-modal-b">
          {intro && <p className="cs-note">{intro}</p>}
          {children && <div className="cs-form">{children}</div>}
          {error && (
            <p className="cs-err" role="alert">
              <Icon name="alert" /> {error}
            </p>
          )}
        </div>
        <div className="cs-modal-f">
          {preview && (
            <span className="cs-note">
              Preview: changes are kept on this computer only.
            </span>
          )}
          <button
            type="button"
            className="cs-btn"
            onClick={onClose}
            disabled={busy}
          >
            Cancel
          </button>
          <button
            type="submit"
            className={`cs-btn ${danger ? "danger" : "gold"}`}
            disabled={busy}
          >
            {busy ? "Saving…" : submit}
          </button>
        </div>
      </form>
    </div>,
    document.body,
  );
}

/** A button that opens a pop-up form. For whoever may change the file; `teamOnly` keeps it to Founders Doc. */
export function ActionButton({
  label,
  icon = "plus",
  variant = "gold",
  small,
  teamOnly,
  anyone,
  render,
}: {
  label: string;
  icon?: IconName;
  variant?: "gold" | "plain";
  small?: boolean;
  teamOnly?: boolean;
  /** 0383: also for a client's own login, which may change nothing else (sending a request). The server allows only that. */
  anyone?: boolean;
  render: (close: () => void) => ReactNode;
}) {
  const { team, edit } = useFile();
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  if (!(teamOnly ? team : edit || anyone)) return null;
  return (
    <>
      <button
        type="button"
        className={`cs-btn ${variant === "gold" ? "gold" : ""}${small ? " sm" : ""}`}
        onClick={() => setOpen(true)}
      >
        <Icon name={icon} /> {label}
      </button>
      {open && render(close)}
    </>
  );
}

/* ── Row menu ────────────────────────────────────────────────────────── */

export type MenuItem = {
  label: string;
  icon: IconName;
  danger?: boolean;
  render: (close: () => void) => ReactNode;
};

/**
 * The "…" on a row (team only): opens a short menu; each item opens its
 * pop-up form. `primary` shows the most likely action as a button beside it.
 */
export function RowMenu({
  items,
  primary,
  teamOnly,
  anyone,
}: {
  items: MenuItem[];
  primary?: MenuItem;
  teamOnly?: boolean;
  /** 0383: also for a client's own login (cancelling their own open request). */
  anyone?: boolean;
}) {
  const { team, edit } = useFile();
  /* The menu is drawn in <body> at the button's position, so a table or a
     card that clips its overflow cannot cut it off; it opens upwards near
     the bottom of the window. */
  const [menu, setMenu] = useState<{
    top: number;
    right: number;
    up: boolean;
  } | null>(null);
  const [active, setActive] = useState<MenuItem | null>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const close = useCallback(() => setActive(null), []);

  const btn = useRef<HTMLButtonElement>(null);
  const place = useCallback(() => {
    const r = btn.current?.getBoundingClientRect();
    if (!r) return null;
    const up = r.bottom + 44 * items.length + 16 > window.innerHeight;
    return {
      top: up ? r.top - 4 : r.bottom + 4,
      right: window.innerWidth - r.right,
      up,
    };
  }, [items.length]);
  const toggle = () => setMenu((m) => (m ? null : place()));

  useEffect(() => {
    if (!menu) return;
    const out = (e: MouseEvent) =>
      !wrap.current?.contains(e.target as Node) &&
      !list.current?.contains(e.target as Node) &&
      setMenu(null);
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setMenu(null);
    /* Follow the button when the page scrolls or resizes. */
    const move = () => setMenu(place());
    document.addEventListener("mousedown", out);
    document.addEventListener("keydown", esc);
    window.addEventListener("scroll", move, true);
    window.addEventListener("resize", move);
    return () => {
      document.removeEventListener("mousedown", out);
      document.removeEventListener("keydown", esc);
      window.removeEventListener("scroll", move, true);
      window.removeEventListener("resize", move);
    };
  }, [menu, place]);

  if (!(teamOnly ? team : edit || anyone) || (!items.length && !primary)) return null;
  return (
    <div className="cs-rowact" ref={wrap} onClick={(e) => e.stopPropagation()}>
      {primary && (
        <button
          type="button"
          className="cs-btn sm"
          title={primary.label}
          aria-label={primary.label}
          onClick={() => setActive(primary)}
        >
          <Icon name={primary.icon} />{" "}
          <span className="lbl">{primary.label}</span>
        </button>
      )}
      {items.length > 0 && (
        <button
          type="button"
          className="cs-icon-btn"
          aria-label="More actions"
          aria-haspopup="menu"
          ref={btn}
          aria-expanded={!!menu}
          onClick={toggle}
        >
          <Icon name="dots" />
        </button>
      )}
      {menu &&
        createPortal(
          <div
            ref={list}
            className="cs-menu"
            role="menu"
            style={{
              top: menu.top,
              right: menu.right,
              transform: menu.up ? "translateY(-100%)" : undefined,
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {items.map((i) => (
              <button
                key={i.label}
                type="button"
                role="menuitem"
                className={i.danger ? "danger" : undefined}
                onClick={() => {
                  setMenu(null);
                  setActive(i);
                }}
              >
                <Icon name={i.icon} /> {i.label}
              </button>
            ))}
          </div>,
          document.body,
        )}
      {active && active.render(close)}
    </div>
  );
}

/* ── Form fields ─────────────────────────────────────────────────────── */

export const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

export function Field({
  label,
  name,
  type = "text",
  value,
  placeholder,
  hint,
  required,
  full,
  list,
  inputMode,
}: {
  label: string;
  name: string;
  type?: string;
  value?: string | number;
  placeholder?: string;
  hint?: string;
  required?: boolean;
  full?: boolean;
  list?: string;
  inputMode?: "decimal" | "numeric";
}) {
  return (
    <label className={full ? "full" : undefined}>
      <span>
        {label}
        {required && <i aria-hidden> *</i>}
      </span>
      <input
        name={name}
        type={type}
        defaultValue={value ?? ""}
        placeholder={placeholder}
        list={list}
        inputMode={inputMode}
      />
      {hint && <small>{hint}</small>}
    </label>
  );
}

export function Select({
  label,
  name,
  value,
  options,
  full,
  hint,
}: {
  label: string;
  name: string;
  value?: string;
  options: (string | [string, string])[];
  full?: boolean;
  hint?: string;
}) {
  return (
    <label className={full ? "full" : undefined}>
      <span>{label}</span>
      <select name={name} defaultValue={value ?? ""}>
        {options.map((o) => {
          const [v, l] = Array.isArray(o) ? o : [o, o];
          return (
            <option key={v} value={v}>
              {l}
            </option>
          );
        })}
      </select>
      {hint && <small>{hint}</small>}
    </label>
  );
}

export function TextArea({
  label,
  name,
  value,
  placeholder,
  full = true,
  hint,
}: {
  label: string;
  name: string;
  value?: string;
  placeholder?: string;
  full?: boolean;
  hint?: string;
}) {
  return (
    <label className={full ? "full" : undefined}>
      <span>{label}</span>
      <textarea
        name={name}
        defaultValue={value ?? ""}
        placeholder={placeholder}
        rows={3}
      />
      {hint && <small>{hint}</small>}
    </label>
  );
}

export function Empty({
  icon,
  title,
  children,
}: {
  icon: IconName;
  title: string;
  children?: ReactNode;
}) {
  return (
    <div className="cs-emptybox">
      <span className="cs-emptyic">
        <Icon name={icon} size={20} />
      </span>
      <p className="t">{title}</p>
      {children && <p className="s">{children}</p>}
    </div>
  );
}
