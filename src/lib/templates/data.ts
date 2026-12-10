/**
 * The template pages (foundersdoc.com/templates/…): one page per document,
 * and one per document and country, each answering a search people make
 * ("NDA template Singapore") and leading to FD AI.
 *
 * PILOT: the NDA for Singapore, the UK and the US; then (0157) one page each
 * for the employment contract, loan, shareholders', contractor and services
 * agreements, the five most-searched documents with no guide yet. Every fact on a country
 * page describes what FD AI actually offers for that law (the NDA's
 * governing-law question, doctypes.data.mjs) or a general legal point a
 * lawyer has checked. The wording is Founders Doc's own. Before a new page
 * goes live, a Founders Doc lawyer checks it.
 *
 * Adding a page = adding an entry here; the routes, sitemap and links read
 * this list.
 */

import { draftHref } from "@/lib/doc-links";
import { MORE_TEMPLATES, MORE_VARIANTS } from "./more";

export interface Faq {
  q: string;
  a: string;
}

export interface CountryPage {
  /** In the address: /templates/nda/<slug>. */
  slug: string;
  /** "type" = a kind of the document (mutual, one-way) rather than a country. */
  kind?: "country" | "type";
  /** The page heading; without it, "<short> template for <name>". */
  h1?: string;
  /** Heading of the points section; without it, "<short> law points to know". */
  pointsTitle?: string;
  /** As it follows "for": "Singapore", "the UK". */
  name: string;
  /** For headings and the menu: "Singapore", "UK". */
  short: string;
  /** A "type" page with a name of its own: "Personal loan agreement", "SaaS agreement" (0242). Without it, "<short> <document>". */
  label?: string;
  flag: string;
  /** The search this page answers; also the page title's start. */
  searchPhrase: string;
  /** Page title (≤ 60 characters) and description (≤ 155). */
  title: string;
  description: string;
  /** The opening line under the heading. */
  lead: string;
  /** Which governing-law choices FD AI offers for this country. */
  lawChoice: string;
  /** Local points, in plain English. */
  lawPoints: { label: string; text: string }[];
  /** Optional: the deal terms people search for (e.g. a term sheet's key terms), as their own section. */
  keyTermsTitle?: string;
  keyTerms?: { label: string; text: string }[];
  faqs: Faq[];
}

export interface TemplateDoc {
  /** In the address: /templates/<slug>. */
  slug: string;
  /** FD AI's own slug, for the "Draft it free" link. */
  docSlug: string;
  short: string;
  name: string;
  /** An emoji for the cards. */
  icon: string;
  /** One short line for the cards on /templates. */
  summary: string;
  /** The page heading; without it, "<short> template — draft a <name> in minutes". */
  h1?: string;
  /** Still in Beta on FD AI (draft/beta.tsx): the page says so. */
  beta?: boolean;
  /** Which law FD AI drafts it under, in plain English (shown as "In FD AI: …"). */
  law?: string;
  title: string;
  description: string;
  lead: string;
  /** What the document covers, as FD AI drafts it. */
  covers: { label: string; text: string }[];
  /** When someone needs one. */
  whenNeeded: string[];
  faqs: Faq[];
  /** Blog articles about this document. */
  reading: { title: string; href: string }[];
  /** Optional: the documents that usually come before or after this one, linked with a line on why. */
  related?: { title: string; href: string; text: string }[];
  /** Optional: a caution shown with "Then send it for signing", e.g. a document signed as a deed (0242). */
  signNote?: string;
  countries: CountryPage[];
}

