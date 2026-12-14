"use client";

import { useState } from "react";
import { SUGGESTED, SUGGESTED_CLIENT } from "@/lib/cosec/assistant";
import Icon from "./Icon";
import { askAssistant } from "./ask";
import { useFile } from "./kit";

/**
 * "Ask about this file" at the top of a client's Overview (0372): type a
 * question or tap a suggestion and the assistant opens with the answer. It
 * makes the assistant the first thing on the page, not a button in a corner.
 */
export default function AskBar() {
  const { self, team } = useFile();
  const [q, setQ] = useState("");
  /* 0375: on a dashboard its owner keeps, only the questions that fit. */
  const chips = self && !team ? [SUGGESTED[0], SUGGESTED[1], "When is the AGM due?", "Any open requests?"] : team ? SUGGESTED : SUGGESTED_CLIENT;
  return (
    <section className="cs-ask" aria-label="Ask about this file">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!q.trim()) return askAssistant();
          askAssistant(q);
          setQ("");
        }}
      >
        <span className="cs-ask-ic">
          <Icon name="sparkle" size={18} />
        </span>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ask about this file, e.g. When is the AGM due?" aria-label="Ask about this file" maxLength={400} />
        <button type="submit" className="cs-btn gold">
          Ask <Icon name="arrow" size={14} />
        </button>
      </form>
      <div className="cs-chips">
        {chips.map((s) => (
          <button key={s} type="button" onClick={() => askAssistant(s)}>
            {s}
          </button>
        ))}
      </div>
    </section>
  );
}
