/**
 * Advisor Agreement — the wording FD AI assembles from.
 *
 * The approved wording is the FD Lite Advisor Agreement master
 * ("FD Lite I Advisor Agreement [Master] [010425]", 1 April 2025): Table A
 * (Summary of Advisor Terms) and Clauses 1 to 8, with its options (the
 * Advisor's role, the time commitment, the remuneration, the costs, who owns
 * the IP and how the agreement ends) and Schedule 1 (Vesting Schedule).
 *
 * The FD Lite menu (Rachel to 8Clicks, Round 1) decides what each version
 * has:
 *
 *   Basic     type of advisor (role description) · compensation in cash, with
 *             its milestones · termination with and without cause ·
 *             confidentiality
 *   Standard  + frequency and length of the engagement (Time Commitment) ·
 *             options under the ESOP · competing interests (No Conflicts) ·
 *             post-termination obligations · indemnity · intellectual
 *             property · the master's warranties, limitation of liability
 *             and third-party rights
 *   Complex   + the IP protection mechanism (assignment, vesting of IP,
 *             moral rights) · a Board seat · how performance disputes are
 *             resolved · cash with shares or options · share buyback (good
 *             and bad leaver) · call option · re-designation · transfer
 *             restrictions · drag along on an exit · non-disparagement ·
 *             promotional rights · competing interests and other commitments
 *
 * The master does not have wording for the Complex share terms ("drag along,
 * restrictions on share transfer, re-designation rights, call option rights
 * — they will need an additional section even though they are not reflected
 * in the MD", FD Lite team, 25 March 2025). That wording is Founders Doc's
 * own, taken from its advisor agreement precedents (Veridian, v8; Zenith
 * Learning Group) in the master's style, and marked `fd: true`: it is listed
 * in the admin console as "FD supplementary — for FD review".
 *
 * Singapore law and the Singapore courts, as the master.
 *
 * Grammar slips in the master are corrected, the meaning unchanged:
 * "arising out of or related to" · "do not apply" · "such other services" ·
 * "the Parties fail" · "the Parties shall jointly assess" · "of value to
 * them" · "an offence of a criminal nature" · "voluntarily or
 * involuntarily" · "supersedes and cancels".
 *
 * Markup, as the other masters: {{field}}, {{clause:id}}, {{section:id}},
 * {{item:id}} (a Table A item, "item (3)"), **bold**. Where a point has
 * versions, each is kept and keyed (`when`); the assembler picks by the
 * answers and the level.
 */

export const MASTER_VERSION = "AA-010425";
export const MASTER_LOADED = true;

export interface MasterSub {
  ref: string | null;
  text: string;
  subs?: MasterSub[];
  when?: string;
  fd?: boolean;
}

export interface MasterClause {
  id: string;
  when?: string;
  text: string;
  subs?: MasterSub[];
  tail?: string;
  /** Not in the FD Lite master: Founders Doc's precedents, for FD review. */
  fd?: boolean;
}

export interface MasterSection {
  id: string;
  heading: string;
  when?: string;
  clauses: MasterClause[];
}

export interface Definition {
  term: string;
  text: string;
  when?: string;
  subs?: MasterSub[];
  tail?: string;
  fd?: boolean;
}

/* ── the front ────────────────────────────────────────────────────────── */

export const TITLE = "ADVISOR AGREEMENT";
export const MADE_ON = 'This Advisor Agreement (the "**Agreement**") is made on {{date}}';
export const BETWEEN = "Between:";
export const PARTY_COMPANY =
  "{{name}} (Registration Number {{id_no}}), a company incorporated in {{jurisdiction}} with its registered office at {{address}} (or as may be updated from time to time)";
/** The master has the Advisor as a company only; an individual advisor is Veridian's. */
export const PARTY_INDIVIDUAL = "{{name}} (identity card / passport number {{id_no}}), of {{address}}";
export const PARTIES_COLLECTIVE = '(collectively, the "**Parties**" and each, a "**Party**").';
export const WHEREAS =
  "**WHEREAS** the Advisor has agreed to provide advisory services to the Company, this Agreement sets out the terms on which the Advisor shall be engaged by the Company.";
export const TABLE_A_TITLE = "**Table A: Summary of Advisor Terms**";
export const TABLE_A_NOTE = "**This summary should not be a substitute for reading the terms of this Agreement in full.**";
export const AGREED = "**NOW THEREFORE**, the Parties hereby agree as follows:";

/* ── Table A ──────────────────────────────────────────────────────────── */

/** Item (2)(a): the Advisor's role (the master's Options A to D). */
export const ROLE: Record<string, string> = {
  project:
    "The Advisor is engaged on a project basis and shall perform the Services as defined in this Agreement or as otherwise agreed in writing by the Parties from time to time. The Advisor shall have no continuing obligations beyond the completion of each discrete project unless otherwise agreed.",
  consultant:
    "The Advisor is engaged on a consultancy basis to provide specialised services and expert advice. The Advisor may be consulted on an ad hoc or recurring basis as needed by the Company.",
  key: "The Advisor shall serve in a key advisory capacity, offering strategic guidance on {{domain}}. {{key_director}}",
  board:
    "The Advisor shall serve in a board advisory capacity, participating in discussions and providing input on strategic decisions at the Board level.{{board_no_director}}",
};
export const KEY_NOT_DIRECTOR =
  "The Advisor shall not serve as a director or officer of the Company, but may be consulted on significant decisions impacting the Company's direction.";
