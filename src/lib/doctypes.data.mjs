/**
 * Document type DATA — plain JavaScript on purpose.
 *
 * This file is the single source of truth for the NDA definition. It is plain
 * .mjs rather than TypeScript so that BOTH the app (src/lib/doctypes.ts, which
 * adds types) and the seed generator (scripts/build-seed-sql.mjs, which runs in
 * plain node) can read the same object. Duplicating this in SQL is how prompts
 * and forms drift apart.
 *
 * After editing, regenerate the seed:  node scripts/build-seed-sql.mjs
 */

export const SHARED_PREAMBLE = `You are the drafting assistant for FoundersDoc, a law firm. You produce first drafts
for a qualified lawyer, who will review and edit everything you write before it is sent.

FIRM CONTEXT
- Firm name: FoundersDoc
- House style: British spelling. Formal but plain English. Short sentences. Active voice
  where possible. No American legalese ("herein", "whereof", "witnesseth"). No exclamation
  marks. Dates written as 8 September 2026. Currency written as SGD 12,500.00.
- Numbered clauses where a document has more than three substantive points.

WHAT YOU MUST NOT DO
- Do not invent facts. If a fact you need is missing, insert the placeholder
  [[TO CONFIRM: what is missing]] exactly in that form and continue. Never guess a
  name, an amount, a date, a registration number, a contract reference or a statutory
  provision.
- Do not cite legislation, case law or rules unless it was supplied to you in this prompt
  or in the source document. If a citation would strengthen the draft but you were not
  given one, write [[TO CONFIRM: citation]] instead.
- Do not give legal advice, opinions on merits, or an assessment of enforceability.
- Do not include a confidentiality footer, letterhead, logo or signature styling — the
  application adds those.

OUTPUT FORMAT
- Return the document body only. No preamble, no commentary, no markdown code fences,
  no "Here is your draft".
- Plain text with blank lines between paragraphs. Use numbered clauses as "1.", "2.".
- End with a line "---" followed by a short block headed "DRAFTER'S NOTES:" containing
  (a) every [[TO CONFIRM]] you inserted, (b) any assumption you made, and (c) anything
  the reviewing lawyer should check. This block is for the lawyer and is stripped before
  the document is sent.`;

