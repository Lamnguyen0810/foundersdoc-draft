"use client";

import { useEffect, useState } from "react";

type Shot = { src: string; alt: string; caption: string; tab: string };

/** 0418: the dashboard, one screen at a time. Turns by itself every few seconds until the visitor picks a tab. */
export default function Showcase({ shots, address = "foundersdoc.com/esop" }: { shots: Shot[]; address?: string }) {
  const [i, setI] = useState(0);
  const [auto, setAuto] = useState(true);
  useEffect(() => {
    if (!auto || shots.length < 2) return;
    if (typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    const t = setInterval(() => setI((x) => (x + 1) % shots.length), 5500);
    return () => clearInterval(t);
  }, [auto, shots.length]);
  const pick = (n: number) => {
    setAuto(false);
    setI(n);
  };
  return (
    <div className="fe-show">
      <div className="fe-tabs" role="tablist" aria-label="Screens of the dashboard">
        {shots.map((s, n) => (
          <button key={s.src} type="button" role="tab" id={`fe-tab-${n}`} aria-selected={i === n} aria-controls="fe-shot" className={i === n ? "on" : ""} onClick={() => pick(n)}>
            {s.tab}
            {i === n && auto && <span className="fe-tick" aria-hidden="true" />}
          </button>
        ))}
      </div>
      <figure className="fe-frame" id="fe-shot" role="tabpanel" aria-labelledby={`fe-tab-${i}`}>
        <div className="fe-bar" aria-hidden="true">
          <i />
          <i />
          <i />
          <span>{address}</span>
        </div>
        <div className="fe-imgs">
          {shots.map((s, n) => (
            <a key={s.src} href={s.src} target="_blank" rel="noopener" className={i === n ? "on" : ""} tabIndex={i === n ? 0 : -1} aria-hidden={i !== n} aria-label={`${s.alt} (opens full size)`}>
              {/* eslint-disable-next-line @next/next/no-img-element -- static screenshots in public/, sized by CSS */}
              <img src={s.src} alt={s.alt} width={1600} height={1000} loading={n === 0 ? "eager" : "lazy"} decoding="async" />
            </a>
          ))}
        </div>
        <figcaption>{shots[i].caption}</figcaption>
      </figure>
      <p className="fe-note">Examples with a made-up company and made-up people.</p>
    </div>
  );
}
