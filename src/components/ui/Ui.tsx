import { useEffect, useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "motion/react";
import { X } from "lucide-react";
import { countdown, STATUS_LABEL, type AuctionStatus } from "../../lib/format";

export function useNow(intervalMs = 1000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), intervalMs);
    return () => window.clearInterval(id);
  }, [intervalMs]);
  return now;
}

const STATUS_STYLE: Record<AuctionStatus, string> = {
  open: "text-emerald-300 border-emerald-400/30 bg-emerald-400/10",
  closing: "text-amber-300 border-amber-400/40 bg-amber-400/10",
  "awaiting-reveal": "text-violet-300 border-violet-400/40 bg-violet-400/10",
  revealed: "text-[#f5c451] border-[#f5c451]/40 bg-[#f5c451]/10",
  unsold: "text-slate-400 border-slate-500/30 bg-slate-500/10",
};

export function StatusChip({ status }: { status: AuctionStatus }) {
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider ${STATUS_STYLE[status]}`}>
      <span className={`h-1.5 w-1.5 rounded-full bg-current ${status === "closing" || status === "open" ? "pulse-soft" : ""}`} />
      {STATUS_LABEL[status]}
    </span>
  );
}

export function CountdownText({ endTime, className }: { endTime: number; className?: string }) {
  const now = useNow(500);
  const c = countdown(endTime, now);
  const urgent = !c.ended && c.totalSeconds < 60;
  return (
    <span className={`${className ?? ""} ${urgent ? "text-[#ff6b7a] pulse-soft" : ""}`} aria-live="off">
      {c.label}
    </span>
  );
}

export function CountdownRing({ endTime, createdAt, size = 148 }: { endTime: number; createdAt: number; size?: number }) {
  const now = useNow(250);
  const total = Math.max(1, endTime - createdAt);
  const left = Math.max(0, endTime - now / 1000);
  const frac = Math.min(1, left / total);
  const r = (size - 14) / 2;
  const circ = 2 * Math.PI * r;
  const urgent = left > 0 && left < 60;
  const color = left <= 0 ? "#6d7199" : urgent ? "#ff6b7a" : left < 300 ? "#f5c451" : "#2ee6a8";
  return (
    <div className="relative" style={{ width: size, height: size }} role="timer" aria-label={`Time remaining ${countdown(endTime, now).label}`}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(148,155,255,0.15)" strokeWidth="7" />
        <circle
          cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth="7" strokeLinecap="round"
          strokeDasharray={circ} strokeDashoffset={circ * (1 - frac)}
          style={{ transition: "stroke-dashoffset .3s linear, stroke .4s ease", filter: `drop-shadow(0 0 8px ${color}66)` }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <CountdownText endTime={endTime} className="font-mono text-2xl font-bold" />
        <span className="text-[11px] uppercase tracking-widest text-[var(--color-faint)]">{left <= 0 ? "seal ready" : "until reveal"}</span>
      </div>
    </div>
  );
}

export function Modal({ open, onClose, title, children, wide }: {
  open: boolean; onClose: () => void; title: string; children: ReactNode; wide?: boolean;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-50 flex items-end justify-center p-3 sm:items-center sm:p-6"
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
          role="dialog" aria-modal="true" aria-label={title}
        >
          <button aria-label="Close dialog" className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={onClose} />
          <motion.div
            initial={{ y: 36, opacity: 0, scale: 0.98 }} animate={{ y: 0, opacity: 1, scale: 1 }} exit={{ y: 24, opacity: 0 }}
            transition={{ type: "spring", stiffness: 320, damping: 30 }}
            className={`glass relative max-h-[92dvh] w-full overflow-y-auto p-6 sm:p-8 ${wide ? "max-w-3xl" : "max-w-lg"}`}
            style={{ background: "linear-gradient(165deg, #141830, #0b0d18)" }}
          >
            <div className="mb-5 flex items-start justify-between gap-4">
              <h2 className="font-[family-name:var(--font-display)] text-2xl font-bold">{title}</h2>
              <button onClick={onClose} aria-label="Close" className="btn-ghost rounded-full p-2"><X size={18} /></button>
            </div>
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function SkeletonCard() {
  return <div className="skeleton h-56 w-full" aria-hidden />;
}
