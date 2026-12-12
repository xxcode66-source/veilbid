import { useRef, useState, type MouseEvent } from "react";
import { motion, useReducedMotion } from "motion/react";
import { Crown, Gavel, Lock, Timer, Trophy, User } from "lucide-react";
import type { Auction } from "../../lib/types";
import { auctionStatus, formatChips, shortAddress, TRAITS } from "../../lib/format";
import { CountdownText, StatusChip, useNow } from "../ui/Ui";
import { CipherText } from "../effects/Effects";
import { useStore } from "../../store/useStore";

const LOT_ICONS = [Crown, Lock, Trophy, Gavel];
const LOT_HUES = [
  "from-violet-500/30 via-indigo-500/10",
  "from-amber-500/25 via-yellow-500/10",
  "from-teal-500/25 via-emerald-500/10",
  "from-fuchsia-500/25 via-purple-500/10",
];

export function AuctionCard({ auction, index }: { auction: Auction; index: number }) {
  const navigate = useStore((s) => s.navigate);
  const address = useStore((s) => s.address);
  const now = useNow(1000);
  const status = auctionStatus(auction, now);
  const reduce = useReducedMotion();
  const ref = useRef<HTMLButtonElement>(null);
  const [tilt, setTilt] = useState({ rx: 0, ry: 0, gx: 50, gy: 50 });
  const Icon = LOT_ICONS[auction.id % LOT_ICONS.length]!;
  const hue = LOT_HUES[auction.id % LOT_HUES.length]!;
  const iWon = auction.finalized && address && auction.winner?.toLowerCase() === address.toLowerCase();

  const onMove = (e: MouseEvent) => {
    if (reduce || !ref.current) return;
    const r = ref.current.getBoundingClientRect();
    const px = (e.clientX - r.left) / r.width;
    const py = (e.clientY - r.top) / r.height;
    setTilt({ rx: (0.5 - py) * 7, ry: (px - 0.5) * 9, gx: px * 100, gy: py * 100 });
  };

  return (
    <motion.button
      ref={ref}
      layout
      initial={{ opacity: 0, y: 26 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.96 }}
      transition={{ delay: Math.min(index * 0.06, 0.4), type: "spring", stiffness: 260, damping: 26 }}
      onMouseMove={onMove}
      onMouseLeave={() => setTilt({ rx: 0, ry: 0, gx: 50, gy: 50 })}
      onClick={() => navigate({ name: "auction", id: auction.id })}
      className="glass group relative w-full overflow-hidden p-5 text-left will-change-transform"
      style={{
        transform: `perspective(900px) rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg)`,
        transition: "transform .25s ease",
      }}
      aria-label={`${auction.lot}, ${status}, ${auction.bidCount} sealed bids`}
    >
      <div aria-hidden className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-300 group-hover:opacity-100"
        style={{ background: `radial-gradient(420px circle at ${tilt.gx}% ${tilt.gy}%, rgba(245,196,81,0.13), transparent 65%)` }} />
      <div className={`relative mb-4 flex h-28 items-center justify-center overflow-hidden rounded-2xl bg-gradient-to-br ${hue} to-transparent border border-white/5`}>
        <Icon size={52} strokeWidth={1.2} className="text-white/85 drop-shadow-[0_0_18px_rgba(245,196,81,0.35)] transition-transform duration-500 group-hover:scale-110 group-hover:-rotate-3" />
        <span className="absolute right-3 top-3 inline-flex items-center gap-1 rounded-full bg-black/45 px-2 py-1 font-mono text-[10px] text-emerald-300">
          <Lock size={10} /> sealed
        </span>
        {auction.myHasBid && (
          <span className="absolute left-3 top-3 rounded-full bg-[#f5c451] px-2 py-1 text-[10px] font-bold text-[#221806]">YOUR BID IS IN</span>
        )}
      </div>
      <div className="relative flex items-start justify-between gap-3">
        <h3 className="font-[family-name:var(--font-display)] text-xl font-bold leading-tight">{auction.lot}</h3>
        <StatusChip status={status} />
      </div>
      <div className="relative mt-3 flex items-center justify-between text-sm text-[var(--color-dim)]">
        <span className="inline-flex items-center gap-1.5">
          <span className="flex -space-x-1.5" aria-hidden>
            {Array.from({ length: Math.min(4, auction.bidCount) }).map((_, i) => (
              <span key={i} className="grid h-5 w-5 place-items-center rounded-full border border-white/15 bg-[#171a2e]"><User size={11} className="text-[var(--color-faint)]" /></span>
            ))}
          </span>
          {auction.bidCount} sealed bid{auction.bidCount === 1 ? "" : "s"}
        </span>
        {status === "revealed" ? (
          <span className="font-semibold text-[#f5c451]">{iWon ? "You won · " : ""}{formatChips(auction.winningBid ?? 0)} chips</span>
        ) : status === "unsold" ? (
          <span>No valid bids</span>
        ) : status === "awaiting-reveal" ? (
          <span className="font-semibold text-violet-300">Ready to reveal</span>
        ) : (
          <span className="inline-flex items-center gap-1.5 font-mono"><Timer size={14} /><CountdownText endTime={auction.endTime} /></span>
        )}
      </div>
      <div className="relative mt-3 flex items-center justify-between border-t border-white/5 pt-3 font-mono text-[11px] text-[var(--color-faint)]">
        <span>lot #{auction.id} · seller {shortAddress(auction.seller)}</span>
        {status === "revealed" && auction.trait !== null
          ? <span className="text-violet-300">{TRAITS[auction.trait]?.name} · winner {shortAddress(auction.winner)}</span>
          : <span className="text-violet-300/80">trait sealed</span>}
      </div>
    </motion.button>
  );
}
