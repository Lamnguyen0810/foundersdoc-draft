import type { CosecCompany, CosecPerson } from "./types";

/**
 * Quick checks on a client's officers and shares (0368). Read on Singapore
 * Statutes Online (via the firm's statute tool) on 10 Dec 2026:
 *
 *   s 145(1)  at least one director ordinarily resident in Singapore
 *   s 171(1)  one or more secretaries, each a natural person resident in Singapore
 *   s 171(1E) a sole director must not act or be appointed as the secretary
 *   s 171(4A) the office of secretary must not be vacant for more than 6 months
 *
 * `ok: null` means the file does not say (e.g. residency), so the team checks.
 * Pure, so it is tested without a database.
 */

export type Check = { ok: boolean | null; label: string; rule: string; detail?: string };

/** 0443: a former officer: left on a date, or left with the date not on file. */
export const isFormer = (p: CosecPerson) => !!p.ceased || !!p.ceasedUndated;
export const current = (people: CosecPerson[] = []) => people.filter((p) => !isFormer(p));
const isRole = (p: CosecPerson, r: RegExp) => r.test(p.role);
const DIRECTOR = /director/i;
const SECRETARY = /secretary/i;
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

export function officerChecks(c: CosecCompany): Check[] {
  const people = current(c.data.people);
  const directors = people.filter((p) => isRole(p, DIRECTOR) && !/alternate/i.test(p.role));
  const secretaries = people.filter((p) => isRole(p, SECRETARY));
  const out: Check[] = [];

  out.push({ ok: directors.length > 0, label: "At least one director", rule: "s 145(1) Companies Act", detail: directors.length ? `${directors.length} director${directors.length === 1 ? "" : "s"}` : "No director on the file" });

  const resident = directors.some((d) => d.resident === true);
  const unknown = directors.some((d) => d.resident === undefined);
  out.push({
    ok: resident ? true : unknown ? null : false,
    label: "A director ordinarily resident in Singapore",
    rule: "s 145(1) Companies Act",
    detail: resident ? directors.filter((d) => d.resident).map((d) => d.name).join(", ") : unknown ? "Residency not recorded – to confirm" : "No resident director",
  });

  out.push({ ok: secretaries.length > 0, label: "Company secretary appointed", rule: "s 171(1) and (4A) Companies Act", detail: secretaries.length ? secretaries.map((s) => s.name).join(", ") : "No secretary – the office must not be vacant for more than 6 months" });

  if (directors.length === 1) {
    const clash = secretaries.some((s) => same(s.name, directors[0].name));
    out.push({ ok: !clash, label: "Sole director is not also the secretary", rule: "s 171(1E) Companies Act", detail: clash ? `${directors[0].name} is the only director and the secretary` : undefined });
  }

  const issued = c.data.shares?.issued;
  const treasury = c.data.shares?.treasury ?? 0;
  const held = (c.data.shareholders ?? []).reduce((n, h) => n + h.shares, 0);
  if (issued !== undefined) {
    /* 0395: treasury shares count in the issued number but nobody holds them */
    const ok = held + treasury === issued;
    const tr = treasury ? ` + ${treasury.toLocaleString("en-SG")} treasury` : "";
    out.push({
      ok,
      label: "Shareholdings add up to the issued shares",
      rule: "Register of members",
      detail: ok ? `${held.toLocaleString("en-SG")} shares${tr}` : `${held.toLocaleString("en-SG")} held${tr} against ${issued.toLocaleString("en-SG")} issued`,
    });
  }
  return out;
}
