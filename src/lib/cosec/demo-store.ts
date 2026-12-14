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

const g = globalThis as unknown as { __cosecSelf?: CosecCompany[]; __cosecDemo?: CosecCompany; __cosecEmails?: CosecEmail[]; __cosecFiles?: Map<string, { type: string; bytes: Uint8Array }> };
export const getDemo = (): CosecCompany => g.__cosecDemo ?? DEMO_COSEC;
export const setDemo = (c: CosecCompany) => {
  g.__cosecDemo = { ...c, version: new Date().toISOString() };
};

/* 0375: dashboards made on the sign-up page in the preview, in memory too. */
export const demoSelf = (): CosecCompany[] => (g.__cosecSelf ??= []);
export const saveDemoSelf = (c: CosecCompany): boolean => {
  const list = demoSelf();
  const i = list.findIndex((x) => x.slug === c.slug);
  if (i < 0) return false;
  list[i] = { ...c, managed: "self", ownerId: list[i].ownerId, version: new Date().toISOString() };
  return true;
};
/** The preview can be looked at as an owner would see it: COSEC_PREVIEW_AS=owner. */
export const previewAsOwner = () => process.env.COSEC_PREVIEW_AS === "owner";
/** …or as a client of Founders Doc sees their file (0383): COSEC_PREVIEW_AS=client. */
export const previewAsClient = () => process.env.COSEC_PREVIEW_AS === "client";

/** The preview's sample clients: the one that can be edited, and two that are read-only. */
export const demoClients = (): CosecCompany[] => [getDemo(), ...DEMO_OTHERS, ...demoSelf()];
export const demoClient = (slug: string): CosecCompany => demoClients().find((c) => c.slug === slug) ?? getDemo();

/* 0374: the preview's emails and files, in memory too (local development only). */
export const demoEmails = (): CosecEmail[] => (g.__cosecEmails ??= []);
export const demoFiles = () => (g.__cosecFiles ??= new Map());
/** What the preview blocks, so the rule can be tried: COSEC_BLOCKED, or a made-up address. */
export const demoBlocked = (): string[] => (process.env.COSEC_BLOCKED ?? "blocked.example").split(",").map((x) => x.trim().toLowerCase()).filter((x) => x.length >= 3);
