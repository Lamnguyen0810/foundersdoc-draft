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
  /** 0443: left office, but the date is not on file (Rachel, 24 Dec 2026: "just indicate as ceased but doesn't need to
   *  reflect the date (unless we have the date)"). A former officer, shown "date not on file". Ignored once `ceased` is set. */
  ceasedUndated?: boolean;
  nationality?: string;
  /** Ordinarily resident in Singapore (s 145(1) Companies Act). Absent: not known. */
  resident?: boolean;
};

export type ShareClass = { class: string; issued: number; amount?: number; currency?: string };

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
  /** Whose move it is while it is open (0370). Absent: Founders Doc. */
  waitingOn?: CosecParty;
  /** An extension of time granted (0373): the new due date. */
  extendedTo?: string;
  /** The filing's reference (e.g. ACRA transaction number), once done. */
  ref?: string;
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
  /* 0374: documents taken from the client's emails, with their versions kept. */
  /** The day the email carrying it was sent (`date` is the day the document itself speaks to). */
  received?: string;
  status?: "draft" | "signed";
  /** The same document across versions (file name without dates and version marks). */
  family?: string;
  /** Where the file is kept in the dashboard's private storage. */
  path?: string;
  /** The email it came with. */
  emailId?: string;
  /** 0426: the SHA-256 of the file as it was uploaded (64 hex). The stored file is the uploaded file itself,
   *  byte for byte; this fingerprint lets anyone check that it has not changed. */
  sha256?: string;
  /** From an email only the team may see. Never saved on the client's file: the team's pages work it out from the emails. */
  teamOnly?: boolean;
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
  /** 0415: paid (the invoice shows it settled) but the day is not on file. Shown "Paid" with no date, never
   *  counted in a year's totals, until the team adds the date. Ignored once `paid` is set. */
  paidUndated?: boolean;
};

/** `by`: the initials of the team member who made the change (0373), shown to the team only. */
export type CosecEvent = { date: string; text: string; by?: string };

/** Filings this company does not make, year after year (0373), so they never show as due. */
export type CosecRules = {
  /** No AGM is held: s 175A Companies Act (private company; resolution to dispense, or financial statements sent in time). */
  noAgm?: boolean;
  /** No ECI is filed (IRAS waiver). The team confirms it still applies each year. */
  noEci?: boolean;
};

/** Whose move it is: the client's ("on you") or Founders Doc's. */
export type CosecParty = "client" | "fd";

/** A change the client wants done (appoint a director, transfer shares…), tracked from request to filing (0370). */
export type CosecRequestStatus = "received" | "in_progress" | "signing" | "filed" | "cancelled";
export type CosecRequest = {
  /** "R-0001", unique on the file. */
  id: string;
  /** "Appoint a director", "Share transfer"… (lib/cosec/requests.ts) */
  kind: string;
  title: string;
  detail?: string;
  status: CosecRequestStatus;
  waitingOn: CosecParty;
  /** The fee quoted for it, in S$ (no GST shown). Absent: covered by the retainer or not quoted yet. */
  fee?: number;
  opened: string;
  /** The last day something moved on it (0372), so a request that has gone quiet shows. */
  updated?: string;
  /** Filed or cancelled on. */
  closed?: string;
  ref?: string;
  /** 0411: the invoice that billed its fee. Absent with a fee and completed: still to bill. */
  invoice?: string;
};

/** Register of registrable controllers (s 386AF Companies Act). No ID numbers or addresses are kept here. */
export type CosecController = {
  name: string;
  kind: "Individual" | "Corporate";
  /** How they control the company, e.g. "Holds more than 25% of the shares". */
  nature?: string;
  since?: string;
  ceased?: string;
  /** Particulars confirmed by the controller (s 386AF(9)). Absent: not yet confirmed. */
  confirmed?: boolean;
};
/** Register of nominee directors (s 386AKA): the director and who they act for. */
export type CosecNomineeDirector = { director: string; nominator: string; since?: string; ceased?: string };
/** Register of nominee shareholders (s 386ALA): the shareholder and who they hold for. */
export type CosecNomineeShareholder = { shareholder: string; nominator: string; shares?: number; since?: string; ceased?: string };