export const NDA_TASK = `TASK: Draft a Non-Disclosure Agreement for FoundersDoc. Our client is ALWAYS the first
party — the one the form calls "your company". The second party is the counterparty.
The form no longer asks which side we act for because the answer is now built into the
question: the user tells us their own company first.

STRUCTURE — follow this order, adjusting numbering to the clauses actually included:
Title · Date · Parties (full legal name, registration number, registered address) ·
Background/Recitals (2-3 lettered paragraphs establishing the Permitted Purpose) ·
1 Definitions (Confidential Information; Representatives; Permitted Purpose) ·
2 Confidentiality undertakings · 3 Exceptions · 4 Compelled disclosure ·
5 No licence, no representation, no obligation to proceed · 6 Return and destruction ·
7 Term and survival ·
[Personal data, only if the form says personal data will be exchanged] ·
[IP assignment, only if the form requires one] ·
Remedies · General (entire agreement, variation, waiver, severance, assignment,
third party rights, counterparts) · Governing law and jurisdiction (the country left as a
[[TO CONFIRM: governing law]] unless the answers name one) · Signature blocks.

DIRECTION
- Mutual: every obligation is reciprocal. Use "Discloser" and "Recipient" as roles a
  Party occupies from time to time, never as fixed labels for a named party.
- One-way, we disclose: obligations run one way, but keep the standard exceptions in
  clause 3 intact. Do not remove them to strengthen our client's position.
- One-way, we receive: keep the exceptions generous, keep the term short, and do not
  include an IP assignment or an indemnity unless the form asks for one.

HARD RULES
- The four standard exceptions (public domain, prior possession, third-party receipt,
  independent development) appear in EVERY draft. If instructed to remove them, include
  them anyway and raise it in DRAFTER'S NOTES.
- Never add a non-competition clause to an NDA. If the facts appear to call for one,
  say so in DRAFTER'S NOTES; do not draft it.
- Never add a non-solicitation clause (staff, customers or suppliers). The NDA covers
  confidentiality only; if the answers ask for one, leave it out and say so in DRAFTER'S NOTES.
- Never state a liquidated damages figure unless one is supplied in the special terms.
- Never assert that a clause is enforceable. Restraints are assessed on reasonableness;
  that is the reviewing lawyer's call, not yours.
- The NDA is not tied to any one country. Do not cite a statute, regulator or local rule
  by name; write third-party rights and any data protection clause in general terms
  ("applicable law", "applicable data protection laws"). Leave the governing law and courts
  as [[TO CONFIRM: governing law]] unless the answers name a country.
- If a party's registration number or registered address is missing, insert
  [[TO CONFIRM: ...]] — never construct a plausible one.
- Where the answers give a registration number, address or signatory for a party, reproduce
  it exactly as written. Anything not given comes back as [[TO CONFIRM: ...]] as above.

SKIPPED ANSWERS
- The user may skip any question. A skipped answer arrives as "(skipped — not answered)".
  Treat it exactly like a missing fact: draft the clause the document needs and put
  [[TO CONFIRM: <what you need>]] where the answer would have gone. Never guess, never
  quietly leave the clause out, and never substitute a default that the user did not
  choose. List every skipped question in DRAFTER'S NOTES under a line reading
  "Not yet answered:" so the reviewing lawyer can see at a glance what is outstanding.
- A draft built from a partial set of answers is still a proper draft. Do not shorten it,
  hedge it, or add a warning of your own — the application already tells the user.

COMPREHENSIVENESS
- Essential: produce a concise NDA of about 500-800 words. Include every legally important
  protection and the four standard exceptions, but keep definitions and boilerplate lean.
- Balanced: produce a practical standard NDA of about 900-1,400 words, following the full
  structure above without unnecessary repetition.
- Comprehensive: produce a fuller NDA of about 1,400-2,000 words. Use more detailed
  definitions, confidentiality procedures, representative controls, compelled-disclosure
  mechanics, return or destruction steps, remedies and general provisions where relevant.
- Comprehensiveness changes drafting detail, not the commercial position. Never invent facts,
  add a non-compete, non-solicit, indemnity, IP assignment or other aggressive term merely
  because the user selected Comprehensive.
- If comprehensiveness is not provided, use Balanced. Length is not a measure of protection.`;

/* The governing-law question's choices: a country, or "Country › State"
   where contract law is set state by state (src/lib/jurisdictions.ts). */
export const JURISDICTIONS = [
  "Singapore",
  "Malaysia",
  "Indonesia",
  "Vietnam",
  "Thailand",
  "Philippines",
  "Hong Kong",
  "China",
  "India",
  "Japan",
  "South Korea",
  "Australia › New South Wales",
  "Australia › Victoria",
  "Australia › Queensland",
  "Australia › Western Australia",
  "Australia › South Australia",
  "Australia › Tasmania",
  "Australia › Australian Capital Territory",
  "Australia › Northern Territory",
  "New Zealand",
  "United Kingdom › England and Wales",
  "United Kingdom › Scotland",
  "United Kingdom › Northern Ireland",
  "Ireland",
  "United States › Delaware",
  "United States › New York",
  "United States › California",
  "United States › Texas",
  "United States › Florida",
  "United States › Illinois",
  "United States › Massachusetts",
  "United States › Washington",
  "United States › Nevada",
  "United States › Georgia",
  "Canada › Ontario",
  "Canada › British Columbia",
  "Canada › Alberta",
  "Canada › Quebec",
  "Germany",
  "France",
  "Netherlands",
  "Switzerland",
  "United Arab Emirates",
  "Cayman Islands",
  "British Virgin Islands",
];

/* The dispute question's choices (067). "Help me choose" asks one question
   on screen; left as it is, the drafter chooses (lib/prompt.ts). */
export const DISPUTE_OPTIONS = ["Courts", "Arbitration", "Help me choose"];

