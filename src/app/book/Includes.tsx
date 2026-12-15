import type { BookingType } from "@/lib/booking/core";
import I from "./icons";

/** What a call includes, in the FD Menu's own words (0393). */
export default function Includes({ t }: { t: BookingType }) {
  return (
    <ul className="bk-incl">
      {t.queries ? (
        <li>
          <I n="check" />
          <span>
            Up to <b>{t.queries}</b> legal queries
          </span>
        </li>
      ) : null}
      {t.review ? (
        <li>
          <I n="check" />
          <span>
            <b>{t.review}</b> document review
          </span>
        </li>
      ) : null}
      {t.guidance ? (
        <li>
          <I n="check" />
          <span>
            <b>{t.guidance} guidance</b>
            {t.ideal ? ` – ideal for ${t.ideal}` : ""}
          </span>
        </li>
      ) : null}
    </ul>
  );
}

