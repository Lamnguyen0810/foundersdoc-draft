/**
 * The Advisor Agreement questionnaire.
 *
 * The base is the FD Lite Advisor Agreement Typeform ("FDL AA I TF
 * Questions", 4 June 2025: 28 questions, the Company's and the Advisor's
 * pathways) and the FD Lite menu Rachel sent to 8Clicks (Round 1):
 *
 *   basic     the type of advisor (role description); compensation in cash
 *             only, with its milestones; termination with and without cause;
 *             confidentiality.
 *   standard  adds the frequency and length of the engagement; options from
 *             the Company's ESOP with the cash; competing interests;
 *             post-termination obligations; indemnity; intellectual property.
 *   complex   every option: the IP protection mechanism, a Board seat, how
 *             performance disputes are resolved, cash with shares or
 *             options, the share buyback (good and bad leaver), the call
 *             option, re-designation, transfer restrictions, drag along on
 *             an exit, non-disparagement and promotional rights.
 *
 * Rachel (25 March 2025): Basic and Standard are for an advisor paid in cash
 * ("please confirm that your advisor is only paid in cash, otherwise please
 * use our complex template"); Standard allows options from the ESOP only.
 * Shares (or options outside the ESOP) are Complex.
 *
 * Singapore law and the Singapore courts throughout, as the FD Lite master.
 *
 * A question asked only at some levels says so (asked_at); at the others it
 * takes its usual answer, or the answer the level sets (fixed). Where the two
 * sides would answer differently, the usual answer follows the side
 * (default_by), and an option can read differently for the Advisor (label_by).
 *
 * Data, not code: the screen asks these in order, the server checks them,
 * the assembler reads them by id, and the admin console lists them.
 */

const INT = { pattern: "^(?!\\s*\\d{1,3}\\s*$)", message: "A whole number only, please (e.g. 2)." };
const SIDE = (company: unknown, advisor: unknown) => ({ q: "AA1", map: { company, advisor } });
const NOT_BASIC = ["standard", "complex"] as const;
const ONLY_COMPLEX = ["complex"] as const;
/** Options or shares with the cash: Standard (options from the ESOP) or Complex. */
const EQUITY = { any: [{ q: "AA15", eq: "cash_options" }, { q: "AA16", in: ["cash_options", "cash_shares"] }] } as const;
const SHARES = { q: "AA16", eq: "cash_shares" } as const;
const OPTIONS = { any: [{ q: "AA15", eq: "cash_options" }, { q: "AA16", eq: "cash_options" }] } as const;
const COMPLEX_EQUITY = { q: "AA16", in: ["cash_options", "cash_shares"] } as const;