export const KEY_DIRECTOR = "The Advisor may be consulted on significant decisions impacting the Company's direction.";
export const BOARD_NOT_DIRECTOR =
  " For the avoidance of doubt, the Advisor shall not be a statutory director under applicable law and shall have no fiduciary duties.";

/** Item (2)(b). */
export const SUBCONTRACT: Record<string, string> = {
  no: "The Advisor is not entitled to sub-contract, outsource or assign its duties and responsibilities to a third party.",
  notice:
    "The Advisor is entitled to sub-contract, outsource or assign its duties and responsibilities to a third party provided that prior written notice is provided to the Company.",
};

/** Item (2)(c): the Advisor also holds a Board position. */
export const BOARD_SEAT =
  "The Advisor shall also be appointed to the board of directors of the Company and shall perform their duties in accordance with the Company's constitution and applicable laws.";

/** Item (3): Time Commitment (the master's Options A to D). */
export const TIME: Record<string, string> = {
  fixed: "On a regular basis, with a fixed time commitment of {{hours}}.",
  adhoc: "On an ad hoc basis, with an approximate time commitment of {{hours}}.",
  project: "Engagement tied to specific tasks, deliverables or milestones, as outlined in this Agreement.",
  mutual: "On a flexible basis, with time commitment to be agreed between the parties from time to time.",
};

/** Item (4): Remuneration (the master's Options A and B/C, and (c) for shares). */
export const PAY: Record<string, string> = {
  milestone:
    "The Advisor shall be compensated upon the Company's written confirmation that specific project milestones, as mutually agreed and documented in writing by the Parties, have been satisfactorily completed by the Advisor, with payment to be made within {{pay_days}} days of such confirmation",
  time: "The Company shall pay the Advisor a fee of {{fee}}{{fee_per}}. On the last Business Day of {{cycle}} during the Appointment, the Advisor shall submit to the Company an invoice in respect of the Services provided and the amount of fee payable for the Services provided during that time period",
  /** fd: the TF's "invoice on completion", in the master's words. */
  completion:
    "The Company shall pay the Advisor a fee of {{fee}}. On the completion of the Services, the Advisor shall submit to the Company an invoice in respect of the Services provided and the amount of fee payable for the Services",
  shares: "the Company shall issue the Advisor such number of Advisor Shares as specified in and in accordance with the terms set out in Schedule 1 (Vesting Schedule)",
  /** fd: options rather than shares. */
  options: "the Company shall grant the Advisor options over such number of Advisor Shares as specified in and in accordance with the terms set out in Schedule 1 (Vesting Schedule)",
};

/** Item (5): Termination of Agreement. */
export const ENDING: Record<string, string> = {
  notice: "{{notice}} prior written notice",
  fixed: "A fixed term of {{term}} from the Commencement Date{{renew}}",
  breach: "Termination for breach only, as set out in {{clause:termination}} (Termination of Agreement) and {{clause:default}} (Event of Default)",
};

/* ── the definitions and interpretation ──────────────────────────────── */

export const DEFINITIONS: Definition[] = [
  {
    term: "Advisor Shares",
    when: "equity",
    text: "refers to the shares issued by the Company to the Advisor as detailed in this Agreement, in accordance with the terms agreed between the Parties{{shares_def_tail}};",
  },
  { term: "Appointment", text: "has the meaning given to it in {{clause:commencement}} (Commencement);" },
  { term: "Board", when: "board_def", fd: true, text: "refers to the board of directors of the Company, from time to time;" },
  {
    term: "Business Day",
    text: "means a day (excluding Saturdays, Sundays and public holidays) on which commercial banks generally are open in Singapore for the transaction of normal banking business;",
  },
  { term: "Confidential Information", text: "has the meaning given to it in {{clause:ci}} (Confidential Information);" },
  {
    term: "Equity Financing Event",
    when: "drag",
    fd: true,
    text: "means a bona fide transaction or series of transactions with the principal purpose of raising capital, pursuant to which the Company issues and sells shares in the capital of the Company at a fixed valuation after the date of this Agreement, as determined by the Board;",
  },
  {
    term: "Intellectual Property Rights",
    when: "ip",
    text: "means intellectual property rights, including rights in or arising out of patents, trade, service and other marks, layout design rights, registered designs, design rights (and applications for all of the same), copyrights, rights affording equivalent protection to copyrights and design rights;",
  },
  {
    term: "Liquidity Event",
    when: "drag",
    fd: true,
    text: "refers to the occurrence of any of the following events:",
    subs: [
      {
        ref: "(a)",
        text: "the Company or a majority shareholder of the Company entering into a binding agreement with a third party on arms' length terms pursuant to which the third party is to acquire (other than by way of a subscription for new shares) fifty per cent (50%) or more of the voting shares of the Company, and that agreement becomes unconditional;",
      },
      {
        ref: "(b)",
        text: "the Company entering into a binding agreement for the disposal of all or substantially all of the Company's assets (as determined by the Board), and that agreement becomes unconditional;",
      },
      {
        ref: "(c)",
        text: "the Company entering into a binding agreement to amalgamate with any other company (whether or not it is the continuing company), in a transaction that is in substance the same as those transactions described above, and that agreement becomes unconditional;",
      },
      { ref: "(d)", text: "the admission of all or any of the shares or the securities of the Company to the Singapore stock exchange, or to such other internationally recognised stock exchange; or" },
      {
        ref: "(e)",
        text: "any other event or series of events that together have the effect of allowing a realisation of substantially all the shares in, or substantially all of the assets (as determined by the Board) of, the Company,",
      },
    ],
    tail: 'Provided That a transaction shall not constitute a "Liquidity Event" if its sole purpose is to re-domicile, or to create a holding company that will be owned in substantially the same proportions by the persons who held equity in the Company immediately prior to such transaction, or such other similar transactions;',
  },
  { term: "Related Rights", when: "licence", text: "has the meaning given to it in {{clause:licence}} (Grant of Licence);" },
  { term: "Repurchase Option", when: "repurchase", fd: true, text: "has the meaning given to it in {{clause:repurchase}} (Repurchase Option);" },
  { term: "Services", text: "has the meaning given to it in {{clause:services}} (Services);" },
  { term: "Term", text: "has the meaning given to it in {{clause:duration}} (Duration); and" },
  {
    term: "Works",
    when: "ip",
    text: "shall mean inventions, information, discoveries, ideas, processes, methods, works of authorship, developments, concepts, documents, articles, reports and/or any other materials, whether or not patentable, copyrightable or subject to other forms of protection.",
  },
];