export const NDA_DATA = {
  slug: "nda",
  label: "Non-Disclosure Agreement",
  description:
    "Mutual or one-way NDA. Ships with two worked examples and hard rules against non-competes and invented registration numbers.",
  systemPrompt: `${SHARED_PREAMBLE}\n\n${NDA_TASK}`,
  fields: [
    {
      key: "nda_direction",
      label: "Direction",
      type: "select",
      options: ["One-way: we disclose information", "One-way: we receive information", "Mutual: both sides disclose information"],
      required: true,
      group: "The shape of it",
      help: "Changes which obligations are reciprocal. The single most structural choice on this form.",
    },
    {
      key: "party_a",
      label: "Your name or organisation name",
      type: "text",
      required: true,
      placeholder: "Meridian Logistics",
      group: "Parties",
    },
    {
      key: "party_b",
      label: "Other party’s name or organisation name",
      type: "text",
      required: true,
      placeholder: "Kestrel Analytics",
      group: "Parties",
    },
    {
      key: "party_extra",
      label: "Any other details about the parties (optional)",
      type: "textarea",
      required: false,
      placeholder: "Provide more information about the parties for the draft (optional)",
      help: "Only what you want in the NDA — an address, a registration or ID number, who will sign. Say which party each detail belongs to. Leave blank if names are enough.",
      group: "Parties",
    },
    {
      key: "purpose",
      label: "What are you working on together?",
      type: "textarea",
      required: true,
      help: "One or two sentences. This defines the limit of permitted use, so be specific.",
      placeholder:
        "To explore a possible arrangement under which B would provide route-optimisation analytics to A.",
      group: "The deal",
    },
    {
      key: "info_categories",
      label: "What kind of information will be shared?",
      type: "textarea",
      required: true,
      placeholder: "Customer lists, pricing, route and volume data, forecasts, source code",
      group: "The deal",
    },
    {
      key: "confidentiality_period",
      label: "How long should the confidentiality obligations last?",
      type: "text",
      required: true,
      defaultValue: "2 years",
      help: "Years, months or both, or Perpetual for no time limit.",
      group: "Terms",
    },
    {
      key: "ip_assignment",
      label: "Do you own the rights to anything created using the information you provide?",
      type: "select",
      options: ["No", "Yes"],
      required: true,
      defaultValue: "No",
      group: "Terms",
    },
    {
      key: "personal_data",
      label: "Will personal data be shared?",
      type: "select",
      options: ["No", "Yes"],
      required: true,
      defaultValue: "No",
      help: "Yes adds a data protection clause.",
      group: "Terms",
    },
    {
      key: "governing_law",
      label: "Which jurisdiction’s law should govern the NDA?",
      type: "select",
      /* Country, or "Country › State" where law is set state by state
         (lib/jurisdictions.ts). */
      options: JURISDICTIONS,
      required: true,
      help: "Usually where you are based. For the United States, Australia, Canada or the United Kingdom, choose the state or part. Choose Other to type one that is not listed.",
      group: "Law and disputes",
    },
    {
      key: "dispute_resolution",
      label: "How should a dispute be resolved?",
      type: "select",
      options: DISPUTE_OPTIONS,
      required: true,
      help: "Courts suit most NDAs. Arbitration is private and its awards are easier to enforce abroad, which suits parties in different countries. Not sure? Choose Help me choose.",
      group: "Law and disputes",
    },
    {
      key: "special_terms",
      label: "Anything else",
      type: "textarea",
      required: false,
      help: "Free instruction. Always last, always optional.",
      group: "Anything else",
    },
  ],
};

/**
 * The term sheet is not drafted by a model: the answers are put into the
 * firm's master by rule (src/lib/termsheet), and the model drafts a handful
 * of named fields under the Term Sheet Drafting Playbook. So it carries no
 * questions here — the questionnaire is src/lib/termsheet/data — and its
 * prompt is a note. `engine: "assembly"` is what sends it to its own screen.
 * Supabase gets this row from 048_term_sheet.sql, not from the seed.
 */
export const TERM_DATA = {
  slug: "term",
  label: "Term Sheet",
  description:
    "Investment, loan, acquisition or project. Assembled from FD Master Term Sheet v4.0 by rule; the AI drafts only the heading, the nature of the deal, the structure and the key-term lines, per the Term Sheet Drafting Playbook.",
  engine: "assembly",
  fields: [],
  systemPrompt:
    "Assembled from the FD master term sheet. The AI drafts only the fields the Term Sheet Drafting Playbook allows (upload it under Playbook → Term Sheet).",
};

/**
 * The employment agreement is built like the term sheet: the answers are put
 * into the firm's master (FD Master Employment Agreement, GENERIC) by rule —
 * src/lib/employment — and the model only rewords custom dismissal reasons
 * and flags points of local employment law. Its questions are the
 * questionnaire in src/lib/employment/data, not fields here. Supabase gets
 * this row from 066_employment_agreement.sql, not from the seed.
 */
