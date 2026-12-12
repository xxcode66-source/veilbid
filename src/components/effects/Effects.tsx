import { useEffect, useRef, useState } from "react";
import { useReducedMotion } from "motion/react";

/** Faint falling ciphertext hex — canvas, throttled, paused when hidden. */
export function CipherRain() {
  const ref = useRef<HTMLCanvasElement>(null);
  const reduce = useReducedMotion();
  useEffect(() => {
    if (reduce) return;
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    let w = 0, h = 0, raf = 0, last = 0;
    const glyphs = "0123456789abcdef";
    interface Drop { x: number; y: number; speed: number; chars: string[] }
    let drops: Drop[] = [];
    const resize = () => {
      w = canvas.width = window.innerWidth;
      h = canvas.height = window.innerHeight;
      const cols = Math.floor(w / 90);
      drops = Array.from({ length: cols }, (_, i) => ({
        x: i * 90 + 30,
        y: Math.random() * h,
        speed: 14 + Math.random() * 26,
        chars: Array.from({ length: 14 }, () => glyphs[Math.floor(Math.random() * 16)]!),
      }));
    };
    resize();
    window.addEventListener("resize", resize);
    const tick = (t: number) => {
      raf = requestAnimationFrame(tick);
      if (document.visibilityState !== "visible" || t - last < 66) return;
      const dt = Math.min(0.1, (t - last) / 1000);
      last = t;
      ctx.clearRect(0, 0, w, h);
      ctx.font = "12px 'JetBrains Mono', monospace";
      for (const d of drops) {
        d.y += d.speed * dt;
        if (d.y - 14 * 16 > h) { d.y = -40; d.chars = d.chars.map(() => glyphs[Math.floor(Math.random() * 16)]!); }
        d.chars.forEach((c, i) => {
          const alpha = 0.16 * (1 - i / d.chars.length);
          ctx.fillStyle = i === 0 ? `rgba(46,230,168,${alpha + 0.1})` : `rgba(139,124,255,${alpha})`;
          ctx.fillText(c, d.x, d.y - i * 16);
        });
      }
    };
    raf = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(raf); window.removeEventListener("resize", resize); };
  }, [reduce]);
  return <canvas ref={ref} aria-hidden className="pointer-events-none fixed inset-0 z-0 opacity-70" />;
}

export function Background() {
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
      <div className="orb" style={{ width: 560, height: 560, left: "-10%", top: "-18%", background: "rgba(90,108,255,0.20)" }} />
      <div className="orb" style={{ width: 460, height: 460, right: "-8%", top: "22%", background: "rgba(139,124,255,0.16)", animationDelay: "-8s" }} />
      <div className="orb" style={{ width: 380, height: 380, left: "34%", bottom: "-22%", background: "rgba(245,196,81,0.09)", animationDelay: "-16s" }} />
      <CipherRain />
      <div className="absolute inset-0" style={{ background: "radial-gradient(ellipse 90% 60% at 50% 0%, transparent 40%, rgba(7,8,13,0.75) 100%)" }} />
    </div>
  );
}

const GLYPHS = "0123456789abcdef#%&@$§";
/** Random glyphs resolving into the real text — the decrypt moment. */
export function ScrambleText({ text, active, className }: { text: string; active: boolean; className?: string }) {
  const [out, setOut] = useState(text);
  const reduce = useReducedMotion();
  useEffect(() => {
    if (!active || reduce) { setOut(text); return; }
    let frame = 0;
    const total = 26;
    const id = window.setInterval(() => {
      frame += 1;
      const settled = Math.floor((frame / total) * text.length);
      setOut(text.split("").map((c, i) => (i < settled || c === " " || c === "," ? c : GLYPHS[Math.floor(Math.random() * GLYPHS.length)])).join(""));
      if (frame >= total) { window.clearInterval(id); setOut(text); }
    }, 34);
    return () => window.clearInterval(id);
  }, [text, active, reduce]);
  return <span className={className}>{out}</span>;
}

/** Continuously scrambling ciphertext placeholder. */
export function CipherText({ length = 12, className }: { length?: number; className?: string }) {
  const [out, setOut] = useState(() => "0x" + "•".repeat(length));
  const reduce = useReducedMotion();
  useEffect(() => {
    if (reduce) { setOut("0x" + "▓".repeat(length)); return; }
    const id = window.setInterval(() => {
      setOut("0x" + Array.from({ length }, () => GLYPHS[Math.floor(Math.random() * 16)]).join(""));
    }, 140);
    return () => window.clearInterval(id);
  }, [length, reduce]);
  return <span className={className} aria-label="encrypted value">{out}</span>;
}

export function CountUp({ value, className }: { value: number; className?: string }) {
  const [shown, setShown] = useState(0);
  const reduce = useReducedMotion();
  useEffect(() => {
    if (reduce) { setShown(value); return; }
    let raf = 0;
    const start = performance.now();
    const dur = 1100;
    const tick = (t: number) => {
      const p = Math.min(1, (t - start) / dur);
      setShown(Math.max(0, Math.round(value * (1 - Math.pow(1 - p, 3)))));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, reduce]);
  return <span className={className}>{shown.toLocaleString("en-US")}</span>;
}

/** Typewriter for the winner address reveal. */
export function Typewriter({ text, className }: { text: string; className?: string }) {
  const [n, setN] = useState(0);
  const reduce = useReducedMotion();
  useEffect(() => {
    if (reduce) { setN(text.length); return; }
    setN(0);
    const id = window.setInterval(() => setN((v) => {
      if (v >= text.length) { window.clearInterval(id); return v; }
      return v + 1;
    }), 42);
    return () => window.clearInterval(id);
  }, [text, reduce]);
  return <span className={className}>{text.slice(0, n)}<span className="pulse-soft">▌</span></span>;
}