/** 0429: how the AGM will be held (Rachel, 23 Dec 2026): the constitution is reviewed first, the client or cosec is
 *  asked by email with only the ways it allows (at most 3), and their answer fills the AGM papers. */
export type AgmWay = "physical" | "virtual" | "written";
export type AgmWayStatus = "allowed" | "not-allowed" | "check";
export type AgmFinding = { way: AgmWay; status: AgmWayStatus; clause?: string; quote?: string; why: string };
export type AgmReview = {
  /** The document reviewed (its title on the file, or "Pasted text"). */
  doc: string;
  on: string;
  /** "ai": the AI read it and its quotes were found in the text; "rules": read by rule (no AI). */
  source: "ai" | "rules";
  findings: AgmFinding[];
  notes: string[];
};
export type AgmAnswer = { way: AgmWay; date?: string; time?: string; venue?: string; link?: string; on: string; by?: string };
export type CosecAgmPlan = {
  /** The financial year, by its end date: "2026-06-30". */
  fye: string;
  review?: AgmReview;
  /** The ways the team confirmed after reading the review: what the email offers (1 to 3). */
  ways?: AgmWay[];
  confirmedOn?: string;
  askedOn?: string;
  askedTo?: string;
  answer?: AgmAnswer;
};

export type CosecData = {
  /** Share capital. 0395: with more than one class, `issued` is the total, `class` is left out and
   *  `classes` holds each one; `treasury` is the ordinary shares the company holds itself (they count in
   *  `issued`, as on the Bizfile, but nobody holds them on the register of members). */
  shares?: { issued: number; paidUp?: number; currency?: string; class?: string; amount?: number; classes?: ShareClass[]; treasury?: number };
  people?: CosecPerson[];
  shareholders?: CosecShareholder[];
  filings?: CosecFiling[];
  documents?: CosecDocument[];
  invoices?: CosecInvoice[];
  /** The retainer: billing period and the month it renews. 0411: Founders Doc's yearly fee (S$, no GST shown),
   *  the next date to bill it and the last time it was billed (lib/cosec/billing.ts). */
  retainer?: { period: string; renews?: string; covers?: string[]; fee?: number; nextBilling?: string; lastBilled?: string };
  /** What happened, for the client and the team alike. (Nothing in `data`
   *  is private to the team: a client member can read the whole row.) */
  history?: CosecEvent[];
  requests?: CosecRequest[];
  rules?: CosecRules;
  /** 0375: the day this file's record starts. Financial years that ended on or before it are not listed (a company that signs up years after incorporation). */
  trackFrom?: string;
  /** The client's own email addresses or domains ("@client.com"): only emails between these and Founders Doc are shown to the client (0374). */
  clientEmails?: string[];
  /** Show the "run your ESOP with us" card on the Overview (0374). */
  esopCard?: boolean;
  /** 0383: the name the client is known by ("Acme"), for email subjects: "FD x Acme Cosec". The registered name stays in `name`. */
  shortName?: string;
  /** 0376: "More from Founders Doc" (FD Sign, FD ESOP, FD AI, FD Consult) on the Overview. Shown unless this is false. */
  promos?: boolean;
  controllers?: CosecController[];
  nomineeDirectors?: CosecNomineeDirector[];
  nomineeShareholders?: CosecNomineeShareholder[];
  /** 0429: how each year's AGM is held, from the constitution review to the client's answer. */
  agmPlans?: CosecAgmPlan[];
  /** 0433: the sender profile this client's emails go out as (public.cosec_senders); the first profile if unset. */
  senderId?: string;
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
  /** 0375: "self" when the owner made this dashboard by signing up and keeps it themselves; absent when Founders Doc keeps the file. Set by the database only. */
  managed?: "self";
  /** The account that made a "self" dashboard. Set by the database only. */
  ownerId?: string;
};

export type CosecDeadlineKind = "eci" | "agm" | "ar" | "tax" | "renewal";
