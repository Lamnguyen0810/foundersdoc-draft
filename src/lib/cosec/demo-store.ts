import "server-only";
import { DEMO_COSEC, DEMO_OTHERS } from "./demo";
import type { CosecCompany } from "./types";

/**
 * The preview company's edits, kept in memory on a machine with no database
 * (local development only), so the team's buttons can be tried end to end.
 * Gone on restart. Never used when Supabase is set up: there, /cosec/demo is
 * read-only sample data.
 */

const g = globalThis as unknown as { __cosecDemo?: CosecCompany };
export const getDemo = (): CosecCompany => g.__cosecDemo ?? DEMO_COSEC;
export const setDemo = (c: CosecCompany) => {
  g.__cosecDemo = { ...c, version: new Date().toISOString() };
};

/** The preview's sample clients: the one that can be edited, and two that are read-only. */
export const demoClients = (): CosecCompany[] => [getDemo(), ...DEMO_OTHERS];
export const demoClient = (slug: string): CosecCompany => demoClients().find((c) => c.slug === slug) ?? getDemo();
