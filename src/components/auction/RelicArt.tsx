import { useRef, useState, type MouseEvent } from "react";
import { useReducedMotion } from "motion/react";
import { relicImage, RELICS, TRAITS } from "../../lib/format";

const TRAIT_AURA = [
  "shadow-[0_0_45px_rgba(244,63,94,0.45)] border-rose-400/50",
  "shadow-[0_0_30px_rgba(148,163,184,0.3)] border-slate-400/40",
  "shadow-[0_0_45px_rgba(52,211,153,0.45)] border-emerald-400/50",
  "shadow-[0_0_60px_rgba(245,196,81,0.65)] border-[#f5c451]/70",
];

/**
 * A relic artwork card with real 3D presence: perspective tilt following the
 * cursor, a holographic sheen that tracks the light, a slow idle float, and
 * — after the reveal — an aura in the trait's colour. Before the reveal the
 * art sits slightly desaturated under a veil: you can see the treasure, but
 * not its fate.
 */
export function RelicArt({
  imageId,
  trait,
  className = "",
  interactive = true,
}: {
  imageId: number;
  trait?: number | null;
  className?: string;
  interactive?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const [t, setT] = useState({ rx: 0, ry: 0, gx: 50, gy: 50, hover: false });

  const onMove = (e: MouseEvent) => {
    if (!interactive || reduce || !ref.current) return;
    const r = ref.current.getBoundingClientRect();
    const px = (e.clientX - r.left) / r.width;
    const py = (e.clientY - r.top) / r.height;
    setT({ rx: (0.5 - py) * 14, ry: (px - 0.5) * 16, gx: px * 100, gy: py * 100, hover: true });
  };

  const revealed = trait !== null && trait !== undefined;
  return (
    <div
      ref={ref}
      onMouseMove={onMove}
      onMouseLeave={() => setT({ rx: 0, ry: 0, gx: 50, gy: 50, hover: false })}
      className={`relative overflow-hidden rounded-2xl border border-white/10 will-change-transform ${revealed ? TRAIT_AURA[trait] : ""} ${className}`}
      style={{
        transform: `perspective(800px) rotateX(${t.rx}deg) rotateY(${t.ry}deg) ${t.hover ? "scale(1.02)" : ""}`,
        transition: t.hover ? "transform .12s ease-out" : "transform .5s ease",
        transformStyle: "preserve-3d",
      }}
    >
      <img
        src={relicImage(imageId)}
        alt={RELICS[imageId % RELICS.length]}
        loading="lazy"
        draggable={false}
        className={`h-full w-full object-cover transition-all duration-700 ${revealed ? "" : "saturate-[.82]"}`}
        style={{ transform: `translateZ(28px) scale(1.06) translate(${(t.gx - 50) / 14}%, ${(t.gy - 50) / 14}%)` }}
      />
      {/* holographic sheen tracking the cursor */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 mix-blend-overlay transition-opacity duration-300"
        style={{
          opacity: t.hover ? 0.85 : 0.25,
          background: `radial-gradient(420px circle at ${t.gx}% ${t.gy}%, rgba(255,255,255,0.55), rgba(167,139,250,0.25) 38%, rgba(52,211,153,0.18) 55%, transparent 72%)`,
        }}
      />
      {/* idle float shine sweep */}
      {!reduce && (
        <div aria-hidden className="relic-sweep pointer-events-none absolute inset-0" />
      )}
      <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-black/55 to-transparent" />
      {revealed && (
        <span className="absolute bottom-2.5 left-2.5 rounded-full bg-black/60 px-2.5 py-1 text-[10px] font-bold uppercase tracking-widest text-white backdrop-blur">
          {TRAITS[trait]?.name}
        </span>
      )}
      <span className="absolute bottom-2.5 right-2.5 rounded-full bg-black/45 px-2 py-1 font-mono text-[10px] text-white/80 backdrop-blur">
        #{String((imageId % RELICS.length) + 1).padStart(2, "0")} / {RELICS.length}
      </span>
    </div>
  );
}
