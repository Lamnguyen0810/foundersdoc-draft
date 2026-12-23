import Link from "next/link";

/** 0428: the two sides of FD Cosec, each with its own link: companies (/fd-cosec) and cosec providers (/fd-cosec/providers). */
export default function FdCosecTabs({ on }: { on: "companies" | "providers" }) {
  return (
    <nav className="fc-tabs" aria-label="FD Cosec">
      <Link href="/fd-cosec" className={on === "companies" ? "on" : undefined} aria-current={on === "companies" ? "page" : undefined}>
        For companies
      </Link>
      <Link href="/fd-cosec/providers" className={on === "providers" ? "on" : undefined} aria-current={on === "providers" ? "page" : undefined}>
        For cosec providers
      </Link>
    </nav>
  );
}