const BASE_TEMPLATES: TemplateDoc[] = [
  {
    slug: "nda",
    icon: "🔒",
    summary: "Keep what you share private — mutual or one-way, under the law you choose.",
    docSlug: "nda",
    short: "NDA",
    name: "Non-Disclosure Agreement (NDA)",
    title: "NDA Template — Draft a Non-Disclosure Agreement Free",
    description:
      "Draft a mutual or one-way NDA online in minutes for Singapore, the UK, the US and more. Founders Doc's lawyer-backed wording, Word download, free to start.",
    lead: "An NDA keeps the information you share private. FD AI drafts one around your deal in a few minutes — mutual or one-way, under the law you choose.",
    covers: [
      { label: "Mutual or one-way", text: "Choose whether both sides share information, or only one. It changes who owes the duty to keep things private." },
      { label: "What is confidential", text: "Described from your own words — customer lists, pricing, code, plans — so there is no argument later about what was covered." },
      { label: "What the information may be used for", text: "Limited to the purpose you describe, such as exploring a partnership or an investment." },
      { label: "How long it lasts", text: "Two years unless you choose otherwise, or no time limit at all." },
      { label: "Personal data", text: "If personal data will be shared, a data protection clause is added." },
      { label: "Law and disputes", text: "The law of the place you choose, with disputes going to the courts or to arbitration." },
      { label: "No hidden extras", text: "FD AI does not slip in a non-compete or other aggressive terms you did not ask for." },
    ],
    whenNeeded: [
      "Before you show your product, plans or numbers to a potential partner, supplier or buyer",
      "When a freelancer or agency will see your confidential information",
      "Before due diligence for an investment or a sale",
      "When two companies explore working together and both will share information",
    ],
    faqs: [
      { q: "Mutual or one-way: which do I need?", a: "If only you will share confidential information, a one-way NDA is enough. If both sides will share, choose mutual so the same duties apply to both." },
      { q: "Do investors sign NDAs?", a: "Many professional investors decline to sign NDAs at the first meeting, because they see many similar ideas. An NDA is more usual later, for due diligence, or with partners and suppliers." },
      { q: "How long should an NDA last?", a: "Two to five years is common for business information. Some information, such as trade secrets, may need protection for longer — FD AI lets you choose a period or no time limit." },
      { q: "Can I edit the NDA after FD AI drafts it?", a: "Yes. You can change any wording in the draft before you download it as a Word document, and ask FD AI to explain any clause." },
    ],
    reading: [
      { title: "Before You Sign an NDA", href: "/resources/before-you-sign-an-nda" },
      { title: "NDA vs Confidentiality Agreement", href: "/resources/nda-vs-confidentiality-agreement" },
      { title: "Can Breaching an NDA Be Expensive?", href: "/resources/can-breaching-an-nda-be-expensive" },
      { title: "How to Draft an NDA Online in Minutes", href: "/resources/how-to-draft-an-nda-online" },
    ],
    related: [
      { title: "Contractor agreement template", href: "/templates/contractor-agreement", text: "Engaging a freelancer or consultant after the first talks? The contractor agreement has its own confidentiality and IP terms." },
      { title: "Employment contract template", href: "/templates/employment-contract", text: "Hiring? Confidentiality after the first talks is covered in the employment contract." },
      { title: "Joint venture agreement template", href: "/templates/joint-venture-agreement", text: "Talks about a partnership going well? Set up the joint venture company with its own agreement." },
      { title: "Term sheet template", href: "/templates/term-sheet", text: "Talking to an investor or a buyer? Agree the main terms in a term sheet next." },
    ],
    countries: [
      {
        slug: "singapore",
        name: "Singapore",
        short: "Singapore",
        flag: "🇸🇬",
        searchPhrase: "NDA template Singapore",
        title: "NDA Template Singapore — Draft a Singapore NDA Free",
        description:
          "Draft a Singapore-law NDA online in minutes: mutual or one-way, Singapore courts or arbitration, data protection when needed. Lawyer-backed, free to start.",
        lead: "Create a Non-Disclosure Agreement governed by Singapore law in a few minutes. FD AI asks plain-English questions and drafts the NDA from Founders Doc's own wording — a Singapore law practice for founders.",
        lawChoice: "Choose Singapore as the governing law.",
        lawPoints: [
          { label: "Governing law", text: "The NDA is governed by Singapore law, so a Singapore court or tribunal reads it under Singapore contract law." },
          { label: "Disputes", text: "Choose the Singapore courts, or arbitration in Singapore — private, and its awards are easier to enforce abroad if the other side is overseas." },
          { label: "Third parties", text: "The NDA can make clear that only the parties can enforce it, as the Contracts (Rights of Third Parties) Act 2001 allows." },
          { label: "Signing", text: "An NDA can generally be signed electronically in Singapore under the Electronic Transactions Act 2010." },
          { label: "Personal data", text: "If personal data will be shared, the Personal Data Protection Act 2012 applies; answer Yes to the personal data question and a data protection clause is added." },
        ],
        faqs: [
          { q: "Is an NDA signed online binding in Singapore?", a: "Generally yes. Singapore law recognises electronic signatures for most contracts, including NDAs. Keep a copy of the signed version and how it was signed." },
          { q: "Should I choose the courts or arbitration?", a: "If both parties are in Singapore, the courts usually suit an NDA. If the other party is overseas, arbitration in Singapore is private and easier to enforce in many countries." },
          { q: "Can a Singapore NDA stop someone working for a competitor?", a: "An NDA protects information; it is not a non-compete. Restrictions on competing are a separate matter and must be reasonable to be enforceable." },
        ],
      },
      {
        slug: "uk",
        name: "the UK",
        short: "UK",
        flag: "🇬🇧",
        searchPhrase: "NDA template UK",
        title: "NDA Template UK — Draft an English-Law NDA Free",
        description:
          "Draft an NDA under the law of England and Wales, Scotland or Northern Ireland in minutes. Mutual or one-way, UK GDPR clause when needed. Free to start.",
        lead: "Create a Non-Disclosure Agreement for the UK in a few minutes. The UK has three legal systems, so FD AI lets you choose England and Wales, Scotland or Northern Ireland, then drafts the NDA from Founders Doc's own wording.",
        lawChoice: "Choose United Kingdom › England and Wales, Scotland or Northern Ireland as the governing law. Most business NDAs choose England and Wales.",
        lawPoints: [
          { label: "Governing law", text: "English law (England and Wales) is the most common choice for UK business contracts; Scotland and Northern Ireland have their own legal systems and can be chosen instead." },
          { label: "Disputes", text: "Choose the courts of the part of the UK you picked, or arbitration — often seated in London when the parties are in different countries." },
          { label: "Third parties", text: "The NDA can make clear that only the parties can enforce it, as the Contracts (Rights of Third Parties) Act 1999 allows in England and Wales." },
          { label: "Signing", text: "NDAs are simple contracts and can generally be signed electronically in England and Wales." },
          { label: "Personal data", text: "If personal data will be shared, the UK GDPR and the Data Protection Act 2018 apply; answer Yes to the personal data question and a data protection clause is added." },
        ],
        faqs: [
          { q: "England and Wales, Scotland or Northern Ireland?", a: "Choose where you are based or where the work happens. If you are unsure, England and Wales is the usual choice for business contracts in the UK." },
          { q: "Is an NDA signed electronically valid in the UK?", a: "Generally yes for simple contracts like NDAs. Keep the signed copy and a record of how and when it was signed." },
          { q: "Does an NDA need to be a deed in the UK?", a: "Usually not. An NDA where both sides make promises is a simple contract and does not need to be signed as a deed." },
        ],
      },
      {
        slug: "us",
        name: "the US",
        short: "US",
        flag: "🇺🇸",
        searchPhrase: "NDA template US",
        title: "NDA Template US — Draft a State-Law NDA Free",
        description:
          "Draft a US NDA under Delaware, New York, California or another state's law in minutes. Mutual or one-way, courts or arbitration. Lawyer-backed, free.",
        lead: "Create a Non-Disclosure Agreement for the United States in a few minutes. In the US, contract law is set state by state, so FD AI lets you choose the state — Delaware, New York, California, Texas and more — and drafts the NDA from Founders Doc's own wording.",
        lawChoice: "Choose United States › your state: Delaware, New York, California, Texas, Florida, Illinois, Massachusetts, Washington, Nevada or Georgia.",
        lawPoints: [
          { label: "Governing law", text: "Each state has its own contract law. Delaware and New York are common choices for business contracts; many companies choose the state where they are based." },
          { label: "Disputes", text: "Choose the courts of the state you picked, or arbitration — private, and often preferred when the parties are in different states or countries." },
          { label: "Signing", text: "Federal and state laws on electronic signatures generally allow an NDA to be signed electronically." },
          { label: "Employees and contractors", text: "If the NDA is with an individual employee or contractor, a whistleblower-immunity notice under the federal Defend Trade Secrets Act is usually recommended. Ask a US lawyer if this applies." },
          { label: "Personal data", text: "Some states have privacy laws (California's, for one). If personal data will be shared, answer Yes and a data protection clause is added." },
        ],
        faqs: [
          { q: "Which state's law should I choose?", a: "Usually the state where you or your company are based. Delaware and New York are common neutral choices for business contracts between parties in different states." },
          { q: "Is one NDA valid in every state?", a: "An NDA governed by one state's law can generally be enforced against parties in other states. The chosen state's law decides how it is read." },
          { q: "Can I use this NDA with a non-US company?", a: "Yes. Choose the governing law you agree on; for parties in different countries, arbitration is often the practical choice for disputes." },
        ],
      },
      {
        slug: "mutual",
        kind: "type",
        name: "a mutual NDA",
        short: "Mutual",
        flag: "🤝",
        searchPhrase: "mutual NDA template",
        h1: "Mutual NDA template — when both sides share",
        pointsTitle: "When a mutual NDA is the right choice",
        title: "Mutual NDA Template — Draft a Two-Way NDA Free | FD AI",
        description:
          "Draft a mutual NDA online in minutes: both parties share and both protect each other's information. Any country's law, Word download. Free to start.",
        lead: "In a mutual NDA, both sides share confidential information and both promise to keep the other's information private. FD AI drafts one from Founders Doc's own wording, under the law you choose.",
        lawChoice: "Choose \"Mutual: both sides disclose information\" in the Direction question. The same duties then apply to both parties.",
        lawPoints: [
          { label: "Both sides share", text: "Use it when information will flow both ways, such as two companies exploring a partnership or a joint project." },
          { label: "Balanced terms", text: "The same definition of confidential information, the same purpose limit and the same time period apply to both parties." },
          { label: "Easier to agree", text: "Because neither side is favoured, the other party is often quicker to sign it." },
          { label: "Not always needed", text: "If only you will share information, a one-way NDA is simpler and puts no duties on you." },
        ],
        faqs: [
          { q: "What is the difference between a mutual and a one-way NDA?", a: "In a one-way NDA only one party shares information and only the other promises to keep it private. In a mutual NDA both share and both promise." },
          { q: "Is a mutual NDA weaker than a one-way NDA?", a: "No. The protection for your information is the same; the difference is that you also take on the duty to protect the other side's information." },
          { q: "Can I use a mutual NDA with a supplier or investor?", a: "Yes, if both sides will share confidential information. If only you will share, a one-way NDA usually fits better." },
        ],
      },
      {
        slug: "one-way",
        kind: "type",
        name: "a one-way NDA",
        short: "One-way",
        flag: "➡️",
        searchPhrase: "one-way NDA template",
        h1: "One-way NDA template — when only one side shares",
        pointsTitle: "When a one-way NDA is the right choice",
        title: "One-Way NDA Template — Draft a Unilateral NDA Free | FD AI",
        description:
          "Draft a one-way (unilateral) NDA online in minutes, whether you share the information or receive it. Any country's law, Word download. Free to start.",
        lead: "In a one-way NDA, only one party shares confidential information and only the other promises to keep it private. FD AI drafts one from your side — sharing or receiving — from Founders Doc's own wording.",
        lawChoice: "Choose \"One-way: we disclose information\" or \"One-way: we receive information\" in the Direction question, so the terms suit your side.",
        lawPoints: [
          { label: "Only one side shares", text: "Use it when you show your plans, product or numbers to someone who will not share theirs, such as a freelancer, supplier or buyer." },
          { label: "Your side matters", text: "If you share, the NDA protects you. If you receive, FD AI keeps your duties clear and reasonable." },
          { label: "Simple to sign", text: "Only one party takes on duties, so it is usually short and quick to agree." },
          { label: "Switch if needed", text: "If the other side will share too, choose mutual instead so both are protected." },
        ],
        faqs: [
          { q: "Is a one-way NDA the same as a unilateral NDA?", a: "Yes. Both names mean an NDA where only one party shares confidential information." },
          { q: "Can I draft a one-way NDA if I am the one receiving the information?", a: "Yes. Tell FD AI you are the receiving party and it drafts the NDA from your side, with duties that are clear and limited to the purpose." },
          { q: "When should I use a mutual NDA instead?", a: "When both sides will share confidential information, for example in a partnership discussion." },
        ],
      },
      {
        slug: "malaysia",
        name: "Malaysia",
        short: "Malaysia",
        flag: "🇲🇾",
        searchPhrase: "NDA template Malaysia",
        title: "NDA Template Malaysia — Draft a Malaysian NDA Free | FD AI",
        description:
          "Draft a Malaysian-law NDA online in minutes: mutual or one-way, Malaysian courts or arbitration, data protection when needed. Free to start.",
        lead: "Create a Non-Disclosure Agreement governed by Malaysian law in a few minutes. FD AI asks plain-English questions and drafts the NDA from Founders Doc's own wording.",
        lawChoice: "Choose Malaysia as the governing law.",
        lawPoints: [
          { label: "Governing law", text: "The NDA is governed by Malaysian law, whose general contract rules are set out in the Contracts Act 1950." },
          { label: "Disputes", text: "Choose the Malaysian courts, or arbitration — for example at the Asian International Arbitration Centre in Kuala Lumpur." },
          { label: "No hidden non-compete", text: "Malaysian law is strict about restraints of trade, so FD AI keeps the NDA to confidentiality and does not add a non-compete." },
          { label: "Signing", text: "Electronic signatures are generally recognised under the Electronic Commerce Act 2006." },
          { label: "Personal data", text: "If personal data will be shared, the Personal Data Protection Act 2010 may apply; answer Yes and a data protection clause is added." },
        ],
        faqs: [
          { q: "Can a Malaysian NDA stop someone working for a competitor?", a: "An NDA protects information, not competition. Malaysian law treats restraints of trade strictly, so a separate non-compete may not be enforceable. Ask a Malaysian lawyer if you need one." },
          { q: "Can I sign the NDA electronically in Malaysia?", a: "Generally yes for commercial agreements like NDAs. Keep the signed copy and a record of how it was signed." },
        ],
      },
      {
        slug: "hong-kong",
        name: "Hong Kong",
        short: "Hong Kong",
        flag: "🇭🇰",
        searchPhrase: "NDA template Hong Kong",
        title: "NDA Template Hong Kong — Draft a Hong Kong NDA Free | FD AI",
        description:
          "Draft a Hong Kong-law NDA online in minutes: mutual or one-way, Hong Kong courts or arbitration, data privacy clause when needed. Free to start.",
        lead: "Create a Non-Disclosure Agreement governed by Hong Kong law in a few minutes. FD AI asks plain-English questions and drafts the NDA from Founders Doc's own wording.",
        lawChoice: "Choose Hong Kong as the governing law.",
        lawPoints: [
          { label: "Governing law", text: "The NDA is governed by Hong Kong law, a common law system familiar to international businesses." },
          { label: "Disputes", text: "Choose the Hong Kong courts, or arbitration in Hong Kong — often used when the other party is overseas." },
          { label: "Third parties", text: "The NDA can make clear that only the parties can enforce it, as the Contracts (Rights of Third Parties) Ordinance allows." },
          { label: "Signing", text: "Electronic signatures are generally recognised under the Electronic Transactions Ordinance." },
          { label: "Personal data", text: "If personal data will be shared, the Personal Data (Privacy) Ordinance applies; answer Yes and a data protection clause is added." },
        ],
        faqs: [
          { q: "Should I choose the Hong Kong courts or arbitration?", a: "If both parties are in Hong Kong, the courts usually suit an NDA. If the other party is in mainland China or elsewhere, arbitration in Hong Kong is often easier to enforce." },
          { q: "Can I sign the NDA electronically in Hong Kong?", a: "Generally yes for commercial agreements like NDAs. Keep the signed copy and a record of how it was signed." },
        ],
      },
      {
        slug: "australia",
        name: "Australia",
        short: "Australia",
        flag: "🇦🇺",
        searchPhrase: "NDA template Australia",
        title: "Free NDA Template Australia (NSW, VIC, QLD) — Word | FD AI",
        description:
          "Free Australian NDA and confidentiality agreement template under NSW, Victorian, Queensland or any state's law. Mutual or one-way. Word download.",
        lead: "Create a Non-Disclosure Agreement for Australia in a few minutes. Contract law is applied state by state, so FD AI lets you choose your state or territory, then drafts the NDA from Founders Doc's own wording.",
        lawChoice: "Choose Australia › your state or territory: New South Wales, Victoria, Queensland, Western Australia, South Australia, Tasmania, the ACT or the Northern Territory.",
        lawPoints: [
          { label: "Governing law", text: "Choose the state or territory where you are based or where the work happens; its courts and law then apply." },
          { label: "Disputes", text: "Choose the courts of that state or territory, or arbitration — often preferred when the other party is overseas." },
          { label: "Signing", text: "Electronic signatures are generally recognised under the federal and state electronic transactions laws." },
          { label: "Personal data", text: "If personal information will be shared, the Privacy Act 1988 may apply to your business; answer Yes and a data protection clause is added." },
        ],
        faqs: [
          { q: "Which state's law should I choose?", a: "Usually the state or territory where you or your business are based. New South Wales and Victoria are common choices for business contracts." },
          { q: "Can I sign the NDA electronically in Australia?", a: "Generally yes for commercial agreements like NDAs. Keep the signed copy and a record of how it was signed." },
        ],
      },
      {
        slug: "india",
        name: "India",
        short: "India",
        flag: "🇮🇳",
        searchPhrase: "NDA template India",
        title: "NDA Template India — Draft an Indian-Law NDA Free | FD AI",
        description:
          "Draft an Indian-law NDA online in minutes: mutual or one-way, courts or arbitration, data protection when needed. Lawyer-backed. Free to start.",
        lead: "Create a Non-Disclosure Agreement governed by Indian law in a few minutes. FD AI asks plain-English questions and drafts the NDA from Founders Doc's own wording.",
        lawChoice: "Choose India as the governing law.",
        lawPoints: [
          { label: "Governing law", text: "The NDA is governed by Indian law, whose general contract rules are in the Indian Contract Act 1872." },
          { label: "Disputes", text: "Choose the Indian courts, or arbitration under the Arbitration and Conciliation Act 1996 — common for business disputes." },
          { label: "No hidden non-compete", text: "Indian law generally does not enforce restraints of trade, so FD AI keeps the NDA to confidentiality and does not add a non-compete." },
          { label: "Stamp duty", text: "Agreements in India may need stamp duty paid under state stamp laws to be relied on in court. Check the rate for your state before signing." },
          { label: "Personal data", text: "If personal data will be shared, India's data protection law may apply; answer Yes and a data protection clause is added." },
        ],
        faqs: [
          { q: "Does an NDA need to be stamped in India?", a: "Often yes. Stamp duty depends on the state, and an unstamped agreement can be harder to rely on in court. Check the local rate before signing." },
          { q: "Can I sign the NDA electronically in India?", a: "Generally yes under the Information Technology Act 2000. Stamp duty may still apply, so check how it is paid for e-signed agreements in your state." },
        ],
      },
    ],
  },
  {
    slug: "employment-contract",
    icon: "💼",
    summary: "Hire in any country: probation, notice, IP, confidentiality and restrictions.",
    docSlug: "employment",
    short: "Employment contract",
    name: "Employment Agreement",
    h1: "Employment contract template — draft one in minutes",
    beta: true,
    law: "Hire in any country. FD AI uses the law of the place where the employee works and flags local rules you should check.",
    title: "Employment Contract Template & Generator — Free | FD AI",
    description:
      "Free employment contract generator: a contract with probation, notice, leave, IP and non-competes under Singapore, UK, Hong Kong or US law. Lawyer-backed.",
    lead: "An employment contract sets out the job, the pay and the rules both sides agree to. FD AI asks about ten plain-English questions and drafts one from Founders Doc's own lawyer-written wording.",
    covers: [
      { label: "Type of role", text: "A regular employee or a senior manager, so the protections that apply to each are handled correctly." },
      { label: "Permanent or fixed-term", text: "An open-ended job, or one that ends on a set date." },
      { label: "Probation and notice", text: "A probation period such as three or six months, and how much notice each side gives, during and after probation." },
      { label: "Misconduct", text: "A standard list of reasons for dismissal without notice, or your own list, which FD AI words clearly." },
      { label: "Restrictions after leaving", text: "Optional limits on competing, approaching clients or hiring away staff, for a period you choose." },
      { label: "Confidentiality and IP", text: "How long the duty of confidence lasts, and whether the company owns all work or only work-related creations." },
      { label: "Outside work and privacy", text: "Whether the employee may work elsewhere, and an optional clause on handling their personal data." },
      { label: "Disputes", text: "Local courts or private arbitration." },
    ],
    whenNeeded: [
      "Before a new hire's first day, so the terms are agreed in writing",
      "When you change someone's role, pay or working hours",
      "When a contractor becomes an employee",
      "When you hire your first employee in a new country",
    ],
    faqs: [
      { q: "Do I need a written employment contract?", a: "In many countries certain terms must be given in writing. In Singapore, for example, most employees must receive their Key Employment Terms in writing within 14 days of starting. A full contract avoids disputes later." },
      { q: "Can I add a non-compete?", a: "You can, but in many countries, including Singapore and the UK, a restriction on competing is only enforceable if it is reasonable in length, area and scope. FD AI lets you choose a short period and flags the risk." },
      { q: "Which country's law applies?", a: "Usually the law of the place where the employee works. If the employer and employee are in different countries, both may matter; FD AI flags the mismatch." },
      { q: "Can I edit the contract after FD AI drafts it?", a: "Yes. Change any wording before you download it as a Word document, and ask FD AI to explain any clause." },
    ],
    reading: [],
    related: [
      { title: "Contractor agreement template", href: "/templates/contractor-agreement", text: "Not an employee? Engage a freelancer or consultant under a contractor agreement instead." },
      { title: "IP assignment agreement template", href: "/templates/ip-assignment-agreement", text: "Move IP created before the job started, or outside it, into the company." },
      { title: "NDA template", href: "/templates/nda", text: "Keep talks private before an offer is made." },
    ],
    /* Singapore page (0195, 6 Nov 2026): general Employment Act points, worded cautiously.
       A Founders Doc lawyer checks it before it goes live. */
    countries: [
      {
        slug: "singapore",
        name: "Singapore",
        short: "Singapore",
        flag: "🇸🇬",
        searchPhrase: "employment contract template Singapore",
        h1: "Employment contract template for Singapore",
        title: "Employment Contract Template Singapore — Draft Free | FD AI",
        description:
          "Draft a Singapore employment contract online: key employment terms, probation, notice, leave and non-competes. Lawyer-backed, Word in minutes. Start free.",
        lead: "Hiring in Singapore? FD AI asks plain-English questions and drafts an employment contract under Singapore law from Founders Doc's own wording — a Singapore law practice for founders.",
        lawChoice: "Choose Singapore as the place the employee works.",
        pointsTitle: "Singapore employment points to know",
        lawPoints: [
          { label: "Who the Employment Act covers", text: "Since April 2019 the Employment Act covers most employees, including managers and executives, whatever their salary. Some extra protections on hours and overtime (Part IV) apply only to lower-paid staff." },
          { label: "Key employment terms in writing", text: "Most employees covered by the Act must get their key employment terms (KETs) in writing within 14 days of starting. A full written contract is the simplest way to do this." },
          { label: "What to include", text: "The job, pay and when it is paid, working hours, place of work, probation, leave, sick leave, benefits, confidentiality, IP and notice." },
          { label: "Notice", text: "Each side gives the notice the contract sets. If the contract is silent, the Employment Act sets a minimum that grows with length of service." },
          { label: "CPF", text: "Employers pay CPF contributions for Singapore citizens and permanent residents. Employees on work passes do not have CPF, but other duties may apply." },
          { label: "Non-competes", text: "A restriction on working for a competitor after leaving is only enforced if it is reasonable in length, area and scope and protects a real business interest." },
        ],
        faqs: [
          { q: "Do I have to give a written employment contract in Singapore?", a: "A contract can be agreed verbally, but most employees covered by the Employment Act must receive their key employment terms in writing within 14 days of starting. Putting everything in one written contract is simplest." },
          { q: "Does the Employment Act cover managers and executives?", a: "Yes. Since April 2019 it covers almost all employees, whatever their salary. Some extra protections on hours and overtime apply only to lower-paid staff." },
          { q: "Do I pay CPF for every employee?", a: "Only for Singapore citizens and permanent residents. Foreign employees on work passes do not get CPF, though other duties may apply to their employer." },
          { q: "Will a non-compete hold up in Singapore?", a: "Only if it is reasonable: a short period, a limited area and only the business you actually compete in. FD AI lets you choose a period and flags the risk of going too wide." },
        ],
      },
    ],
  },
  {
    slug: "loan-agreement",
    icon: "💰",
    summary: "Lend or borrow money with clear repayment, interest and security terms.",
    docSlug: "loan",
    short: "Loan agreement",
    name: "Loan Agreement",
    h1: "Loan agreement template — draft one in minutes",
    beta: true,
    law: "Drafted under Singapore law, in Singapore or US dollars.",
    title: "Loan Agreement Template Singapore — Free Word | FD AI",
    description:
      "Free Singapore loan agreement template for a personal or business loan: interest or interest-free, repaid in full or in instalments. Word download.",
    lead: "A loan agreement records who lends what, when it is paid back and what interest applies. FD AI drafts one from your answers, from the lender's or the borrower's side.",
    covers: [
      { label: "Lender or borrower", text: "Tell FD AI which side you are on, and the usual answers lean your way." },
      { label: "Who is lending", text: "One lender, or several lending together through an authorised representative, to an individual or a company." },
      { label: "Founder loans", text: "A founder lending to, or borrowing for, their own company, or a personal loan with no company involved." },
      { label: "Amount and term", text: "A term loan in Singapore or US dollars: one lump sum, paid on signing, on a set date or when the borrower asks, for 6, 12 or 24 months or another period." },
      { label: "Repayment", text: "In full at the end, in equal instalments, or on request — with or without the right to repay early." },
      { label: "Interest", text: "A fixed rate a year, a floating rate over SORA or Term SOFR, a flat charge, a total that steps up over time, or interest-free, plus optional extra interest on late payment." },
      { label: "Security", text: "Unsecured, or backed by a guarantee or charge set out in a separate document." },
    ],
    whenNeeded: [
      "When you lend money to, or borrow from, a friend, family member or business partner",
      "When a founder or shareholder lends money to the company",
      "When a company lends to another company in the same group",
      "Whenever you want the repayment terms clear before money changes hands",
    ],
    faqs: [
      { q: "Does a loan between friends or family need an agreement?", a: "It is not always required, but a written agreement makes the amount, repayment date and any interest clear, which avoids arguments later." },
      { q: "Can the loan be interest-free?", a: "Yes. Choose interest-free, or a rate a year, a flat charge or interest that steps up over time." },
      { q: "Does it cover a revolving credit facility (RCF)?", a: "No. It is for a term loan: one lump sum, paid over once and repaid by the end of the term. For a revolving facility, an overdraft or a loan drawn in stages, speak to a Founders Doc lawyer." },
      { q: "Is the loan secured?", a: "By default it is unsecured. If the lender wants a guarantee or a charge over assets, that is set out in a separate document, and the agreement refers to it." },
      { q: "Can I edit the agreement after FD AI drafts it?", a: "Yes. Change any wording before you download it as a Word document, and ask FD AI to explain any clause." },
    ],
    reading: [],
    related: [
      { title: "Convertible loan agreement template", href: "/templates/convertible-loan-agreement", text: "Lending to a start-up and want the loan to turn into shares at the next round? Use a convertible loan instead." },
      { title: "Term sheet template", href: "/templates/term-sheet", text: "Agree the amount, interest and repayment in a short term sheet before the full agreement." },
    ],
    countries: [],
  },
  {
    slug: "shareholders-agreement",
    icon: "🤝",
    summary: "How the company is run, and what happens when shareholders join, sell or leave.",
    docSlug: "sha",
    short: "Shareholders' agreement",
    name: "Shareholders' Agreement",
    h1: "Shareholders' agreement template Singapore — draft one in minutes",
    beta: true,
    law: "Drafted for a Singapore company, under Singapore law.",
    title: "Shareholders' Agreement Template Singapore | FD AI",
    description:
      "Draft a shareholders' agreement online: board, voting, share transfers, tag- and drag-along, exits and leavers. For Singapore companies. Free to start.",
    lead: "A shareholders' agreement sets out how a company is run and what happens when shareholders join, sell or leave. FD AI drafts one from your answers, from Founders Doc's own lawyer-written wording.",
    covers: [
      { label: "Shareholders and share classes", text: "Founders, investors and others, with one class of shares or several." },
      { label: "The board", text: "Who may appoint and remove directors, how many must attend a meeting, how decisions pass, and whether the chair has a casting vote." },
      { label: "Shareholder meetings", text: "Who must attend for a meeting to go ahead and what happens if too few do." },
      { label: "Key decisions", text: "Matters that need the agreement of a set majority of shareholders before the company acts." },
      { label: "New shares and transfers", text: "Rights to take up new shares first, to be offered shares before outsiders, and tag-along and drag-along on a sale." },
      { label: "Founders and leavers", text: "Founder vesting, and what happens to shares when someone leaves on good or bad terms." },
      { label: "Exits and defaults", text: "How shareholders can exit, and what happens if one breaks the agreement." },
    ],
    whenNeeded: [
      "When two or more people start a company together",
      "Before taking in an investor",
      "When a new shareholder joins or one is about to leave",
      "When the company has grown and the original handshake deal no longer covers how decisions are made",
    ],
    faqs: [
      { q: "Is a shareholders' agreement the same as the company constitution?", a: "No. The constitution is the company's public rule book. A shareholders' agreement is a private contract between the shareholders and usually goes into more detail, for example on transfers and leavers." },
      { q: "When should founders sign one?", a: "Ideally when the company is set up, before anyone invests or leaves. It is much easier to agree the rules while everyone is on good terms." },
      { q: "What are tag-along and drag-along?", a: "Tag-along lets smaller shareholders join a sale on the same terms as a majority seller. Drag-along lets a majority make the others sell, so a buyer can acquire the whole company." },
      { q: "Can I edit the agreement after FD AI drafts it?", a: "Yes. Change any wording before you download it as a Word document, and ask FD AI to explain any clause." },
    ],
    reading: [],
    related: [
      { title: "Term sheet template for Singapore start-ups", href: "/templates/term-sheet/singapore", text: "Agree valuation, board seats and investor rights in a term sheet before the shareholders' agreement is drafted." },
      { title: "Share subscription agreement template", href: "/templates/share-subscription-agreement", text: "The investor's new shares are issued under a share subscription agreement, usually signed with the shareholders' agreement." },
      { title: "Convertible loan agreement template", href: "/templates/convertible-loan-agreement", text: "Raising before a priced round? A convertible loan turns into shares later, when the shareholders' agreement is updated." },
      { title: "Co-founder agreement template", href: "/templates/co-founder-agreement", text: "Only the founders so far, and no investors? A co-founder agreement is shorter and covers roles, shares and vesting." },
      { title: "Share purchase agreement template", href: "/templates/share-purchase-agreement", text: "A shareholder selling their shares to someone else? The sale itself goes in a share purchase agreement." },
    ],
    countries: [],
  },
  {
    slug: "contractor-agreement",
    icon: "🧑‍💻",
    summary: "Engage a freelancer or consultant: scope, fees, IP and how it ends.",
    docSlug: "contractor",
    short: "Contractor agreement",
    name: "Contractor Agreement",
    h1: "Contractor agreement template — draft one in minutes",
    beta: true,
    law: "Engage a freelancer or consultant in any country; choose the law and the courts in the questions.",
    title: "Contractor Agreement Template Singapore — Draft Free | FD AI",
    description:
      "Draft a contractor or freelance agreement online for Singapore, the UK, Hong Kong or the US: scope, fees, IP, confidentiality, ending it. Start free.",
    lead: "A contractor agreement sets out the work a freelancer or consultant will do and on what terms. FD AI drafts one in a Basic, Standard or Complex version, from Founders Doc's own lawyer-written wording.",
    covers: [
      { label: "Who the contractor is", text: "An individual or a company." },
      { label: "The work", text: "What will be delivered, the standard expected, and progress updates when asked." },
      { label: "Exclusivity", text: "Free to work for other clients, or exclusive with your written consent needed for other work." },
      { label: "Fees and expenses", text: "How the contractor is paid, and whether pre-approved expenses are reimbursed." },
      { label: "Intellectual property", text: "Full ownership passes to the company, or the contractor keeps it and grants a licence." },
      { label: "How long and how it ends", text: "Until the work is done, for a fixed period or until either side ends it, with notice or straight away for serious problems." },
      { label: "After it ends", text: "Optional limits on approaching clients or staff, and on misusing company data." },
      { label: "Contractor or employee?", text: "FD AI flags answers that make the contractor look like an employee, which can bring extra legal duties." },
    ],
    whenNeeded: [
      "Before a freelancer, consultant or agency starts work",
      "When a contractor will create something you want to own, such as code, designs or content",
      "When a contractor will see confidential information",
      "When you engage someone in another country",
    ],
    faqs: [
      { q: "What is the difference between a contractor and an employee?", a: "A contractor runs their own business and decides how to do the work; an employee works under the company's control. Calling someone a contractor does not settle it — the real arrangement does. FD AI flags answers that point towards employment." },
      { q: "Who owns the work a contractor creates?", a: "It depends on the contract. Without a clear clause, the contractor may keep ownership. FD AI lets you choose a full assignment to the company or a licence." },
      { q: "Basic, Standard or Complex — which do I need?", a: "Basic suits a short, simple job. Standard covers most engagements. Complex adds more detailed terms for larger or riskier work." },
      { q: "Can I edit the agreement after FD AI drafts it?", a: "Yes. Change any wording before you download it as a Word document, and ask FD AI to explain any clause." },
    ],
    reading: [],
    related: [
      { title: "Freelance contract template", href: "/templates/contractor-agreement/freelance", text: "A short contract for one freelancer and one piece of work." },
      { title: "Consulting agreement template", href: "/templates/contractor-agreement/consulting", text: "A fuller agreement for a consultant or adviser." },
      { title: "Advisor agreement template", href: "/templates/advisor-agreement", text: "A start-up advisor paid in cash, shares or options? Use an advisor agreement." },
      { title: "IP assignment agreement template", href: "/templates/ip-assignment-agreement", text: "Work already done with no contract? Move the IP to your company with an IP assignment." },
      { title: "Services agreement template", href: "/templates/services-agreement", text: "Buying from a company rather than a person? A services agreement may fit better." },
      { title: "Employment contract template", href: "/templates/employment-contract", text: "If the person works like an employee, use an employment contract." },
    ],
    countries: [],
  },
  {
    slug: "services-agreement",
    icon: "🧾",
    summary: "Sell or buy a software subscription or professional services.",
    docSlug: "services",
    short: "Services agreement",
    name: "Services Agreement",
    h1: "Services agreement template — draft one in minutes",
    beta: true,
    law: "Drafted under Singapore law, in Singapore or US dollars.",
    title: "Services Agreement Template Singapore — Draft Free | FD AI",
    description:
      "Draft a Singapore services agreement online: SaaS subscriptions or professional services, fees, renewal and ending it. Provider or customer side. Free.",
    lead: "A services agreement sets out what one business provides to another and what it costs. FD AI drafts one for a software subscription or for professional work, leaning to your side as the provider or the customer.",
    covers: [
      { label: "Type of service", text: "A platform or software subscription (SaaS), or professional services such as consulting or advisory work." },
      { label: "Your side", text: "Tell FD AI whether you are the service provider or the customer, and the usual answers lean your way." },
      { label: "Start and length", text: "Starting on signing or a set date, for 6, 12 or 24 months, or until the work is done." },
      { label: "Renewal", text: "Renewing automatically each year unless either side gives notice, or ending unless both agree to renew." },
      { label: "Fees", text: "Subscriptions paid monthly, quarterly or yearly in advance, with optional usage fees; or a fixed fee or monthly retainer for professional work." },
      { label: "Currency", text: "Singapore or US dollars." },
    ],
    whenNeeded: [
      "When you sell a software subscription to business customers",
      "When you take on a consulting or advisory client",
      "When you buy a service and want clear terms on what you get and what you pay",
      "When a project has grown beyond an email or a quote",
    ],
    faqs: [
      { q: "Is a services agreement the same as terms and conditions?", a: "They overlap. Terms and conditions are usually standard terms for many customers; a services agreement is often signed with one customer and can reflect what you agreed with them." },
      { q: "Should the agreement renew automatically?", a: "Automatic renewal suits ongoing subscriptions, because the service carries on unless someone gives notice. For one-off projects, ending unless both sides agree to renew is usually simpler." },
      { q: "Does FD AI favour the provider or the customer?", a: "Whichever side you are on. The default answers lean to your side, and you can change any of them." },
      { q: "Can I edit the agreement after FD AI drafts it?", a: "Yes. Change any wording before you download it as a Word document, and ask FD AI to explain any clause." },
    ],
    reading: [],
    related: [
      { title: "SaaS agreement template", href: "/templates/services-agreement/saas", text: "Selling or buying a software subscription? See what the SaaS version covers." },
      { title: "Contractor agreement template", href: "/templates/contractor-agreement", text: "Engaging one freelancer or consultant? A contractor agreement is shorter." },
      { title: "NDA template", href: "/templates/nda", text: "Sign an NDA before you share plans, data or pricing with a supplier or customer." },
    ],
    countries: [],
  },
  /* 0215 (SEO checks 9–11 Nov): the term sheet, share subscription and convertible loan pages.
     Facts describe what FD AI drafts (lib/termsheet, lib/ssa, lib/cln) or general Singapore points
     (Companies Act ss 63, 161; Securities and Futures Act ss 272A, 272B, 275), worded cautiously.
     A Founders Doc lawyer checks them before they go live. */
  {
    slug: "term-sheet",
    icon: "📝",
    summary: "Agree the main terms of an investment, loan, sale or partnership before the full documents.",
    docSlug: "term",
    short: "Term sheet",
    name: "Term Sheet",
    h1: "Term sheet template — draft one in minutes",
    beta: true,
    law: "Singapore law, or another country's: you choose, usually where the company or the business being sold is based.",
    title: "Term Sheet Template (Word) — Free Example & Builder | FD AI",
    description:
      "Free term sheet template and example for a start-up investment, loan, sale or partnership. Answer a few questions and download a lawyer-backed Word draft.",
    lead: "A term sheet sets out the main terms of a deal before anyone pays for the full legal documents. FD AI asks plain-English questions and drafts one in about 10 minutes; skip anything not agreed yet.",
    covers: [
      { label: "What the deal is", text: "An investment, a loan, buying or selling a business, or a partnership, described in one sentence." },
      { label: "Your side", text: "Tell FD AI which side you are on, and the usual answers lean your way." },
      { label: "The key commercial terms", text: "Valuation, interest, price or revenue share, depending on the deal, plus any other terms you have agreed." },
      { label: "Conditions and dates", text: "What must happen before the deal can close, and when you aim to sign and complete." },
      { label: "What is binding", text: "Most of a term sheet is not binding. Exclusivity, confidentiality, costs, expiry and governing law usually are, and the term sheet says so clearly." },
      { label: "Law and disputes", text: "The country's law you choose, with disputes going to the courts or to arbitration." },
    ],
    whenNeeded: [
      "When an investor is ready to put money in and you want the main terms agreed first",
      "Before buying or selling a business, or a stake in one",
      "When you borrow from, or lend to, a business partner",
      "When two companies agree to work together on a project",
    ],
    faqs: [
      { q: "Is a term sheet legally binding?", a: "Mostly not. The deal terms are usually only what the parties intend to agree. A few clauses, such as confidentiality, exclusivity and costs, are normally binding, and the term sheet should say which ones." },
      { q: "What comes after the term sheet?", a: "The full agreements, such as a share subscription agreement and a shareholders' agreement for an investment. Some terms can still change while they are drafted." },
      { q: "How long should exclusivity last?", a: "Long enough to finish due diligence and the documents, often 30 to 90 days. A long exclusivity period stops you talking to anyone else, so agree only what you need." },
      { q: "Can I edit the term sheet after FD AI drafts it?", a: "Yes. Change any wording before you download it as a Word document, and ask FD AI to explain any clause." },
    ],
    reading: [
      { title: "What Is a Term Sheet?", href: "/resources/what-is-a-term-sheet" },
      { title: "Is a Term Sheet Legally Binding?", href: "/resources/is-a-term-sheet-legally-binding" },
      { title: "Term Sheet Checklist", href: "/resources/term-sheet-checklist" },
      { title: "12 Common Term Sheet Mistakes", href: "/resources/term-sheet-mistakes" },
      { title: "FD Consult: talk to a Founders Doc lawyer about your round", href: "/fd-consult" },
    ],
    related: [
      { title: "Share subscription agreement template", href: "/templates/share-subscription-agreement", text: "After an equity term sheet, the investor's new shares are issued under a share subscription agreement." },
      { title: "Shareholders' agreement template", href: "/templates/shareholders-agreement", text: "Board seats, reserved matters, vesting and transfer rights from the term sheet go into the shareholders' agreement." },
      { title: "Convertible loan agreement template", href: "/templates/convertible-loan-agreement", text: "Not ready to agree a valuation? A convertible loan turns into shares at the next round." },
      { title: "Investment agreement template", href: "/templates/investment-agreement", text: "A larger round, or several closings? The investment agreement sets conditions, warranties and completion in full." },
    ],
    countries: [
      {
        slug: "singapore",
        name: "Singapore",
        short: "Singapore",
        flag: "🇸🇬",
        searchPhrase: "term sheet template Singapore",
        h1: "Term sheet template for Singapore start-ups",
        title: "Term Sheet Template Singapore — Draft Free | FD AI",
        description:
          "Draft a Singapore start-up term sheet online: valuation, share type, board seats, investor rights and what is binding. Lawyer-backed. Start free.",
        lead: "Raising your first round in Singapore? FD AI asks plain-English questions and drafts a term sheet from Founders Doc's own master, a Singapore law practice for founders.",
        lawChoice: "Choose Singapore as the law that applies.",
        pointsTitle: "Singapore points to know",
        lawPoints: [
          { label: "Shareholders approve new shares", text: "Directors need the shareholders' prior approval in general meeting before issuing shares, whatever the constitution says. Shares issued without it are void." },
          { label: "Filing with ACRA", text: "When a private company issues new shares it lodges a return of allotment with ACRA. The new shares take effect only once ACRA updates the electronic register of members." },
          { label: "Offering shares to investors", text: "Most start-up rounds rely on an exemption from the prospectus rules, such as small offers (up to S$5 million in 12 months), private placements (up to 50 people in 12 months) or offers to accredited investors." },
          { label: "Stamp duty", text: "New shares issued by the company are not charged stamp duty in the way that transfers of existing shares are." },
          { label: "After the term sheet", text: "The deal is then set out in a share subscription agreement, often with a shareholders' agreement, board and shareholder resolutions and the ACRA filing." },
        ],
        keyTermsTitle: "Key terms in a Singapore start-up term sheet",
        keyTerms: [
          { label: "Valuation and amount", text: "The pre-money valuation, how much is being raised and the price per share, which together set each investor's percentage." },
          { label: "Type of share", text: "Ordinary shares, or preference shares with extra rights. Preference share rights must be written into the constitution." },
          { label: "Liquidation preference", text: "On a sale or winding up, preference shareholders are paid back first. A 1x non-participating preference is common in early rounds; higher multiples or participation favour the investor." },
          { label: "Anti-dilution", text: "Protection if a later round is at a lower price. Broad-based weighted average is the usual start-up position; full ratchet is much tougher on founders." },
          { label: "Board seats", text: "Whether the lead investor appoints a director or an observer, and how many seats the founders keep." },
          { label: "Reserved matters", text: "Decisions that need investor consent, such as issuing new shares, changing the constitution, borrowing above a limit or selling the business." },
          { label: "Founder vesting", text: "Founders earn their shares over time, often four years with a one-year cliff, so a founder who leaves early does not keep them all." },
          { label: "Pre-emption and transfers", text: "Rights to take up new shares first, and first refusal, tag-along and drag-along when shares are sold." },
        ],
        faqs: [
          { q: "Is a term sheet binding in Singapore?", a: "Mostly not. The deal terms are usually subject to contract, but clauses such as confidentiality and exclusivity are normally binding. The term sheet should say clearly which is which." },
          { q: "SAFE, convertible loan or priced round?", a: "A SAFE or convertible loan puts off agreeing a valuation and suits small early rounds. A priced round fixes the valuation now and suits larger rounds with a lead investor." },
          { q: "Do I need a prospectus to raise money?", a: "Usually not for a start-up round, because most rely on an exemption such as small offers, private placements or offers to accredited investors. Check which applies before you approach investors." },
          { q: "How is a term sheet different from the investment agreement?", a: "The term sheet is a short summary of what the parties intend to agree, and most of it is not binding. The investment agreement, usually a share subscription agreement with a shareholders' agreement, is the full binding contract, with warranties, conditions and completion steps." },
          { q: "What liquidation preference is usual?", a: "In early Singapore rounds a 1x non-participating preference is common: investors take back what they put in, or share with everyone else if that pays more. Higher multiples or a participating preference favour the investor and are worth negotiating." },
        ],
      },
    ],
  },
  {
    slug: "share-subscription-agreement",
    icon: "📈",
    summary: "Bring an investor into your Singapore company: shares, completion and warranties.",
    docSlug: "ssa",
    short: "Share subscription agreement",
    name: "Share Subscription Agreement",
    h1: "Share subscription agreement template Singapore",
    beta: true,
    law: "Written for a Singapore company and a simple investment (up to about S$750k, company under three years old).",
    title: "Share Subscription Agreement Template Singapore — Free Word",
    description:
      "Free Singapore share subscription agreement template: new shares, price, conditions, warranties and completion, plus the Companies Act steps. Start free.",
    lead: "A share subscription agreement sets out the terms on which an investor buys new shares in your company. FD AI drafts one in about 10 minutes, in a Basic, Standard or Complex version.",
    covers: [
      { label: "Basic, Standard or Complex", text: "Basic covers subscription, completion, confidentiality and governing law. Standard adds resolutions and warranties. Complex adds conditions, liability caps, undertakings and up to five investors." },
      { label: "The parties", text: "The company, its founders and each investor, with each investor's shares and amount in a schedule." },
      { label: "The shares", text: "New ordinary or preference shares, and how many each investor takes." },
      { label: "Conditions", text: "Optional conditions before completion, such as board approval, a new shareholders' agreement, a new constitution, an ESOP or an IP assignment." },
      { label: "Completion", text: "The investor pays, and the company delivers the signed resolutions and other documents." },
      { label: "Warranties and limits", text: "Who gives the warranties, which ones, and caps on how much and for how long a claim can be made." },
      { label: "Undertakings", text: "Optional promises by the investor, the company and the founders, such as material updates to investors." },
    ],
    whenNeeded: [
      "When an angel or seed investor buys new shares in your company",
      "When a SAFE or convertible loan converts into shares",
      "When a co-founder or early employee buys into the company",
      "Whenever new shares are issued for money and the terms should be in writing",
    ],
    faqs: [
      { q: "Is a share subscription agreement the same as a share purchase agreement?", a: "No. In a subscription the company issues new shares and the money goes to the company. In a purchase an existing shareholder sells shares they already own and the money goes to them." },
      { q: "Do our shareholders need to approve the new shares?", a: "Yes. In Singapore directors need the shareholders' prior approval in general meeting before issuing shares, whatever the constitution says, and shares issued without it are void." },
      { q: "What do we file with ACRA?", a: "A return of allotment. The new shares take effect only once ACRA updates the electronic register of members." },
      { q: "Can I issue preference shares?", a: "Yes, but their rights must be written into the constitution, which usually means amending it. FD AI flags this; speak to a Founders Doc lawyer about the change." },
      { q: "Do we need a prospectus to issue shares to investors?", a: "Usually not. Most private rounds rely on an exemption under the Securities and Futures Act, such as small offers (up to S$5 million in 12 months), private placements (up to 50 people in 12 months) or offers to accredited investors. Conditions apply, including limits on advertising the offer." },
      { q: "Is stamp duty payable on new shares?", a: "Generally no. Singapore stamp duty applies to transfers of existing shares, not to new shares issued by the company. If existing shares also change hands in the same deal, that transfer may need to be stamped." },
      { q: "Do existing shareholders get the new shares first?", a: "Only if the constitution or a shareholders' agreement gives them pre-emption rights. Check both: if the rights apply, the shares must be offered to existing shareholders first, or they must waive the right in writing before completion." },
    ],
    reading: [
      { title: "What Is a Term Sheet?", href: "/resources/what-is-a-term-sheet" },
      { title: "Term Sheet Checklist", href: "/resources/term-sheet-checklist" },
    ],
    related: [
      { title: "Share purchase agreement template", href: "/templates/share-purchase-agreement", text: "Buying existing shares from a shareholder rather than new shares from the company? Use a share purchase agreement instead." },
      { title: "Investment agreement template", href: "/templates/investment-agreement", text: "A larger round with more investors, conditions or closings? The investment agreement goes further." },
      { title: "Term sheet template for Singapore start-ups", href: "/templates/term-sheet/singapore", text: "Agree the valuation and main terms in a term sheet first; the subscription agreement then follows it." },
      { title: "Shareholders' agreement template", href: "/templates/shareholders-agreement", text: "Usually signed with the subscription agreement, to set the board, investor rights and transfers." },
      { title: "Convertible loan agreement template", href: "/templates/convertible-loan-agreement", text: "Not ready to fix a valuation? Raise on a convertible loan that turns into shares later." },
    ],
    countries: [],
  },
  {
    slug: "convertible-loan-agreement",
    icon: "🔄",
    summary: "Raise money now that turns into shares at the next round.",
    docSlug: "cln",
    short: "Convertible loan agreement",
    name: "Convertible Loan Agreement",
    h1: "Convertible loan agreement template Singapore",
    beta: true,
    law: "Choose Singapore, England and Wales, Hong Kong, Delaware, New York or another law.",
    title: "Convertible Loan Agreement Template Singapore | FD AI",
    description:
      "Draft a Singapore convertible loan agreement online: amount, interest, maturity, discount, valuation cap and conversion. Lawyer-backed. Start free.",
    lead: "A convertible loan is money lent to your company now that turns into shares at the next funding round. FD AI drafts one from Founders Doc's own master in about 7 minutes, from the company's or the investor's side.",
    covers: [
      { label: "Your side", text: "The company raising the money or the investor lending it; the usual answers lean your way." },
      { label: "Amount and currency", text: "Singapore or US dollars, pounds, Hong Kong dollars or euros, and what the money is for." },
      { label: "Interest and maturity", text: "Simple, compounded or interest-free, and a maturity date of one, two or three years or another period." },
      { label: "Valuation cap and discount", text: "A pre- or post-money cap, and any discount on the round price, such as 10%, 15% or 20%." },
      { label: "When it converts", text: "At a qualifying round, a sale or a listing, or at maturity, with an option-pool carve-out." },
      { label: "Investor's choice", text: "Whether the loan converts automatically or only if the investor chooses, and how long they have to decide." },
      { label: "Disputes", text: "Arbitration or the courts of the governing law." },
    ],
    whenNeeded: [
      "When an early investor wants to back you before a priced round",
      "When you need bridge funding between rounds",
      "When you and the investor would rather not agree a valuation yet",
      "When an existing shareholder lends money that may turn into shares",
    ],
    faqs: [
      { q: "Is a convertible loan the same as a SAFE?", a: "No. A convertible loan is a debt: it usually earns interest and has a date by which it must convert or be repaid. A SAFE is not a loan, has no interest or repayment date, and simply turns into shares at the next round." },
      { q: "Do our shareholders need to approve the conversion shares?", a: "Yes. Converting means the company issues new shares, and in Singapore directors need the shareholders' prior approval to do that. Many companies get the approval when the loan is signed, so conversion is not held up later." },
      { q: "What if we have not raised a round by the maturity date?", a: "It depends on the agreement. Usual options are repaying with interest, extending the date or converting at an agreed valuation, often the cap. Decide this before you sign." },
      { q: "How does the conversion work? A worked example", a: "Say an investor lends S$100,000 with a 20% discount, and the next round prices shares at S$1.00. The conversion price is S$0.80, so the loan turns into 125,000 shares, before any interest. With a valuation cap, the investor gets whichever price is lower: the discounted price or the cap price." },
      { q: "Can we raise a convertible loan from the public?", a: "Not freely. An offer of convertible loans is an offer of securities, so a prospectus is needed unless an exemption applies, such as small offers, private placements or offers to accredited investors. Most start-ups raise from a few known investors under one of these." },
      { q: "Do the moneylending rules apply?", a: "A company borrowing from its investors is not usually a moneylending business, but the position depends on the facts. Speak to a Founders Doc lawyer if the lender lends to others as a business." },
    ],
    reading: [
      { title: "What Is a Term Sheet?", href: "/resources/what-is-a-term-sheet" },
      { title: "12 Common Term Sheet Mistakes", href: "/resources/term-sheet-mistakes" },
    ],
    related: [
      { title: "Term sheet template for Singapore start-ups", href: "/templates/term-sheet/singapore", text: "Agree the amount, discount, cap and maturity in a short term sheet before the loan agreement." },
      { title: "Share subscription agreement template", href: "/templates/share-subscription-agreement", text: "Prefer a priced round? Investors buy new shares now under a share subscription agreement." },
      { title: "Loan agreement template", href: "/templates/loan-agreement", text: "A plain loan that is repaid, not turned into shares." },
      { title: "Investment agreement template", href: "/templates/investment-agreement", text: "When the loan converts in a priced round, the new shares are usually issued under an investment or subscription agreement." },
      { title: "Shareholders' agreement template", href: "/templates/shareholders-agreement", text: "When the loan converts, the investor usually signs up to the shareholders' agreement." },
    ],
    countries: [],
  },
];