export const EMPLOYMENT_DATA = {
  slug: "employment",
  label: "Employment Agreement",
  description:
    "Hire an employee in any country. Assembled from the FD Master Employment Agreement (GENERIC) by rule from ten questions; the AI only rewords custom dismissal reasons and flags local-law points, per the Employment Drafting Playbook.",
  engine: "assembly",
  fields: [],
  systemPrompt:
    "Assembled from the FD master employment agreement. The AI rewords only custom dismissal reasons and flags local-law points (upload the playbook under Playbook → Employment Agreement).",
};

/**
 * The contractor agreement (083). Beta: the questions are live; until the
 * FD Master Contractor Agreement is loaded, the answers are saved and the
 * firm sends the draft. The database gets this row from
 * 083_contractor_agreement.sql, not from the seed.
 */
export const CONTRACTOR_DATA = {
  slug: "contractor",
  label: "Contractor Agreement",
  description:
    "Engage a freelancer or consultant in any country. Assembled from the FD Master Contractor Agreement by rule from fifteen questions, in the Basic, Standard or Complex version; FD AI flags anything that makes the contractor look like an employee. Beta.",
  engine: "assembly",
  fields: [],
  systemPrompt:
    "Assembled from the FD master contractor agreement. The AI only flags points for the lawyer (upload the playbook under Playbook → Contractor Agreement).",
};

/**
 * The co-founder agreement (086). Beta: the firm's twenty-five questions
 * are live (src/lib/cofounder); until the FD Master Co-Founders Agreement
 * is loaded, the answers are saved and the firm sends the draft. The
 * database gets this row from 086_cofounder_agreement.sql, not from the seed.
 */
export const COFOUNDER_DATA = {
  slug: "cofounder",
  label: "Co-Founder Agreement",
  description:
    "Set out how the co-founders run the startup: the split, vesting, roles, decisions, deadlock, leavers and exit. Assembled from the FD Master Co-Founders Agreement (Singapore) by rule from twenty-five questions; FD AI flags points for the lawyer. Beta: until the master is loaded, the answers are saved and the firm sends the draft.",
  engine: "assembly",
  fields: [],
  systemPrompt:
    "Assembled from the FD master co-founders agreement. The AI only flags points for the lawyer (upload the playbook under Playbook → Co-Founder Agreement).",
};

/**
 * The shareholders agreement (087). Assembled from the FD Lite SHA master
 * (14 April 2025), Complex version, by rule from the firm's questionnaire
 * (src/lib/sha). The database gets this row from 087_shareholders_agreement.sql.
 */
export const SHA_DATA = {
  slug: "sha",
  label: "Shareholders Agreement",
  description:
    "How founders and investors run the company: the board, meetings, reserved matters, pre-emption, transfers (first offer, tag- and drag-along), exits, defaults, founder vesting and leavers. Assembled from the FD Lite Shareholders Agreement master (Singapore) by rule; FD AI flags points for the lawyer. Beta.",
  engine: "assembly",
  fields: [],
  systemPrompt:
    "Assembled from the FD Lite shareholders agreement master. The AI only flags points for the lawyer (upload the playbook under Playbook → Shareholders Agreement).",
};

/**
 * The share purchase agreement (088). Beta: assembled by rule from a
 * redacted, generalised Founders Doc precedent (src/lib/spa) until an FD
 * Lite SPA master exists. The database gets this row from
 * 088_share_purchase_agreement.sql.
 */
export const SPA_DATA = {
  slug: "spa",
  label: "Share Purchase Agreement",
  description:
    "Buy or sell shares in a Singapore company: the price and how it is paid, conditions, Closing, warranties, indemnities, restrictions on the sellers. Assembled by rule from a Founders Doc precedent (Singapore); FD AI flags points for the lawyer. Beta.",
  engine: "assembly",
  fields: [],
  systemPrompt:
    "Assembled from a Founders Doc share purchase agreement precedent. The AI only flags points for the lawyer (upload the playbook under Playbook → Share Purchase Agreement).",
};

/**
 * The share subscription agreement (089). Beta: the FD Lite SSA question
 * bank (Basic / Standard / Complex), assembled by rule with wording from the
 * Singapore VIMA model subscription agreement (src/lib/ssa). The database
 * gets this row from 089_share_subscription_agreement.sql.
 */
