/**
 * What the Advisor Agreement screen says before the first question: the
 * short version, Learn more, and the disclaimer.
 */
export const ADVISOR_INTRO = {
  short:
    "**An advisor agreement, so everyone knows the role, the pay and the terms.**\n\nAnswer plain-English questions about the advisor's role, how much time they give, how they are paid and how the agreement ends — and FD AI puts together an advisor agreement from our lawyers' wording, with a Table A summary of the key terms up front.\n\nTell us whether you are the company or the advisor, and the usual answers lean to your side. Choose Basic or Standard for an advisor paid in cash (Standard can add options under your ESOP), or Complex for shares or options with vesting and buyback. It takes about 5 minutes; anything you skip takes the usual answer.",
  learn_more: {
    what_you_get: [
      "An advisor agreement between the Company and the Advisor, under Singapore law, with Table A (Summary of Advisor Terms) at the front",
      "Basic: the advisor's role and services, payment in cash (by milestone, a regular fee or on completion), termination with and without cause, and confidentiality",
      "Standard: adds the time commitment, competing interests, intellectual property and the indemnity, post-termination confidentiality, and options under your ESOP",
      "Complex: adds shares or options with a vesting schedule, buyback when the advisor leaves (good and bad leaver), transfer restrictions, a call option, re-designation, drag along on an exit, a Board seat, how performance disputes are resolved, non-disparagement and promotional rights",
      "Schedule 1 (Vesting Schedule) when shares or options are part of the pay",
      "The points your lawyer should check, and a Word file",
    ],
    good_to_know: [
      "Basic and Standard are for an advisor paid in cash. If shares are part of the pay, choose Complex — a share grant needs vesting, buyback and transfer terms.",
      "The usual answers lean to the side you choose — the other side may ask for changes. Each choice says what it means.",
      "Shares and options may need Board and shareholder approval, and your ESOP rules may apply. Your lawyer should check these before the agreement is signed.",
      "An advisor is not an employee or a director unless you choose the Board position. A director has statutory duties under the Companies Act 1967.",
    ],
  },
  disclaimer:
    "This tool helps you prepare a draft advisor agreement. It is not legal advice. We recommend having a lawyer check it before it is signed.",
} as const;