export const INTERPRETATION: string[] = [
  "The headings in the Agreement are for convenience only and shall not affect the construction or interpretation of this Agreement.",
  'References to "Agreement" and "this Agreement" are references to this agreement and the schedule(s) (where applicable), as amended in writing from time to time.',
  'References to "persons" include any individual, company, corporation, firm, partnership, joint venture, association, state, state agency, institution, or trust (whether or not having a separate legal personality).',
  "Words importing the singular include the plural and vice versa, words importing any gender include any gender, words importing persons include bodies corporate and unincorporated, and references to time shall mean Singapore time.",
];

/* ── the clauses ──────────────────────────────────────────────────────── */

const DIRECT_COMPETITOR =
  "In determining whether a person or entity constitutes a direct competitor of the Company, the Parties shall jointly assess the industry that such person or entity conducts business in and the geographical scope of such person or entity's business, and come to a consensus based on a reasonable assessment.";

const FAILURE_NOTICE =
  "If the Company considers that the Advisor has failed to satisfactorily provide the Services in any material respect, the Company may deliver a notice to the Advisor providing details of such failure, and the Advisor shall take all reasonable steps to remedy those matters stated in the notice.";

export const SECTIONS: MasterSection[] = [
  {
    id: "interpretation",
    heading: "INTERPRETATION",
    clauses: [
      {
        id: "definitions",
        text: "**Definitions.** In this Agreement, unless the subject or context otherwise requires, the following words and expressions shall have the following meanings:",
      },
      { id: "interpretation", text: "**Interpretation.**" },
    ],
  },
  {
    id: "term",
    heading: "TERM",
    clauses: [
      {
        id: "commencement",
        text: '**Commencement.** The Company shall appoint the Advisor as an advisor of the Company (the "**Appointment**") with effect from the Commencement Date referred to in {{item:start}} of Table A (Summary of Advisor Terms) above, or such other date agreed between the Parties.',
      },
      {
        id: "duration",
        when: "open_ended",
        text: '**Duration.** The Appointment shall continue until it is terminated in accordance with {{section:termination}} (Termination) (the "**Term**").',
      },
      {
        id: "duration",
        when: "fixed_term",
        fd: true,
        text: '**Duration.** The Appointment shall continue for the fixed term specified in {{item:ending}} of Table A (Summary of Advisor Terms), unless terminated earlier in accordance with {{section:termination}} (Termination) (the "**Term**").',
      },
    ],
  },
  {
    id: "duties",
    heading: "DUTIES AND RESPONSIBILITIES",
    clauses: [
      {
        id: "services",
        text: '**Services.** In accordance with this Agreement, the Advisor agrees to provide advice and consultancy services to the Company detailed in {{item:services}} of Table A (Summary of Advisor Terms) above, as well as such other services that the Parties agree in writing from time to time (collectively known as the "**Services**").',
      },
      {
        id: "commitment",
        when: "standard",
        text: "**Commitment.** The Advisor will provide the Services to the Company during the Term and dedicate such amount of time as specified under {{item:time}} of Table A (Summary of Advisor Terms).",
      },
      {
        id: "standard_of_service",
        text: "**Standard of Service.** The Advisor shall:",
        subs: [
          { ref: "(a)", text: "provide the Services with due care, skill and ability; and" },
          {
            ref: "(b)",
            text: "on reasonable notice provide such assistance or information as the Company may reasonably require from time to time, in connection with the Services provided under this Appointment.",
          },
        ],
      },
      {
        id: "status",
        text: "**Status.** The Advisor is an independent contractor of the Company and nothing in this Agreement shall render the Advisor an employee, worker, agent or partner of the Company.",
      },
      {
        id: "no_conflicts",
        when: "competitors_consent",
        text: "**No Conflicts.**",
        subs: [
          {
            ref: "(a)",
            text: "If the Advisor intends to or is advising direct competitors of the Company, the Advisor shall disclose to the Company in respect of the same and seek written confirmation from the Company's authorised representative that it has no objections in connection with the foregoing.",
          },
          {
            ref: "(b)",
            text: "If the Company raises reasonable objections in respect of the Advisor's engagement and the Parties fail to come to an agreement in respect of the Advisor's commitments and engagements, either Party may terminate this Agreement in accordance with {{clause:termination}} (Termination of Agreement) below.",
          },
        ],
        tail: DIRECT_COMPETITOR,
      },
      {
        id: "no_conflicts",
        when: "competitors_no",
        fd: true,
        text: "**No Conflicts.** During the Term, the Advisor shall not advise, or provide services to, any direct competitor of the Company without the prior written consent of the Company's authorised representative.",
        tail: DIRECT_COMPETITOR,
      },
      {
        id: "no_conflicts",
        when: "competitors_free",
        fd: true,
        text: "**No Conflicts.** The Advisor may advise other persons, including competitors of the Company, Provided That the Advisor shall not use or disclose any Confidential Information in doing so.",
      },
      {
        id: "conflict_of_interest",
        when: "disclose",
        fd: true,
        text: "**Conflict of Interest.** The Advisor shall promptly disclose to the Company in writing any business, investment or other interest that may conflict with the Appointment or the Advisor's performance of this Agreement, and shall not, without the consent of the Company, enter into any situation that could give rise to such a conflict or compromise the Advisor's or the Company's integrity.",
      },
      {
        id: "other_commitments",
        when: "other_job_consent",
        fd: true,
        text: "**Other Commitments.** The Advisor shall not take up any full-time employment or full-time engagement with any other person during the Term without the prior written consent of the Board, which shall not be unreasonably withheld.",
      },
      {
        id: "other_commitments",
        when: "other_job_no",
        fd: true,
        text: "**Other Commitments.** The Advisor shall not take up any full-time employment or full-time engagement with any other person during the Term.",
      },
      {
        id: "failure",
        when: "performance_board",
        fd: true,
        text: "**Failure to Contribute.**",
        subs: [
          { ref: "(a)", text: FAILURE_NOTICE },
          {
            ref: "(b)",
            text: "Any disagreement as to whether the Advisor has satisfactorily provided the Services shall be determined by the Board, acting reasonably and in good faith, whose determination shall be final.",
          },
        ],
      },
      {
        id: "failure",
        when: "performance_third_party",
        fd: true,
        text: "**Failure to Contribute.**",
        subs: [
          { ref: "(a)", text: FAILURE_NOTICE },
          {
            ref: "(b)",
            text: "Any disagreement as to whether the Advisor has satisfactorily provided the Services shall be referred to an independent third party appointed by agreement between the Parties (or, failing agreement within fourteen (14) days, by the Board), whose determination shall be final and binding on the Parties save in the case of manifest error. The costs of the independent third party shall be borne equally by the Parties.",
          },
        ],
      },
      {
        id: "failure",
        when: "performance_good_faith",
        fd: true,
        text: "**Failure to Contribute.**",
        subs: [
          { ref: "(a)", text: FAILURE_NOTICE },
          {
            ref: "(b)",
            text: "If the Parties disagree as to whether the Advisor has satisfactorily provided the Services, the Parties shall discuss the matter in good faith and use their reasonable endeavours to reach a mutually acceptable resolution within fourteen (14) days.",
          },
        ],
      },
      {
        id: "non_disparagement",
        when: "complex",
        fd: true,
        text: "**Non-Disparagement.** Each Party agrees that such Party shall not, directly or indirectly, in any manner (orally or in writing) make or publish any statement that would libel, slander, disparage, denigrate, ridicule or criticise the other Party or their respective representatives, employees, officers or directors.",
      },
    ],
  },
  {
    id: "remuneration",
    heading: "REMUNERATION AND EXPENSES",
    clauses: [
      {
        id: "consideration",
        text: "**Consideration.** In consideration of the Services provided by the Advisor, the Company shall provide the Advisor with such consideration as specified in {{item:pay}} of Table A (Summary of Advisor Terms), or as otherwise agreed by the Parties in writing.",
      },
      {
        id: "no_undue_delay",
        text: "**No Undue Delay.**",
        subs: [
          {
            ref: "(a)",
            text: "Where the consideration is in the form of cash or its equivalent, the Company undertakes to settle the invoices provided by the Advisor to the Company promptly and without undue delay. The Advisor shall be entitled to impose reasonable late payment fees, where applicable.",
          },
          {
            ref: "(b)",
            when: "equity",
            text: "Where the consideration is in the form of equity or its equivalent, the Company undertakes to use its best endeavours to ensure the due issuance and/or transfer of securities to the Advisor in a form that is reasonably satisfactory to the Advisor in a prompt manner. Unless otherwise agreed by the Parties, any costs and/or expenses that are incurred in connection with the foregoing shall be borne by the Company.",
          },
          { ref: "(c)", text: "The Parties agree that a breach of this provision shall constitute a breach of this Agreement in accordance with {{clause:default}} (Event of Default)." },
        ],
      },
      {
        id: "costs",
        when: "expenses_none",
        text: "**Costs & Expenses.** The Parties agree that the Advisor shall bear all costs and expenses reasonably incurred in connection with the provision of the Services by the Advisor.",
      },
      {
        id: "costs",
        when: "expenses_pre_approved",
        text: "**Costs & Expenses.** The Parties agree that the Company shall bear all costs and expenses reasonably incurred in connection with the provision of the Services by the Advisor, Provided That such costs and expenses are discussed and agreed between the Parties. In the event of a dispute, the Parties agree to discuss in good faith to find an amicable resolution in respect of the same.",
      },
      {
        id: "costs",
        when: "expenses_receipts",
        fd: true,
        text: "**Costs & Expenses.** The Parties agree that the Company shall bear all costs and expenses reasonably incurred in connection with the provision of the Services by the Advisor, subject to the production of receipts or other appropriate evidence of payment by the Advisor.",
      },
      {
        id: "costs",
        when: "expenses_capped",
        fd: true,
        text: "**Costs & Expenses.** The Parties agree that the Company shall bear all costs and expenses reasonably incurred in connection with the provision of the Services by the Advisor, subject to the production of receipts or other appropriate evidence of payment by the Advisor, up to a maximum of {{cap}} in each calendar month unless the Company agrees otherwise in writing.",
      },
    ],
  },
  {
    id: "confidentiality",
    heading: "CONFIDENTIAL INFORMATION",
    clauses: [
      {
        id: "ci",
        text: '**Confidential Information.** For the purposes of this Agreement, "**Confidential Information**" refers to any confidential information that each Party has access to as a result of the Services provided in connection with this Agreement relating to the business, assets, management and administration of any Party, including any trade secrets that such Party may consider to be of value to them.',
      },
      {
        id: "obligation",
        when: "basic_only",
        text: "**Confidentiality Obligation.** During the Term, each Party agrees to keep confidential and prevent the disclosure of Confidential Information.",
      },
      {
        id: "obligation",
        when: "standard",
        fd: true,
        text: "**Confidentiality Obligation.** During the Term and after its termination, each Party agrees to keep confidential and prevent the disclosure of Confidential Information.",
      },
      {
        id: "exceptions",
        text: "**Exceptions to Confidentiality.** The restrictions in {{clause:obligation}} (Confidentiality Obligation) do not apply to:",
        subs: [
          { ref: "(a)", text: "any use or disclosure required by any law, regulation, order of court or other authority of competent jurisdiction (including but not limited to arbitral tribunals);" },
          { ref: "(b)", text: "any use or disclosure authorised by the other Party in writing; or" },
          { ref: "(c)", text: "any information which is already in, or comes into, the public domain otherwise than through the Advisor's unauthorised disclosure." },
        ],
      },
      {
        id: "return",
        when: "standard",
        fd: true,
        text: "**Return of Information.** Any property of the Company in the Advisor's possession, and any original or copy documents obtained by the Advisor in the course of providing the Services, shall be returned to the Company at any time on request and in any event on or before the termination of the Appointment, and the Advisor shall irretrievably delete any Confidential Information of the Company stored in electronic form in the Advisor's possession or under the Advisor's control.",
      },
      {
        id: "promo",
        when: "promo_yes",
        fd: true,
        text: "**Company's Right to Disclose.** The Company will have the right to disclose the existence of this Agreement and the Advisor's status as an advisor, and may include the Advisor's name, image and profile in promotional materials and on the Company's website.",
      },
      {
        id: "promo",
        when: "promo_no",
        fd: true,
        text: "**Promotional Materials.** The Company shall not use the Advisor's name, image or profile in any promotional materials or on the Company's website without the Advisor's prior written consent.",
      },
      {
        id: "ci_survival",
        when: "standard",
        fd: true,
        text: "**Surviving Obligations.** All rights and obligations under this {{section:confidentiality}} (Confidential Information) shall continue after the termination of this Agreement.",
      },
    ],
  },
  {
    id: "ip",
    heading: "INTELLECTUAL PROPERTY",
    when: "ip",
    clauses: [
      {
        id: "ip_rights",
        text: "**IP Rights.** The Parties agree and acknowledge that all rights, titles and interests in and to all Intellectual Property Rights and Works directly made, created or developed by the Advisor in connection with the Services performed by the Advisor for the Company {{ip_vest}}.",
      },
      {
        id: "licence",
        when: "licence",
        text: '**Grant of Licence.** To the extent that the {{lic_owner}} owns or controls any intellectual property rights referred to in {{clause:ip_rights}} (IP Rights) above ("**Related Rights**"), the {{lic_owner}} hereby grants or will cause to be granted to the {{lic_to}}, a non-exclusive, royalty-free, perpetual, worldwide licence (with the right to sublicense) to, without limitation, use, sell, import, copy and display any products, software, hardware, methods or materials of any kind that are covered by such Related Rights, to the extent necessary to enable the {{lic_to}} to exercise its rights under this Agreement.',
      },
      {
        id: "assignment",
        when: "ip_protect",
        fd: true,
        text: "**Assignment of Rights.** The Advisor hereby assigns to the Company absolutely all existing and future Intellectual Property Rights in the Works referred to in {{clause:ip_rights}} (IP Rights), and agrees promptly to execute all documents and do all acts as may, in the reasonable opinion of the Company, be necessary to give effect to this {{section:ip}} (Intellectual Property).",
      },
      {
        id: "vesting_ip",
        when: "ip_protect",
        fd: true,
        text: "**Vesting of IP.** In the event any Intellectual Property Rights vest or are deemed to be vested in the Advisor at any time as a result (whether directly or indirectly) of the operation of law or of anything done by the Advisor in the course of the Services, the Advisor shall be deemed to have immediately assigned all such Intellectual Property Rights absolutely to the Company for the full term during which such Intellectual Property Rights subsist, and this Agreement shall constitute the written assignment of the same. Prior to such assignment becoming effective, the Advisor shall hold all such Intellectual Property Rights on trust absolutely for the benefit of the Company.",
      },
      {
        id: "moral",
        when: "ip_protect",
        fd: true,
        text: "**Moral Rights.** The Advisor hereby waives any moral rights that the Advisor may have in respect of the Works under the Copyright Act 2021 of Singapore and any other moral rights to which the Advisor is or may become entitled under any legislation now existing or in future enacted anywhere in the world.",
      },
      {
        id: "indemnity",
        text: "**Indemnity from Third Party Claims.** The Company shall indemnify, defend and hold harmless the Advisor and its officers from all claims, suits, actions, awards, liabilities, damages, costs and fees related to the actual or alleged infringement of any intellectual property right or misappropriation or wrongful use of information or documents, trade secrets or similar intellectual property rights arising out of or related to the Company or this Agreement. The Company shall, at its own expense, defend the Advisor and/or its officers from any third party claim or actions brought against the Advisor and/or its officers, in relation to the foregoing.",
      },
    ],
  },
  {
    id: "termination",
    heading: "TERMINATION",
    clauses: [
      {
        id: "termination",
        when: "end_fixed",
        text: "**Termination of Agreement.** This Agreement shall terminate automatically upon the expiry of the term specified in {{item:ending}} of Table A (Summary of Advisor Terms){{renew_tail}}.",
      },
      {
        id: "termination",
        when: "end_breach",
        text: "**Termination of Agreement.** Either Party may terminate this Agreement with immediate effect by written notice if the other Party materially breaches any provision of this Agreement and fails to remedy the breach (if capable of remedy) within 14 days of receiving written notice requiring it to do so.",
      },
      {
        id: "termination",
        when: "end_notice",
        text: "**Termination of Agreement.** Either Party may terminate this Agreement for any reason whatsoever by serving a prior written notice on the other Party in accordance with the time period specified in {{item:ending}} of Table A (Summary of Advisor Terms).",
      },
      {
        id: "default",
        text: '**Event of Default.** Either Party may terminate this Agreement with immediate effect by serving a written notice on the other Party (the "**Defaulting Party**") if any of the following events occur:',
        subs: [
          { ref: "(a)", text: "the Defaulting Party is in breach of any of the terms set out in this Agreement;" },
          { ref: "(b)", text: "the Defaulting Party is convicted by a court of competent jurisdiction of an offence of a criminal nature (other than minor traffic violations);" },
          { ref: "(c)", text: "the Defaulting Party is purported to be engaged in fraud, embezzlement, illegal activities or such other conduct that may lower the reputation of the other Party;" },
          { ref: "(d)", text: "entry into or continued observance of the obligations set out in this Agreement is a breach of the laws and regulations of any applicable jurisdiction; and/or" },
          {
            ref: "(e)",
            text: "the Defaulting Party becomes the subject, whether voluntarily or involuntarily, of any bankruptcy, insolvency, receivership or similar proceedings or makes an assignment for the benefit of creditors or appoints or suffers the appointment of a receiver or trustee over substantially all of the Defaulting Party's property or proposes a written agreement of composition, arrangement, readjustment or extension of the Defaulting Party's debts or proposes or is a party to any dissolution or liquidation or otherwise winds up its affairs.",
          },
        ],
      },
      {
        id: "effect",
        text: "**Effect of Termination.** Upon the termination of this Agreement, the provisions set out herein shall forthwith terminate and have no further force and effect save for the provisions stated, whether expressly or impliedly, to survive the termination therewith, Provided That nothing herein shall relieve any Party from liabilities for breaches of this Agreement prior to its termination.",
      },
      {
        id: "repurchase",
        when: "repurchase",
        fd: true,
        text: "**Repurchase Option.** Where Advisor Shares have been issued to the Advisor, the Advisor agrees that:",
        subs: [
          {
            ref: "(a)",
            when: "bad_buyback",
            text: "if this Agreement is terminated by the Company under {{clause:default}} (Event of Default), the Company shall have the option, but not the obligation, to repurchase all the Advisor Shares {{bad_price}}; and",
          },
          {
            ref: "(b)",
            when: "good_buyback",
            text: "if this Agreement is terminated or expires in any other circumstances, the Company shall have the option, but not the obligation, to repurchase all the Advisor Shares {{good_price}},",
          },
          {
            ref: "(b)",
            when: "good_forfeit",
            text: "if this Agreement is terminated or expires in any other circumstances, the Company shall have the option, but not the obligation, to repurchase all the Advisor Shares for an aggregate price of S$1,",
          },
        ],
        tail: '(the "**Repurchase Option**") and in each instance, subject at all times to the Companies Act 1967 of Singapore, the Advisor shall transfer such Advisor Shares to the Company or such other person nominated by the Board in writing and execute all documents requested by the Board from time to time to effect such a transfer.',
      },
    ],
  },
  {
    id: "general",
    heading: "GENERAL",
    clauses: [
      {
        id: "warranties",
        when: "standard",
        text: "**Warranties.** The Parties represent and warrant to each other that:",
        subs: [
          { ref: "(a)", text: "each Party has the power to execute, deliver and perform their obligations hereunder;" },
          { ref: "(b)", text: "this Agreement constitutes the valid and legally binding obligations of such Party, enforceable in accordance with its terms; and" },
          { ref: "(c)", text: "the execution, delivery and performance of this Agreement by such Party will not contravene any existing law, regulation or authorisation to which such Party is subject." },
        ],
      },
      {
        id: "liability",
        when: "standard",
        text: "**Limitation of Liability.**",
        subs: [
          {
            ref: "(a)",
            text: "Neither Party shall be liable to the other Party, whether in tort, contract or otherwise, for any consequential, indirect, punitive, exemplary or incidental damages, loss or expenses (including without limitation, lost profits and lost business opportunities).",
          },
          {
            ref: "(b)",
            text: "The Advisor shall not be liable for any error of judgment or mistake, including any act or omission connected with or arising out of any Services rendered, except losses arising from gross negligence or wilful default on the part of the Advisor.",
          },
          {
            ref: "(c)",
            text: "Notwithstanding the foregoing, the Advisor's cumulative liability to the Company shall not, in any case, exceed the amount actually paid by the Company to the Advisor under this Agreement during the twelve (12) month period preceding the alleged claim.",
          },
        ],
      },
      {
        id: "investor",
        when: "investor",
        fd: true,
        text: "**Investor Rights.** The Parties acknowledge that the Advisor is also an investor in the Company. Nothing in this Agreement affects the Advisor's rights or obligations as a shareholder or investor of the Company under the Company's constitution or any other agreement, and those rights and obligations do not affect this Agreement.",
      },
      {
        id: "severability",
        text: "**Severability.** Each of the provisions of this Agreement is severable and distinct from the other and if at any time one or more of such provisions is or becomes invalid, illegal or unenforceable, the validity, legality and enforceability of the remaining provisions hereof shall not in any way be affected or impaired thereby.",
      },
      {
        id: "notices",
        text: "**Notices.** All notices and communications given under this Agreement must be in writing and in English, and will be delivered personally, sent by post, or sent by email, to the recorded addresses or email addresses of the Parties as described in this Agreement, or as amended by the Parties' change of circumstances. The primary mode of communication shall be via email.",
      },
      {
        id: "counterparts",
        text: "**Counterparts.** This Agreement may be signed in any number of counterparts, all of which taken together shall constitute one and the same instrument. Either Party may enter into this Agreement by signing any such counterpart and each counterpart shall be as valid and effectual as if executed as an original.",
      },
      {
        id: "third_parties",
        when: "standard",
        text: "**Contracts (Rights of Third Parties) Act.** Unless expressly provided to the contrary in this Agreement, a person who is not party to this Agreement has no right under the Contracts (Rights of Third Parties) Act 2001 of Singapore to enforce or enjoy the benefit of any term of this Agreement.",
      },
      {
        id: "entire",
        text: "**Entire Agreement.** This Agreement contains all of the terms, representations and warranties made between the Company and the Advisor relating to the matters dealt with in this Agreement, and supersedes and cancels all prior discussions and agreements covering the subject matter of this Agreement.",
      },
      {
        id: "law",
        text: "**Governing Law & Dispute Resolution.**",
        subs: [
          { ref: "(a)", text: "This Agreement shall be governed by, and construed in accordance with, the laws of Singapore." },
          {
            ref: "(b)",
            text: "Any dispute arising out of or in connection with this Agreement, including any question regarding its existence, validity or termination, shall be referred to and governed by the exclusive jurisdiction of the Singapore Courts.",
          },
        ],
      },
    ],
  },
];

