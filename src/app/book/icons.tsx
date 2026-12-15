/** Small line icons for the booking pages (0393), drawn in the current text colour. */
const P = {
  clock: "M12 20.5a8.5 8.5 0 1 0 0-17 8.5 8.5 0 0 0 0 17zM12 7.5V12l3 2",
  check: "m5 12.5 4.5 4.5L19 7.5",
  arrow: "M5 12h14M13 6l6 6-6 6",
  back: "M19 12H5M11 6l-6 6 6 6",
  left: "M14.5 6 8.5 12l6 6",
  right: "M9.5 6l6 6-6 6",
  lock: "M6.5 10.5h11v9.5h-11zM8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5",
  calendar: "M4 6.5h16V20H4zM4 10.5h16M8.5 3.5v5M15.5 3.5v5",
  video: "M3.5 7h11v10h-11zM14.5 10.5l6-3.5v10l-6-3.5",
  bolt: "M13 3 5 13.5h6L10 21l8-10.5h-6z",
  user: "M12 11.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM5 20c.7-3.6 3.4-5.5 7-5.5s6.3 1.9 7 5.5",
  doc: "M7 3.5h7l4 4v13H7zM14 3.5v4h4",
} as const;
export type IconName = keyof typeof P;
export default function I({ n, s = 16 }: { n: IconName; s?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={s} height={s} fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={P[n]} />
    </svg>
  );
}
