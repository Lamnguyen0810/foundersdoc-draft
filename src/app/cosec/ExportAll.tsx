"use client";

import { useState } from "react";
import { deadlinesFor, invoiceStatus } from "@/lib/cosec/deadlines";
import { isOpen } from "@/lib/cosec/requests";
import type { CosecCompany } from "@/lib/cosec/types";
import Icon from "./ui/Icon";

/** Every live client as one Excel file (0370): clients, open filings, open requests, invoices. Made in the browser; nothing leaves it. */
export default function ExportAll({ companies, today }: { companies: CosecCompany[]; today: string }) {
  const [busy, setBusy] = useState(false);
  async function run() {
    setBusy(true);
    try {
      const [{ default: JSZip }, { writeXlsx }] = await Promise.all([import("jszip"), import("@/lib/onpoint/xlsxWrite")]);
      const blank = (cols: string[]) => [Object.fromEntries(cols.map((k) => [k, ""]))];
      const clients = companies.map((c) => ({ Client: c.name, UEN: c.uen ?? "", "FYE (MM-DD)": c.fye, Incorporated: c.incorporated ?? "", Status: c.status ?? "", "Registered office": c.registeredOffice ?? "" }));
      const filings = companies.flatMap((c) => deadlinesFor(c, today).filter((d) => d.status !== "done").map((d) => ({ Client: c.name, Filing: d.title, Due: d.due, Status: d.status === "check" ? "To confirm" : d.status === "overdue" ? "Overdue" : d.status === "soon" ? "Due soon" : "Upcoming", "Waiting on": d.waitingOn === "client" ? "Client" : "Founders Doc", Note: d.note ?? "" })));
      const requests = companies.flatMap((c) => (c.data.requests ?? []).filter(isOpen).map((r) => ({ Client: c.name, Request: r.id, "What for": r.kind, Title: r.title, Status: r.status.replace("_", " "), "Waiting on": r.waitingOn === "client" ? "Client" : "Founders Doc", "Fee (S$)": r.fee ?? "", Received: r.opened })));
      const invoices = companies.flatMap((c) => (c.data.invoices ?? []).map((i) => ({ Client: c.name, Invoice: i.number, "What for": i.description, "Amount (S$)": i.amount, Issued: i.issued, Due: i.due, Paid: i.paid ?? "", Status: invoiceStatus(i, today) })));
      const blob = await writeXlsx<Blob>(new JSZip(), {
        Clients: clients.length ? clients : blank(["Client"]),
        "Open filings": filings.length ? filings : blank(["Client", "Filing", "Due", "Status", "Waiting on", "Note"]),
        "Open requests": requests.length ? requests : blank(["Client", "Request", "What for", "Title", "Status", "Waiting on", "Fee (S$)", "Received"]),
        Invoices: invoices.length ? invoices : blank(["Client", "Invoice", "What for", "Amount (S$)", "Issued", "Due", "Paid", "Status"]),
      });
      const url = URL.createObjectURL(blob);
      Object.assign(document.createElement("a"), { href: url, download: `fd-cosec-clients-${today}.xlsx` }).click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } finally {
      setBusy(false);
    }
  }
  return (
    <button type="button" className="cs-btn" onClick={() => void run()} disabled={busy || !companies.length}>
      <Icon name="table" /> {busy ? "Preparing…" : "Export Excel"}
    </button>
  );
}