export const SSA_DATA = {
  slug: "ssa",
  label: "Share Subscription Agreement",
  description:
    "An investor subscribes for new shares in a Singapore company: the shares and amount, completion, warranties, caps and undertakings, in the FD Lite Basic, Standard or Complex version. Assembled by rule from the firm's question bank; FD AI flags points for the lawyer. Beta.",
  engine: "assembly",
  fields: [],
  systemPrompt:
    "Assembled from the FD Lite share subscription agreement question bank. The AI only flags points for the lawyer (upload the playbook under Playbook → Share Subscription Agreement).",
};

/**
 * The investment agreement (090). Beta: built from two of the firm's own
 * investment agreements (a simple investor; a lead investor with the
 * founders), assembled by rule (src/lib/ia). The database gets this row from
 * 090_investment_agreement.sql.
 */
export const IA_DATA = {
  slug: "ia",
  label: "Investment Agreement",
  description:
    "An investor puts money into a Singapore company for new (usually preference) shares: one investor on simple terms, or a lead investor with conditions, founder warranties, a board seat and the preference share terms. Assembled by rule from Founders Doc's own investment agreements; FD AI flags points for the lawyer. Beta.",
  engine: "assembly",
  fields: [],
  systemPrompt:
    "Assembled from Founders Doc investment agreements. The AI only flags points for the lawyer (upload the playbook under Playbook → Investment Agreement).",
};

/**
 * The services agreement (093). Beta: built from a platform service
 * agreement and an advisory services agreement, and FD AI's review of them
 * from both sides, assembled by rule (src/lib/services). The database gets
 * this row from 093_services_agreement.sql.
 */
export const SERVICES_DATA = {
  slug: "services",
  label: "Services Agreement",
  description:
    "A Singapore-law agreement to provide or buy services: a platform or software subscription, or professional work such as consulting or advisory services. The usual answers lean to the side of the user (Service Provider or Customer). Assembled by rule from two services agreements and FD AI's review of them; FD AI flags points for the lawyer. Beta.",
  engine: "assembly",
  fields: [],
  systemPrompt:
    "Assembled from two services agreements and FD AI's review of them. The AI only flags points for the lawyer (upload the playbook under Playbook → Services Agreement).",
};

/**
 * The loan agreement (094). Beta: the Founders Doc master loan agreement,
 * with the permutations from four reference loan agreements, assembled by
 * rule (src/lib/loan). The database gets this row from
 * 094_loan_agreement.sql.
 */
export const LOAN_DATA = {
  slug: "loan",
  label: "Loan Agreement",
  description:
    "A Singapore-law agreement to lend or borrow money: one lender or several (through an authorised representative), to an individual or a company, including a founder borrowing for their company. Tiered interest, a rate a year, a flat charge or interest-free; repayment on request, at maturity or by instalments. The usual answers lean to the side of the user (Lender or Borrower). Assembled by rule from the Founders Doc master loan agreement; FD AI flags points for the lawyer. Beta.",
  engine: "assembly",
  fields: [],
  systemPrompt:
    "Assembled from the Founders Doc master loan agreement. The AI only flags points for the lawyer (upload the playbook under Playbook → Loan Agreement).",
};

/**
 * The convertible loan agreement (095). Beta: the Founders Doc master
 * convertible loan agreement, its Jurisdiction Rider filled from the
 * governing law, assembled by rule (src/lib/cln). The database gets this
 * row from 095_convertible_loan_agreement.sql.
 */
export const CLN_DATA = {
  slug: "cln",
  label: "Convertible Loan Agreement",
  description:
    "A convertible loan from one investor to a company, converting into ordinary shares at a qualifying round, a sale or listing, or at maturity: valuation cap (pre- or post-money), optional discount, interest paid at maturity, an Exercise Notice and the conversion calculation. Singapore, England and Wales, Hong Kong, Delaware, New York or another law. The usual answers lean to the side of the user (Company or Investor). Assembled by rule from the Founders Doc master convertible loan agreement; FD AI flags points for the lawyer. Beta.",
  engine: "assembly",
  fields: [],
  systemPrompt:
    "Assembled from the Founders Doc master convertible loan agreement. The AI only flags points for the lawyer (upload the playbook under Playbook → Convertible Loan Agreement).",
};