/** Every template: the first nine, each with its extra pages (lib/templates/more.ts), then the five added in 0242. */
export const TEMPLATES: TemplateDoc[] = [
  ...BASE_TEMPLATES.map((t) => ({ ...t, countries: [...t.countries, ...(MORE_VARIANTS[t.slug] ?? [])] })),
  ...MORE_TEMPLATES,
];

/** How a sub-page is named in links: "NDA for Singapore", "Mutual NDA", "Personal loan agreement". */
/** 0246: the Templates page lists the documents by what a founder is doing, not in the order they were built.
 *  Every template belongs to exactly one group (places.test.ts holds that), so a new one cannot be left off the page. */
export const TEMPLATE_GROUPS: { id: string; title: string; text: string; slugs: string[] }[] = [
  { id: "starting", title: "Starting the company", text: "Agree who owns what, and make sure the company owns its IP.", slugs: ["co-founder-agreement", "shareholders-agreement", "ip-assignment-agreement"] },
  { id: "hiring", title: "Hiring", text: "Employees, freelancers, consultants and advisors.", slugs: ["employment-contract", "contractor-agreement", "advisor-agreement"] },
  { id: "fundraising", title: "Raising money", text: "From the first term sheet to the shares being issued or sold.", slugs: ["term-sheet", "share-subscription-agreement", "investment-agreement", "convertible-loan-agreement", "share-purchase-agreement"] },
  { id: "deals", title: "Doing business", text: "Customers, suppliers, partners and lenders.", slugs: ["nda", "services-agreement", "loan-agreement", "joint-venture-agreement"] },
];