/* ── the signing page ─────────────────────────────────────────────────── */

export const SIGNING_TITLE = "[Signing Page]";
export const SIGNING_LEAD = "This Agreement has been entered into on the date stated at the beginning.";

/* ── Schedule 1 ───────────────────────────────────────────────────────── */

export const SCHEDULE_TITLE = "VESTING SCHEDULE";
export const SCHEDULE_LEAD: Record<string, string> = {
  issued: "The Advisor Shares shall be issued progressively in the manner set out below.",
  upfront: "The Advisor Shares shall be issued to the Advisor on the Commencement Date and shall vest progressively in the manner set out below.",
  options: "The options over the Advisor Shares shall vest progressively in the manner set out below.",
};

/** How they vest (the master's "Time Period/Milestone" column). */
export const VESTING: Record<string, string> = {
  time: "In equal {{instalment}} instalments over a period of {{vest_months}} from the Commencement Date, subject to the Advisor continuing to provide the Services on each vesting date.",
  milestone: "On the completion of each of the following milestones, in the proportions set out against each: {{milestones}}.",
  completion: "In full, on the completion of the Services to the reasonable satisfaction of the Company.",
};

/** The terms on which the Advisor Shares are issued (Veridian's Schedule 1, and the Complex share terms). */
export interface ScheduleTerm {
  id: string;
  when?: string;
  text: string;
  subs?: MasterSub[];
  fd?: boolean;
}