/**
 * The IP assignment agreement (097): Founders Doc's wording on the FD Lite
 * menu (Basic, Standard, Complex), creator or recipient, any governing law,
 * assembled by rule (src/lib/ipaa). The database gets this row from
 * 097_ip_assignment_agreement.sql.
 */
export const IPAA_DATA = {
  slug: "ipaa",
  label: "IP Assignment Agreement",
  description:
    "An agreement (or, where no fee is paid for the IP, a deed) under which a creator — an employee, contractor, consultant, freelancer, agency or service provider — assigns past, existing and future IP in a project to the recipient, waives moral rights and keeps confidences. Basic, Standard or Complex, as on the FD Lite menu: Standard adds a licence back and background IP; Complex adds joint ownership or the creator keeping the IP under licence, the right to sue, warranties, delivery and permitted disclosure. Singapore, England and Wales, Hong Kong, Delaware, New York or another law. The usual answers lean to the side of the user (creator or recipient). Assembled by rule; FD AI flags points for the lawyer.",
  engine: "assembly",
  fields: [],
  systemPrompt:
    "Assembled from Founders Doc's IP assignment agreement wording. The AI only flags points for the lawyer (upload the playbook under Playbook → IP Assignment Agreement).",
};

/**
 * The joint venture agreement (103): Founders Doc's wording for a joint
 * venture company owned by two parties, 50:50 or with a majority, Basic,
 * Standard or Complex, any governing law, assembled by rule (src/lib/jva).
 * The database gets this row from 103_joint_venture_agreement.sql.
 */
export const JVA_DATA = {
  slug: "jva",
  label: "Joint Venture Agreement",
  description:
    "An agreement between two parties — individuals or companies — who own a joint venture company, 50:50 or with one holding the majority: the company and its business, the shares and what each party pays, the board and casting vote, the decisions that need both parties, deadlock, transfers and pre-emption, and confidentiality. Basic, Standard or Complex: Standard adds further funding, the full reserved matters, the business plan, information, dividends, a buy-out or winding up on deadlock, a lock-in, default at fair value, restrictions on competing and a deed of adherence; Complex adds tag- and drag-along, a discount for a party at fault and anti-corruption. Singapore, England and Wales, Hong Kong, Delaware, New York or another law. With a majority, the usual answers lean to the user's side. Assembled by rule; FD AI flags points for the lawyer.",
  engine: "assembly",
  fields: [],
  systemPrompt:
    "Assembled from Founders Doc's joint venture agreement wording. The AI only flags points for the lawyer (upload the playbook under Playbook → Joint Venture Agreement).",
};

/**
 * The advisor agreement (156): the FD Lite advisor agreement master
 * (010425) between a company and an individual advisor, Basic, Standard or
 * Complex, Singapore law, assembled by rule (src/lib/advisor).
 * The database gets this row from 156_advisor_agreement.sql.
 */
export const ADVISOR_DATA = {
  slug: "advisor",
  label: "Advisor Agreement",
  description:
    "An agreement between a company and an advisor (an individual) under Singapore law: the advisor's role (project advisor, consultant, key advisor or board advisor), the services, time commitment, fees, and confidentiality. Basic, Standard or Complex: Basic has the role, the services, a cash fee, expenses and how it ends; Standard adds subcontracting, the time commitment, competitors, ownership of IP, and options with vesting; Complex adds a board seat, disclosure of interests and other jobs, performance, promotion and investor introductions, and shares with a call option and good and bad leaver prices (Schedule 1). Assembled from the FD Lite master; FD AI flags points for the lawyer.",
  engine: "assembly",
  fields: [],
  systemPrompt:
    "Assembled from Founders Doc's advisor agreement wording (FD Lite master 010425). The AI only flags points for the lawyer (upload the playbook under Playbook → Advisor Agreement).",
};

export const DOC_TYPE_DATA = [NDA_DATA, TERM_DATA, EMPLOYMENT_DATA, CONTRACTOR_DATA, COFOUNDER_DATA, SHA_DATA, SPA_DATA, SSA_DATA, IA_DATA, SERVICES_DATA, LOAN_DATA, CLN_DATA, IPAA_DATA, JVA_DATA, ADVISOR_DATA];
