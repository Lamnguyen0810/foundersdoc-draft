import "server-only";
import { DEMO_COSEC, DEMO_OTHERS } from "./demo";
import type { CosecEmail } from "./emails";
import type { CosecCompany } from "./types";

/**
 * The preview company's edits, kept in memory on a machine with no database
 * (local development only), so the team's buttons can be tried end to end.
 * Gone on restart. Never used when Supabase is set up: there, /cosec/demo is
 * read-only sample data.
 */

const g = globalThis as unknown as { __cosecDemo?: CosecCompany; __cosecEmails?: CosecEmail[]; __cosecFiles?: Map<string, { type: string; bytes: Uint8Array }> };
export const getDemo = (): CosecCompany => g.__cosecDemo ?? DEMO_COSEC;
export const setDemo = (c: CosecCompany) => {
  g.__cosecDemo = { ...c, version: new Date().toISOString() };
};

/** The preview's sample clients: the one that can be edited, and two that are read-only. */
export const demoClients = (): CosecCompany[] => [getDemo(), ...DEMO_OTHERS];
export const demoClient = (slug: string): CosecCompany => demoClients().find((c) => c.slug === slug) ?? getDemo();

/* 0374: the preview's emails and files, in memory too (local development only). */
export const demoEmails = (): CosecEmail[] => (g.__cosecEmails ??= []);
export const demoFiles = () => (g.__cosecFiles ??= new Map());
/** What the preview blocks, so the rule can be tried: COSEC_BLOCKED, or a made-up address. */
export const demoBlocked = (): string[] => (process.env.COSEC_BLOCKED ?? "blocked.example").split(",").map((x) => x.trim().toLowerCase()).filter((x) => x.length >= 3);