export const ADVISOR_QUESTIONNAIRE = {
  id: "FD_AA_QUESTIONNAIRE",
  version: "1.0",
  for_master: "FD Lite Advisor Agreement [Master] [010425] (FD Lite menu: Basic, Standard, Complex)",
  status: "Live",
  questions: [
    /* ── the basics ── */
    {
      id: "AA0",
      key: "level",
      section: "The basics",
      type: "scale",
      required: true,
      default: "standard",
      text: "Level of Detail. How detailed should the agreement be?",
      help: "Pro Tip: Basic is for an advisor paid in cash only. Standard adds the time commitment, competing interests, IP and, if you like, options from the company's ESOP. Choose Complex if the advisor is getting shares (or options outside the ESOP): it adds vesting, buyback, transfer restrictions and the other share terms. You can change the level later; your answers are kept.",
      options: [
        { value: "basic", label: "Basic" },
        { value: "standard", label: "Standard", recommended: true },
        { value: "complex", label: "Complex" },
      ],
    },
    {
      id: "AA1",
      key: "side",
      section: "The basics",
      type: "single_choice",
      required: true,
      text: "Your Side. Are you the company appointing the advisor, or the advisor?",
      help: "Pro Tip: The agreement stays fair to both sides, but where the usual position differs — competing work, who owns the IP, what happens to shares when the advisor leaves — the usual answer leans to your side. You can change any of them.",
      options: [
        { value: "company", label: "The company – we are appointing an advisor" },
        { value: "advisor", label: "The advisor – I am advising a company" },
      ],
    },

    /* ── the role ── */
    {
      id: "AA2",
      key: "role",
      section: "The role",
      type: "single_choice",
      required: true,
      default: "consultant",
      text: "The Advisor's Role. What role will the advisor play in the company?",
      help: "Pro Tip: This defines the nature of the advisor's involvement and sets the wording of the Scope of Services in Table A.",
      options: [
        { value: "project", label: "Project basis – for specific tasks or projects" },
        { value: "consultant", label: "Consultancy basis – for general advice as needed", recommended: true },
        { value: "key", label: "Key advisory role (non-Board member) – ongoing strategic advice without joining the Board" },
        { value: "board", label: "Board advisory role – an advisory position at Board level (not a director)" },
      ],
    },
    { id: "AA2a", key: "domain", section: "The role", type: "free_text", required: false, max_length: 80, show_if: { q: "AA2", eq: "key" }, text: "Which area will the advisor guide the company on?", placeholder: "e.g. product, operations, fundraising" },
    {
      id: "AA3",
      key: "services",
      section: "The role",
      type: "free_text",
      required: true,
      max_length: 300,
      text: "The Services. Describe the advisor's services, in a sentence.",
      help: "Pro Tip: Be specific — this goes into Table A as the Scope of Services, e.g. \"advice on the Company's go-to-market strategy in Southeast Asia and introductions to potential partners\".",
      placeholder: "e.g. advice on fundraising strategy and introductions to investors",
    },
    { id: "AA3a", key: "start", section: "The role", type: "free_text", required: false, max_length: 40, text: "Start Date. When does the appointment start? (leave blank for the date the agreement is signed)", placeholder: "e.g. 1 January 2027" },
    {
      id: "AA4",
      key: "subcontract",
      section: "The role",
      type: "single_choice",
      required: true,
      asked_at: NOT_BASIC,
      fixed: { basic: "no" },
      default_by: SIDE("no", "notice"),
      text: "Sub-contracting. May the advisor sub-contract or assign the services to someone else?",
      options: [
        { value: "no", label: "No – the advisor provides the services personally", label_by: { advisor: "No – I provide the services personally" } },
        { value: "notice", label: "Yes, with prior written notice to the company" },
      ],
    },
    {
      id: "AA5",
      key: "board_seat",
      section: "The role",
      type: "single_choice",
      required: true,
      asked_at: ONLY_COMPLEX,
      fixed: { basic: "no", standard: "no" },
      default: "no",
      text: "Board Position. Will the advisor also be appointed to the company's board of directors?",
      help: "Pro Tip: A director has statutory and fiduciary duties under the Companies Act. Most advisors are not directors — choose Yes only if the advisor is joining the board.",
      options: [
        { value: "yes", label: "Yes – the advisor will also be a director", label_by: { advisor: "Yes – I will also be a director" } },
        { value: "no", label: "No – the advisor will not hold a board position", label_by: { advisor: "No – I will not hold a board position" }, recommended: true },
      ],
    },
    {
      id: "AA6",
      key: "frequency",
      section: "The role",
      type: "single_choice",
      required: true,
      asked_at: NOT_BASIC,
      default: "adhoc",
      text: "Engagement Frequency. How often will the advisor work with the company?",
      help: "Pro Tip: A clear time commitment avoids disagreements later. It goes into Table A as the Time Commitment.",
      options: [
        { value: "fixed", label: "Fixed schedule – a regular commitment, e.g. 4 hours a week" },
        { value: "adhoc", label: "Ad hoc – as and when the company needs, with an approximate commitment", recommended: true },
        { value: "project", label: "Project-based – tied to specific tasks, deliverables or milestones" },
        { value: "mutual", label: "Mutually agreed – flexible, agreed from time to time" },
      ],
    },
    { id: "AA6a", key: "hours", section: "The role", type: "free_text", required: true, max_length: 60, asked_at: NOT_BASIC, show_if: { q: "AA6", in: ["fixed", "adhoc"] }, text: "How much time?", placeholder: "e.g. 4 hours per week, or 2 days per month" },

    /* ── competing interests (Standard and Complex) ── */
    {
      id: "AA7",
      key: "competitors",
      section: "Competing interests",
      type: "single_choice",
      required: true,
      asked_at: NOT_BASIC,
      default_by: SIDE("consent", "free"),
      text: "Advising Competitors. Can the advisor also advise the company's competitors?",
      help: "Pro Tip: This sets the boundaries for advising other businesses in the same space, to protect the company's interests.",
      options: [
        { value: "free", label: "Yes – the advisor can freely advise competitors", label_by: { advisor: "Yes – I can freely advise competitors" } },
        { value: "consent", label: "Only with the company's consent – after telling the company" },
        { value: "no", label: "No – the advisor cannot advise direct competitors", label_by: { advisor: "No – I will not advise direct competitors" } },
      ],
    },
    {
      id: "AA8",
      key: "disclose",
      section: "Competing interests",
      type: "single_choice",
      required: true,
      asked_at: ONLY_COMPLEX,
      default_by: SIDE("yes", "no"),
      text: "Competing Interests. Must the advisor disclose any business or investment that might conflict with the company?",
      options: [
        { value: "yes", label: "Yes – the advisor must disclose competing interests", label_by: { advisor: "Yes – I will disclose competing interests" } },
        { value: "no", label: "No – no disclosure needed" },
      ],
    },
    {
      id: "AA9",
      key: "other_job",
      section: "Competing interests",
      type: "single_choice",
      required: true,
      asked_at: ONLY_COMPLEX,
      default_by: SIDE("consent", "free"),
      text: "Other Commitments. May the advisor hold a full-time job elsewhere while advising the company?",
      options: [
        { value: "free", label: "Yes – freely" },
        { value: "consent", label: "Yes, with the Board's consent" },
        { value: "no", label: "No – not while the agreement lasts" },
      ],
    },
    {
      id: "AA10",
      key: "performance",
      section: "Competing interests",
      type: "single_choice",
      required: true,
      asked_at: ONLY_COMPLEX,
      default_by: SIDE("board", "good_faith"),
      text: "Performance Disputes. If there is a disagreement about the advisor's performance, how is it resolved?",
      options: [
        { value: "board", label: "By the Board – the company's Board decides" },
        { value: "third_party", label: "By an independent third party – a neutral person decides" },
        { value: "good_faith", label: "Discussed in good faith – both sides work it out together" },
      ],
    },

    /* ── pay ── */
    {
      id: "AA15",
      key: "pay_standard",
      section: "Pay",
      type: "single_choice",
      required: true,
      asked_at: ["standard"],
      default: "cash",
      text: "Compensation. How will the advisor be paid?",
      help: "Pro Tip: Standard covers cash, or cash with options granted under the company's ESOP. If the advisor is getting shares, choose Complex: it adds vesting, buyback and transfer terms that a share grant needs.",
      options: [
        { value: "cash", label: "Cash", recommended: true },
        { value: "cash_options", label: "Cash and options under the company's ESOP" },
      ],
    },
    {
      id: "AA16",
      key: "pay_complex",
      section: "Pay",
      type: "single_choice",
      required: true,
      asked_at: ONLY_COMPLEX,
      /* Not asked below Complex: Basic is cash only, and Standard asks AA15 (cash, or ESOP options). */
      fixed: { basic: "cash", standard: "cash" },
      default: "cash_shares",
      text: "Compensation. How will the advisor be paid?",
      options: [
        { value: "cash", label: "Cash" },
        { value: "cash_options", label: "Cash and options" },
        { value: "cash_shares", label: "Cash and shares", recommended: true },
      ],
    },
    {
      id: "AA17",
      key: "cash_basis",
      section: "Pay",
      type: "single_choice",
      required: true,
      default: "time",
      text: "Cash Payment. When is the cash paid?",
      help: "Pro Tip: This decides what triggers payment — a milestone, a regular invoice for time committed, or an invoice once the work is done.",
      options: [
        { value: "milestone", label: "Performance-based – when agreed milestones are completed" },
        { value: "time", label: "Time-based – a regular fee, invoiced each month or quarter", recommended: true },
        { value: "completion", label: "Invoice on completion – once the work is done" },
      ],
    },
    { id: "AA17a", key: "fee", section: "Pay", type: "free_text", required: true, max_length: 20, show_if: { q: "AA17", in: ["time", "completion"] }, text: "How much is the fee (S$)?", placeholder: "e.g. 2,000", format: "amount" },
    {
      id: "AA17b",
      key: "invoice_cycle",
      section: "Pay",
      type: "single_choice",
      required: true,
      default: "month",
      show_if: { q: "AA17", eq: "time" },
      text: "How often does the advisor invoice?",
      options: [
        { value: "month", label: "Every month (the fee is per month)", recommended: true },
        { value: "quarter", label: "Every quarter (the fee is per quarter)" },
      ],
    },
    { id: "AA17c", key: "pay_days", section: "Pay", type: "free_text", required: true, max_length: 3, default: "14", show_if: { q: "AA17", eq: "milestone" }, text: "Within how many days of a milestone is the advisor paid?", placeholder: "e.g. 14", reject: [INT] },
    {
      id: "AA18",
      key: "expenses",
      section: "Pay",
      type: "single_choice",
      required: true,
      default_by: SIDE("pre_approved", "receipts"),
      text: "Expenses. Are the advisor's expenses reimbursed?",
      options: [
        { value: "none", label: "No – the advisor bears their own expenses", label_by: { advisor: "No – I bear my own expenses" } },
        { value: "pre_approved", label: "Yes, if approved by the company beforehand" },
        { value: "receipts", label: "Yes, on receipts" },
        { value: "capped", label: "Yes, on receipts, up to an agreed limit" },
      ],
    },
    { id: "AA18a", key: "expense_cap", section: "Pay", type: "free_text", required: true, max_length: 20, show_if: { q: "AA18", eq: "capped" }, text: "What is the limit (S$ per month)?", placeholder: "e.g. 500", format: "amount" },

    /* ── shares and options (Standard with ESOP options, or Complex) ── */
    { id: "AA19", key: "share_number", section: "Shares and options", type: "free_text", required: true, max_length: 20, show_if: EQUITY, text: "How many shares or options will the advisor get in total?", placeholder: "e.g. 10,000", format: "amount" },
    {
      id: "AA20",
      key: "vesting",
      section: "Shares and options",
      type: "single_choice",
      required: true,
      default: "time",
      show_if: EQUITY,
      text: "Vesting Schedule. How does the advisor earn them?",
      help: "Pro Tip: Vesting sets when the advisor fully earns the shares or options. Schedule 1 sets out the details.",
      options: [
        { value: "time", label: "Time-based – earned in equal parts over a period", recommended: true },
        { value: "milestone", label: "Performance-based – earned when agreed milestones are met" },
        { value: "completion", label: "Completion-based – all earned once the agreed work is done" },
      ],
    },
    { id: "AA20a", key: "vest_months", section: "Shares and options", type: "free_text", required: true, max_length: 3, default: "12", show_if: { all: [EQUITY, { q: "AA20", eq: "time" }] }, text: "Over how many months do they vest?", placeholder: "e.g. 12", reject: [INT] },
    {
      id: "AA20b",
      key: "vest_every",
      section: "Shares and options",
      type: "single_choice",
      required: true,
      default: "quarter",
      show_if: { all: [EQUITY, { q: "AA20", eq: "time" }] },
      text: "How often does a part vest?",
      options: [
        { value: "month", label: "Every month" },
        { value: "quarter", label: "Every quarter", recommended: true },
        { value: "year", label: "Every year" },
      ],
    },
    { id: "AA20c", key: "milestones", section: "Shares and options", type: "free_text", required: false, max_length: 300, show_if: { all: [EQUITY, { q: "AA20", eq: "milestone" }] }, text: "What are the milestones? (optional – you can list them in Schedule 1 later)", placeholder: "e.g. closing the seed round; launch in Malaysia" },
    {
      id: "AA21",
      key: "exercise",
      section: "Shares and options",
      type: "single_choice",
      required: true,
      default: "nominal",
      show_if: OPTIONS,
      text: "Exercising Options. Does the advisor pay to turn options into shares?",
      options: [
        { value: "free", label: "No – it's free" },
        { value: "nominal", label: "A nominal price (S$1 in total)", recommended: true },
        { value: "discount", label: "A discounted price – below fair market value" },
        { value: "fmv", label: "Fair market value – the current market price" },
      ],
    },
    {
      id: "AA22",
      key: "issue_timing",
      section: "Shares and options",
      type: "single_choice",
      required: true,
      asked_at: ONLY_COMPLEX,
      default: "after",
      show_if: SHARES,
      text: "Timing of Share Issuance. Are the shares issued upfront, or as they vest?",
      help: "Pro Tip: Upfront (reverse vesting) gives the advisor the shares now, and the company can buy back the unvested part if the advisor leaves early. Issuing as they vest is simpler: the advisor only gets shares once earned.",
      options: [
        { value: "before", label: "Upfront – issued now, subject to vesting (reverse vesting)" },
        { value: "after", label: "As they vest – issued once each part is earned", recommended: true },
      ],
    },
    {
      id: "AA23",
      key: "issue_method",
      section: "Shares and options",
      type: "single_choice",
      required: true,
      asked_at: ONLY_COMPLEX,
      default: "new",
      show_if: SHARES,
      text: "Share Issuance Method. Where do the shares come from?",
      options: [
        { value: "esop", label: "The company's ESOP pool" },
        { value: "new", label: "Newly issued shares (not from the ESOP pool)", recommended: true },
        { value: "transfer", label: "Transferred from an existing shareholder (stamp duty applies)" },
      ],
    },
    {
      id: "AA24",
      key: "transfer",
      section: "Shares and options",
      type: "single_choice",
      required: true,
      asked_at: ONLY_COMPLEX,
      default_by: SIDE("approval", "rofr"),
      show_if: COMPLEX_EQUITY,
      text: "Share Transfer Restrictions. What rules apply if the advisor wants to sell or transfer the shares?",
      options: [
        { value: "approval", label: "Board approval needed for any transfer or charge", recommended: true },
        { value: "rofr", label: "Right of first refusal – existing shareholders may buy first" },
        { value: "notify", label: "The company must be told beforehand" },
        { value: "none", label: "No restrictions" },
      ],
    },
    {
      id: "AA25",
      key: "redesignate",
      section: "Shares and options",
      type: "single_choice",
      required: true,
      asked_at: ONLY_COMPLEX,
      default_by: SIDE("yes", "no"),
      show_if: COMPLEX_EQUITY,
      text: "Re-designation. If the company later sets up an ESOP, may the advisor's shares or options be brought under it?",
      options: [
        { value: "yes", label: "Yes – the ESOP's terms can apply", label_by: { advisor: "Yes – I'm fine with the ESOP's terms applying" } },
        { value: "no", label: "No – the terms here stay" },
      ],
    },
    {
      id: "AA26",
      key: "call_option",
      section: "Shares and options",
      type: "single_choice",
      required: true,
      asked_at: ONLY_COMPLEX,
      default_by: SIDE("yes", "no"),
      show_if: SHARES,
      text: "Company Buyback Option. May the company buy back the advisor's shares at fair market value at any time?",
      options: [
        { value: "yes", label: "Yes – a call option at fair market value" },
        { value: "no", label: "No – only when the advisor leaves (below)" },
      ],
    },
    {
      id: "AA27",
      key: "good_leaver",
      section: "Shares and options",
      type: "single_choice",
      required: true,
      asked_at: ONLY_COMPLEX,
      default_by: SIDE("buyback", "keep"),
      show_if: COMPLEX_EQUITY,
      text: "Good Leaver. If the advisor leaves on good terms (the agreement ends without cause), what happens to the vested shares?",
      options: [
        { value: "keep", label: "The advisor keeps them", label_by: { advisor: "I keep them" } },
        { value: "buyback", label: "The company may buy them back" },
        { value: "forfeit", label: "They are given up" },
      ],
    },
    {
      id: "AA27a",
      key: "good_price",
      section: "Shares and options",
      type: "single_choice",
      required: true,
      asked_at: ONLY_COMPLEX,
      default: "fmv",
      show_if: { all: [COMPLEX_EQUITY, { q: "AA27", eq: "buyback" }] },
      text: "At what price?",
      options: [
        { value: "fmv", label: "Fair market value", recommended: true },
        { value: "discount", label: "A discount to fair market value" },
        { value: "agreed", label: "A price agreed in this agreement" },
      ],
    },
    {
      id: "AA28",
      key: "bad_leaver",
      section: "Shares and options",
      type: "single_choice",
      required: true,
      asked_at: ONLY_COMPLEX,
      default_by: SIDE("nominal", "fmv"),
      show_if: COMPLEX_EQUITY,
      text: "Bad Leaver. If the agreement ends for cause, may the company buy back the advisor's shares?",
      options: [
        { value: "fmv", label: "Yes, at fair market value" },
        { value: "discount", label: "Yes, at a discount to fair market value" },
        { value: "agreed", label: "Yes, at a price agreed in this agreement" },
        { value: "nominal", label: "Yes, at a nominal price (S$1 in total)" },
        { value: "no", label: "No" },
      ],
    },
    { id: "AA28a", key: "agreed_price", section: "Shares and options", type: "free_text", required: true, max_length: 20, asked_at: ONLY_COMPLEX, show_if: { all: [COMPLEX_EQUITY, { any: [{ q: "AA27a", eq: "agreed" }, { q: "AA28", eq: "agreed" }] }] }, text: "The agreed buyback price for all the advisor's shares (S$)?", placeholder: "e.g. 1,000", format: "amount" },
    { id: "AA28b", key: "discount", section: "Shares and options", type: "free_text", required: true, max_length: 3, default: "20", asked_at: ONLY_COMPLEX, show_if: { all: [COMPLEX_EQUITY, { any: [{ q: "AA27a", eq: "discount" }, { q: "AA28", eq: "discount" }] }] }, text: "What discount to fair market value (%)?", placeholder: "e.g. 20", reject: [INT] },

    /* ── IP (Standard and Complex) ── */
    {
      id: "AA11",
      key: "ip_owner",
      section: "IP and other terms",
      type: "single_choice",
      required: true,
      asked_at: NOT_BASIC,
      default_by: SIDE("company", "advisor_licensed"),
      text: "IP Ownership. Who owns the IP the advisor creates for the company?",
      help: "Pro Tip: IP includes original work, ideas, content and inventions. If the company owns it, the advisor assigns it; if the advisor keeps it, the company gets a licence to use it.",
      options: [
        { value: "company", label: "The company – full ownership" },
        { value: "company_licensed", label: "The company, with a licence back to the advisor" },
        { value: "advisor_licensed", label: "The advisor, with a licence to the company" },
        { value: "advisor", label: "The advisor – full ownership" },
      ],
    },
    {
      id: "AA12",
      key: "promo",
      section: "IP and other terms",
      type: "single_choice",
      required: true,
      asked_at: ONLY_COMPLEX,
      default_by: SIDE("yes", "no"),
      text: "Promotional Rights. May the company use the advisor's name, photo and profile in its marketing and on its website?",
      options: [
        { value: "yes", label: "Yes" },
        { value: "no", label: "No" },
      ],
    },
    {
      id: "AA13",
      key: "investor",
      section: "IP and other terms",
      type: "single_choice",
      required: true,
      asked_at: ONLY_COMPLEX,
      default: "no",
      text: "Investor Status. Is the advisor also an investor in the company?",
      options: [
        { value: "yes", label: "Yes – the advisor has invested in the company", label_by: { advisor: "Yes – I have invested in the company" } },
        { value: "no", label: "No", recommended: true },
      ],
    },

    /* ── ending it ── */
    {
      id: "AA14",
      key: "termination",
      section: "Ending the agreement",
      type: "single_choice",
      required: true,
      default: "notice",
      text: "Termination. How can the agreement end (other than for a breach or default, which always applies)?",
      help: "Pro Tip: Either side can always end it at once if the other seriously breaches it or becomes insolvent (the events of default). This sets the ordinary way out.",
      options: [
        { value: "notice", label: "By notice – either side can end it at any time with notice", recommended: true },
        { value: "fixed", label: "Fixed term – it ends automatically after a set period" },
        { value: "breach", label: "Only for a breach – no ending at will" },
      ],
    },
    { id: "AA14a", key: "notice_weeks", section: "Ending the agreement", type: "free_text", required: true, max_length: 3, default: "2", show_if: { q: "AA14", eq: "notice" }, text: "How many weeks' notice?", placeholder: "e.g. 2", reject: [INT] },
    { id: "AA14b", key: "term_months", section: "Ending the agreement", type: "free_text", required: true, max_length: 3, default: "12", show_if: { q: "AA14", eq: "fixed" }, text: "How many months is the term?", placeholder: "e.g. 12", reject: [INT] },
    {
      id: "AA14c",
      key: "renewable",
      section: "Ending the agreement",
      type: "single_choice",
      required: true,
      default: "yes",
      show_if: { q: "AA14", eq: "fixed" },
      text: "Can it be renewed?",
      options: [
        { value: "yes", label: "Yes – by agreement in writing", recommended: true },
        { value: "no", label: "No – it ends at the end of the term" },
      ],
    },
  ],
} as const;
