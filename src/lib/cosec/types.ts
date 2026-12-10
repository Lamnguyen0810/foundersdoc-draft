/**
 * A cosec client's file (0364): one company Founders Doc is company
 * secretary for. Stored as one row in public.cosec_companies (157); the
 * lists live in its `data` so a new kind of entry needs no new table.
 */

export type CosecPerson = {
  name: string;
  /** "Director", "Secretary", "Auditor", "Registrable controller"… */
  role: string;
  appointed?: string; // ISO date
  /** Left office on (ISO date). Kept on the file as a former officer. */
  ceased?: string;
  nationality?: string;
  /** Ordinarily resident in Singapore (s 145(1) Companies Act). Absent: not known. */
  resident?: boolean;
};

export type CosecShareholder = { name: string; shares: number; class?: string };

/** A filing or task done (or in hand) for a financial year. */
export type CosecFiling = {
  /** The financial year it belongs to, by its end date: "2026-06-30". */
  fye: string;
  kind: CosecDeadlineKind | "other";
  title?: string;
  /** Done on (ISO date). Absent: not done yet. */
  done?: string;
  /** Not known yet whether it was needed or done: shown "To confirm", not
   *  "Overdue", until the team checks. */
  check?: boolean;
  /** Not needed for this year (e.g. ECI waived): counted as done, shown "Not required". */
  notRequired?: boolean;
  note?: string;
};

export type CosecDocument = {
  title: string;
  date?: string;
  /** "Bizfile", "AGM", "Financial statements", "Tax", "ESOP", "Engagement"… */
  folder: string;
  /** Where it is kept (Drive, FD Sign), if linked. */
  href?: string;
  signed?: boolean;
};

export type CosecInvoice = {
  number: string;
  description: string;
  amount: number;
  currency?: string;
  issued: string;
  due: string;
  /** "paid" | "due" | "overdue" is worked out from `paid` and `due`. */
  paid?: string;
};

export type CosecEvent = { date: string; text: string };

export type CosecData = {
  shares?: { issued: number; paidUp?: number; currency?: string; class?: string; amount?: number };
  people?: CosecPerson[];
  shareholders?: CosecShareholder[];
  filings?: CosecFiling[];
  documents?: CosecDocument[];
  invoices?: CosecInvoice[];
  /** The retainer: billing period and the month it renews. */
  retainer?: { period: string; renews?: string; covers?: string[] };
  /** What happened, for the client and the team alike. (Nothing in `data`
   *  is private to the team: a client member can read the whole row.) */
  history?: CosecEvent[];
};

export type CosecCompany = {
  slug: string;
  name: string;
  uen?: string;
  incorporated?: string;
  companyType?: string;
  registeredOffice?: string;
  /** Financial year end, as "MM-DD" (e.g. "06-30"). */
  fye: string;
  status?: string;
  /** e.g. "ESOP holding company" */
  tag?: string;
  data: CosecData;
  /** The row's updated_at when it was read: a save is refused if the file
   *  changed since (two people editing at once). */
  version?: string;
};

export type CosecDeadlineKind = "eci" | "agm" | "ar" | "tax" | "renewal";