export const SCHEDULE_TERMS: ScheduleTerm[] = [
  {
    id: "issuance",
    fd: true,
    text: "**Issuance of Advisor Shares.** The Company shall deliver the documentation which the Board may require in connection with the issuance of the Advisor Shares to the Advisor (whether electronically or otherwise){{esop_doc}}. Subject to {{remit}}the execution of the relevant documentation, the Company shall issue the Advisor Shares that the Advisor is entitled to in accordance with this Agreement.",
  },
  {
    id: "options",
    when: "options",
    fd: true,
    text: "**Options.** Each option entitles the Advisor to subscribe for one (1) Advisor Share at the exercise price stated above once it has vested. Options that have not vested on the termination of this Agreement shall lapse.",
  },
  {
    id: "esop",
    when: "esop",
    fd: true,
    text: "**Share Option Plan.** The options and the Advisor Shares are granted under, and subject to the rules of, the Company's employee share option plan, as amended from time to time. In the event of a conflict between this Agreement and those rules, the rules shall prevail unless otherwise determined by the Board.",
  },
  {
    id: "unvested",
    when: "upfront",
    fd: true,
    text: "**Unvested Shares.** The Company (or such other person nominated by the Board) shall have the option, but not the obligation, to repurchase any Advisor Shares that have not vested on the termination of this Agreement for an aggregate price of S$1, and the Advisor shall transfer such Advisor Shares accordingly.",
  },
  {
    id: "transferred",
    when: "transferred",
    fd: true,
    text: "**Transferred Shares.** Where the Advisor Shares are to be transferred to the Advisor by an existing shareholder of the Company, the Company shall procure such transfer, and any stamp duty payable on the transfer shall be borne by the Company unless otherwise agreed by the Parties.",
  },
  {
    id: "exercise_rights",
    when: "complex_equity",
    fd: true,
    text: "**Exercise of Rights.** The Advisor shall exercise the Advisor's rights as a shareholder of the Company in the best interests of the Company and in accordance with the directions provided by the Board.",
  },
  {
    id: "personal",
    when: "transfer_approval",
    fd: true,
    text: "**Personal to the Advisor.** The Advisor Shares (and any options) granted by the Company to the Advisor are personal to the Advisor and shall not be mortgaged, charged, assigned, pledged or otherwise encumbered in whole or in part in any way whatsoever without the Board's prior written approval.",
  },
  {
    id: "no_disposal",
    when: "transfer_approval",
    fd: true,
    text: "**No Disposal.** The Advisor Shares shall not be transferred to any third party without the prior written approval of the Board, whose approval may be withheld in the Board's absolute discretion.",
  },
  {
    id: "rofr",
    when: "transfer_rofr",
    fd: true,
    text: "**Right of First Refusal.** Before transferring any Advisor Shares to a third party, the Advisor shall first offer them in writing to the other shareholders of the Company, pro rata to their shareholdings, at the same price and on the same terms, and may transfer them to the third party only if the offer is not accepted in full within thirty (30) days.",
  },
  {
    id: "notify",
    when: "transfer_notify",
    fd: true,
    text: "**Notice of Transfer.** The Advisor shall give the Company not less than fourteen (14) days' prior written notice before transferring, mortgaging or charging any Advisor Shares.",
  },
  {
    id: "redesignation",
    when: "redesignate",
    fd: true,
    text: "**Re-designation.** The Advisor agrees that the Board may designate the Advisor Shares (and any options) as granted under any share incentive scheme, share option scheme or other share plan implemented by the Company from time to time, and that if it does so, unless otherwise determined by the Board, the terms of that plan shall prevail in the event of a conflict with this Agreement.",
  },
  {
    id: "call",
    when: "call_option",
    fd: true,
    text: "**Call Option.** The Company (or such other person nominated by the Board) may at any time, by written notice to the Advisor, require the Advisor to transfer all or any of the Advisor Shares to it at their fair market value, as determined by the Board acting reasonably, subject at all times to the Companies Act 1967 of Singapore.",
  },
  {
    id: "further",
    when: "drag",
    fd: true,
    text: "**Further Assurance.** To the extent requested by the Board in writing:",
    subs: [
      {
        ref: "(a)",
        text: "the Advisor shall execute all agreements, resolutions and/or other documents (including any subscription agreement or shareholders' agreement) that may be required by the Board in order to complete the issuance of any shares in the Company to the Advisor;",
      },
      {
        ref: "(b)",
        text: "upon the occurrence of an Equity Financing Event, the Advisor shall execute all agreements, resolutions and/or other documents that may be required by the Board in order to complete the Equity Financing Event, including but not limited to any subscription agreement or shareholders' agreement; and",
      },
      {
        ref: "(c)",
        text: "upon the occurrence of a Liquidity Event, the Advisor shall sell the Advisor Shares on the same terms as the other shareholders of the Company and execute all agreements, resolutions and/or other documents that may be required by the Board in order to complete the Liquidity Event, including but not limited to any share transfer forms.",
      },
    ],
  },
  {
    id: "taxes",
    fd: true,
    text: "**Taxes.**",
    subs: [
      {
        ref: "(a)",
        text: "The Advisor shall be responsible for obtaining any governmental or other official consent that may be required by any country or jurisdiction in order to permit the grant of the Advisor Shares. All taxes (including income tax) arising from the Advisor Shares granted to the Advisor under this Agreement shall be borne by the Advisor.",
      },
      {
        ref: "(b)",
        text: "The Advisor hereby indemnifies the Company against any taxes (including income tax), stamp duty, levies or penalties which the Company may be liable to deduct, withhold or pay by reason of the Advisor being issued Advisor Shares.",
      },
    ],
  },
];

/** Every clause and term not in the FD Lite master, for the admin console. */
export function supplementary(): string[] {
  const out: string[] = [];
  for (const s of SECTIONS) for (const c of s.clauses) if (c.fd) out.push(`${s.heading} — ${c.text.match(/\*\*(.+?)\*\*/)?.[1] ?? c.id}`);
  for (const d of DEFINITIONS) if (d.fd) out.push(`Definitions — "${d.term}"`);
  for (const t of SCHEDULE_TERMS) if (t.fd) out.push(`Schedule 1 — ${t.text.match(/\*\*(.+?)\*\*/)?.[1] ?? t.id}`);
  return out;
}
