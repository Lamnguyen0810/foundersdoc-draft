/** 0405: the parts of the exact Word conversion that need no network (tested in word-exact.test.ts). */

/** Graph's simple upload takes up to 4 MB; bigger files go up in chunks (a multiple of 320 KiB) */
export const SIMPLE_MAX = 4 * 1024 * 1024;
export const CHUNK = 320 * 1024 * 12;

/** byte ranges for a chunked upload: [start, endExclusive] */
export function chunks(size: number, step = CHUNK): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  for (let s = 0; s < size; s += step) out.push([s, Math.min(size, s + step)]);
  return out;
}

/** a random, meaningless file name for the copy in the app folder (never the client's file name) */
export function tempName(rand: string): string {
  return `fdsign-${rand.replace(/[^a-z0-9-]/gi, "").slice(0, 40)}.docx`;
}
