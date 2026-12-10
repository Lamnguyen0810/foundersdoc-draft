"use client";

import { deadlinesFor } from "@/lib/cosec/deadlines";
import { deadlinesIcs } from "@/lib/cosec/ics";
import type { CosecCompany } from "@/lib/cosec/types";
import Icon from "../ui/Icon";

/** Every live client's open deadlines as one calendar file (0368), for the team's Outlook calendar. */
export default function CalendarAll({ companies, today }: { companies: CosecCompany[]; today: string }) {
  function download() {
    const items = companies.flatMap((company) => deadlinesFor(company, today).filter((d) => d.status !== "done").map((deadline) => ({ company, deadline })));
    const url = URL.createObjectURL(new Blob([deadlinesIcs("Founders Doc – cosec deadlines", items, new Date().toISOString())], { type: "text/calendar;charset=utf-8" }));
    const a = Object.assign(document.createElement("a"), { href: url, download: "fd-cosec-deadlines.ics" });
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return (
    <button type="button" className="cs-btn" onClick={download}>
      <Icon name="download" /> Add all to calendar
    </button>
  );
}