export const pageLabel = (t: TemplateDoc, c: CountryPage) => c.label ?? (c.kind === "type" ? `${c.short} ${t.short}` : `${t.short} for ${c.short}`);

export function templateBySlug(slug: string): TemplateDoc | undefined {
  return TEMPLATES.find((t) => t.slug === slug);
}

export function countryPage(doc: string, country: string): { doc: TemplateDoc; page: CountryPage } | undefined {
  const d = templateBySlug(doc);
  const page = d?.countries.find((c) => c.slug === country);
  return d && page ? { doc: d, page } : undefined;
}

export const draftLink = (t: TemplateDoc) => draftHref(t.docSlug);

/** The short name inside a sentence: "your employment contract", but "your NDA". */
export const inSentence = (t: TemplateDoc) => (/^[A-Z]{2}/.test(t.short) ? t.short : t.short.charAt(0).toLowerCase() + t.short.slice(1));

/** When the template pages last changed (the sitemap tells search engines, so they read them again). */
export const TEMPLATES_UPDATED = "2026-12-10";

/** Every template address, for the sitemap. */
export function templatePaths(): string[] {
  return ["/templates", ...TEMPLATES.flatMap((t) => [`/templates/${t.slug}`, ...t.countries.map((c) => `/templates/${t.slug}/${c.slug}`)])];
}
