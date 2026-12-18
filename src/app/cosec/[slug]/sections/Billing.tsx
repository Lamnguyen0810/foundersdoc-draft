"use client";

import { useState } from "react";
import { invoiceStatus } from "@/lib/cosec/deadlines";
import { toBill } from "@/lib/cosec/billing";
import { addInvoice, billRequest, billRetainer, markInvoicePaid, markInvoiceUnpaid, removeInvoice, updateInvoice } from "@/lib/cosec/edit";
import type { CosecCompany, CosecInvoice } from "@/lib/cosec/types";
import { PageHead } from "../../ui/Shell";
import Icon from "../../ui/Icon";
import { ActionButton, Empty, Field, FormModal, RowMenu, str, useFile, type MenuItem } from "../../ui/kit";
import { day, money } from "../../ui/format";

/** Billing (0368): totals, the retainer and each invoice with its actions. */

const amountOf = (f: FormData) => Number(str(f, "amount").replace(/[^\d.]/g, ""));
const plusDays = (iso: string, n: number) => new Date(Date.parse(`${iso}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

function InvoiceForm({ inv, title, submit, onClose, change }: { inv?: Partial<CosecInvoice>; title: string; submit: string; onClose: () => void; change: (x: CosecInvoice) => (c: CosecCompany) => CosecCompany }) {
  const { today } = useFile();
  return (
    <FormModal
      title={title}
      submit={submit}
      onClose={onClose}
      change={(f) => change({ number: str(f, "number"), description: str(f, "description"), amount: amountOf(f), currency: "SGD", issued: str(f, "issued"), due: str(f, "due"), paid: inv?.paid, paidUndated: inv?.paidUndated })}
    >
      <Field label="Invoice number" name="number" value={inv?.number} placeholder="e.g. INV-1300" required />
      <Field label="Amount (S$)" name="amount" value={inv?.amount} inputMode="decimal" placeholder="980" required />
      <Field label="What for" name="description" value={inv?.description} placeholder="e.g. Annual cosec renewal fee (2027–2028)" full />
      <Field label="Issued" name="issued" type="date" value={inv?.issued ?? today} required />
      <Field label="Due" name="due" type="date" value={inv?.due ?? plusDays(today, 7)} required />
    </FormModal>
  );
}

export default function Billing() {
  const { company: c, today, team } = useFile();
  const [edit, setEdit] = useState<number | null>(null);
  const invoices = (c.data.invoices ?? []).map((inv, i) => ({ inv, i, st: invoiceStatus(inv, today) })).sort((a, b) => b.inv.issued.localeCompare(a.inv.issued));
  const open = invoices.filter((x) => x.st !== "paid");
  const late = open.filter((x) => x.st === "overdue");
  const year = today.slice(0, 4);
  const paidYear = invoices.filter((x) => x.inv.paid?.startsWith(year)).reduce((n, x) => n + x.inv.amount, 0);
  const r = c.data.retainer;
  /* 0411: what to invoice next (team only) */
  const bills = team ? toBill(c, today) : [];

  return (
    <>
      <PageHead title="Billing" desc={team ? "Invoices and the retainer. Mark an invoice paid when the money is in." : "Our invoices to your company, and what is paid and outstanding."}>
        <ActionButton label="Add invoice" teamOnly render={(close) => <InvoiceForm title="Add an invoice" submit="Add" onClose={close} change={(inv) => (x) => addInvoice(x, inv)} />} />
      </PageHead>

      <section className="cs-cards three">
        <div className={`cs-card${late.length ? " alert" : ""}`}>
          <p className="k">Outstanding</p>
          <p className="big">{money(open.reduce((n, x) => n + x.inv.amount, 0))}</p>
          <p className="s">{open.length ? `${open.length} open${late.length ? ` · ${late.length} overdue` : ""}` : "Nothing outstanding"}</p>
        </div>
        <div className="cs-card">
          <p className="k">Paid in {year}</p>
          <p className="big">{money(paidYear)}</p>
          <p className="s">{invoices.filter((x) => x.inv.paid?.startsWith(year)).length} invoice(s)</p>
        </div>
        <div className="cs-card">
          <p className="k">Retainer</p>
          <p className="big">{r?.period ?? "—"}</p>
          <p className="s">
            {r?.renews ? `Renews ${day(r.renews)}` : team ? "Set it in Settings" : "To confirm"}
            {team && r?.nextBilling ? ` · bill ${r.fee !== undefined ? money(r.fee) + " " : ""}on ${day(r.nextBilling)}` : ""}
          </p>
        </div>
      </section>

      {team && (
        <section className="cs-box flush">
          <div className="cs-box-h">
            <h3>To bill</h3>
            <span className="cs-note">{bills.length ? "Issue these invoices" : r?.nextBilling ? `Nothing yet · next retainer bill ${day(r.nextBilling)}` : "Set the retainer's next billing date in Settings"}</span>
          </div>
          {bills.length > 0 && (
            <div className="cs-table cs-inv">
              <table>
                <thead>
                  <tr>
                    <th>What</th>
                    <th>When</th>
                    <th className="num">Amount</th>
                    <th>Status</th>
                    <th className="act" aria-label="Actions" />
                  </tr>
                </thead>
                <tbody>
                  {bills.map((b) => (
                    <tr key={b.kind + (b.requestId ?? "")} className={b.state === "late" ? "overdue" : ""}>
                      <td>
                        <b>{b.label}</b>
                        {b.requestId ? <span className="cs-note"> · {b.requestId}</span> : null}
                      </td>
                      <td className="nowrap">{day(b.date)}</td>
                      <td className="num nowrap">{b.amount !== undefined ? <b>{money(b.amount)}</b> : "—"}</td>
                      <td>
                        <span className={`cs-pill ${b.state === "late" ? "bad" : "warn"}`}>{b.state === "late" ? "Late to bill" : b.state === "soon" ? "Bill soon" : "Work done · bill now"}</span>
                      </td>
                      <td className="act">
                        <ActionButton
                          label="Issue invoice"
                          teamOnly
                          render={(close) => (
                            <InvoiceForm
                              title={`Invoice: ${b.label}`}
                              submit="Add invoice"
                              inv={{ amount: b.amount, description: b.kind === "retainer" ? `Annual cosec retainer${r?.period ? ` (${r.period})` : ""}` : b.label }}
                              onClose={close}
                              change={(inv) => (x) => (b.kind === "retainer" ? billRetainer(x, inv) : billRequest(x, b.requestId!, inv))}
                            />
                          )}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      <section className="cs-box flush">
        <div className="cs-box-h">
          <h3>Invoices</h3>
          <span className="cs-note">{invoices.length} in total</span>
        </div>
        {invoices.length ? (
          <div className="cs-table cs-inv">
            <table>
              <thead>
                <tr>
                  <th>Invoice</th>
                  <th>What for</th>
                  <th className="cs-rule">Issued</th>
                  <th>Due</th>
                  <th className="num">Amount</th>
                  <th>Status</th>
                  <th className="act" aria-label="Actions" />
                </tr>
              </thead>
              <tbody>
                {invoices.map(({ inv, i, st }) => {
                  const paid: MenuItem = {
                    label: inv.paidUndated && !inv.paid ? "Add the paid date" : "Mark paid",
                    icon: "check",
                    render: (close) => (
                      <FormModal title={`Mark ${inv.number} paid`} intro={`${money(inv.amount, inv.currency)} · ${inv.description}`} submit="Mark paid" saved="Marked paid" onClose={close} change={(f) => (x) => markInvoicePaid(x, i, str(f, "date"))}>
                        <Field label="Paid on" name="date" type="date" value={today} required />
                      </FormModal>
                    ),
                  };
                  const editItem: MenuItem = { label: "Edit", icon: "edit", render: (close) => <InvoiceForm inv={inv} title={`Edit ${inv.number}`} submit="Save" onClose={close} change={(n) => (x) => updateInvoice(x, i, n)} /> };
                  const unpaid: MenuItem = { label: "Mark not paid", icon: "undo", render: (close) => <FormModal title={`Mark ${inv.number} not paid?`} submit="Mark not paid" onClose={close} change={() => (x) => markInvoiceUnpaid(x, i)} /> };
                  const cancel: MenuItem = { label: "Cancel invoice", icon: "trash", danger: true, render: (close) => <FormModal title={`Cancel ${inv.number}?`} intro="It comes off the dashboard and a line is added to the history. Issue a credit note in the accounts as usual." submit="Cancel invoice" danger onClose={close} change={() => (x) => removeInvoice(x, i)} /> };
                  return (
                    <tr key={inv.number} className={`${st === "overdue" ? "overdue" : ""}${team ? " click" : ""}`} onClick={team ? () => setEdit(i) : undefined}>
                      <td className="nowrap">
                        <b>{inv.number}</b>
                      </td>
                      <td>{inv.description}</td>
                      <td className="nowrap cs-rule">{day(inv.issued)}</td>
                      <td className="nowrap">{day(inv.due)}</td>
                      <td className="num nowrap">
                        <b>{money(inv.amount, inv.currency)}</b>
                      </td>
                      <td>
                        <span className={`cs-pill ${st === "paid" ? "ok" : st === "overdue" ? "bad" : "warn"}`}>{st === "paid" ? (inv.paid ? `Paid ${day(inv.paid)}` : "Paid") : st === "overdue" ? "Overdue" : "Due"}</span>
                      </td>
                      <td className="act">{st === "paid" ? <RowMenu teamOnly items={inv.paid ? [editItem, unpaid, cancel] : [paid, editItem, unpaid, cancel]} /> : <RowMenu teamOnly primary={paid} items={[editItem, cancel]} />}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty icon="receipt" title="No invoices yet" />
        )}
      </section>

      {r?.covers?.length ? (
        <section className="cs-box">
          <div className="cs-box-h">
            <h3>Retainer {r.period} covers</h3>
          </div>
          <ul className="cs-covers">
            {r.covers.map((x) => (
              <li key={x}>
                <Icon name="check" size={14} /> {x}
              </li>
            ))}
          </ul>
          <p className="cs-note">Disbursements and ad hoc matters are charged separately.</p>
        </section>
      ) : null}

      {edit !== null && c.data.invoices?.[edit] && <InvoiceForm inv={c.data.invoices[edit]} title={`Edit ${c.data.invoices[edit].number}`} submit="Save" onClose={() => setEdit(null)} change={(n) => (x) => updateInvoice(x, edit, n)} />}
    </>
  );
}
