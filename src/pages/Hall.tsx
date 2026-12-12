import { useMemo, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Coins, Plus, Search } from "lucide-react";
import { useStore } from "../store/useStore";
import { AuctionCard } from "../components/auction/AuctionCard";
import { SkeletonCard } from "../components/ui/Ui";
import { auctionStatus, type AuctionStatus } from "../lib/format";

type Filter = "all" | "live" | "awaiting-reveal" | "revealed" | "mine";
const FILTERS: Array<{ key: Filter; label: string }> = [
  { key: "all", label: "All lots" },
  { key: "live", label: "Live" },
  { key: "awaiting-reveal", label: "Awaiting reveal" },
  { key: "revealed", label: "Revealed" },
  { key: "mine", label: "My bids" },
];

export function Hall() {
  const { auctions, loadingAuctions, setCreateOpen, hasPurse, claimPurse, address, connect } = useStore();
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");

  const shown = useMemo(() => {
    return auctions.filter((a) => {
      if (query && !a.lot.toLowerCase().includes(query.toLowerCase())) return false;
      const st: AuctionStatus = auctionStatus(a);
      switch (filter) {
        case "live": return st === "open" || st === "closing";
        case "awaiting-reveal": return st === "awaiting-reveal";
        case "revealed": return st === "revealed" || st === "unsold";
        case "mine": return a.myHasBid;
        default: return true;
      }
    });
  }, [auctions, filter, query]);

  return (
    <main className="relative z-10 mx-auto max-w-7xl px-4 pb-20 pt-10 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-[family-name:var(--font-display)] text-4xl font-bold sm:text-5xl">Auction Hall</h1>
          <p className="mt-2 max-w-xl text-[var(--color-dim)]">
            Every card hides the same secret: the amounts. Pick a lot, seal your number, and wait for the reveal.
          </p>
        </div>
        <div className="flex gap-2">
          {!hasPurse && (
            <button onClick={() => (address ? void claimPurse() : void connect())} className="btn-ghost inline-flex items-center gap-2 rounded-full px-5 py-3">
              <Coins size={17} className="text-[#f5c451]" /> Claim 1,000 chips
            </button>
          )}
          <button onClick={() => setCreateOpen(true)} className="btn-gold inline-flex items-center gap-2 rounded-full px-5 py-3">
            <Plus size={18} /> Create auction
          </button>
        </div>
      </div>

      <div className="mt-8 flex flex-wrap items-center gap-3">
        <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Filter auctions">
          {FILTERS.map((f) => (
            <button
              key={f.key} role="tab" aria-selected={filter === f.key} onClick={() => setFilter(f.key)}
              className={`relative rounded-full px-4 py-2 text-sm font-semibold transition ${filter === f.key ? "text-[#221806]" : "text-[var(--color-dim)] hover:text-white"}`}
            >
              {filter === f.key && <motion.span layoutId="filter-pill" className="absolute inset-0 rounded-full bg-[#f5c451]" transition={{ type: "spring", stiffness: 420, damping: 34 }} />}
              <span className="relative">{f.label}</span>
            </button>
          ))}
        </div>
        <label className="glass-soft ml-auto flex items-center gap-2 px-3.5 py-2.5">
          <Search size={16} className="text-[var(--color-faint)]" />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search lots…" aria-label="Search lots"
            className="w-36 bg-transparent text-sm outline-none placeholder:text-[var(--color-faint)] sm:w-48" />
        </label>
      </div>

      {loadingAuctions && auctions.length === 0 ? (
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => <SkeletonCard key={i} />)}
        </div>
      ) : shown.length === 0 ? (
        <div className="glass mt-8 p-12 text-center">
          <p className="font-[family-name:var(--font-display)] text-xl font-bold">Nothing under this veil… yet.</p>
          <p className="mx-auto mt-2 max-w-md text-[var(--color-dim)]">
            {filter === "mine" ? "You haven't sealed a bid yet. Your first one is invisible to everyone — that's the point." : "No lots match. Create one and let the sealed bids roll in."}
          </p>
          <button onClick={() => setCreateOpen(true)} className="btn-gold mt-6 inline-flex items-center gap-2 rounded-full px-5 py-3">
            <Plus size={17} /> Create auction
          </button>
        </div>
      ) : (
        <motion.div layout className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          <AnimatePresence mode="popLayout">
            {shown.map((a, i) => <AuctionCard key={a.id} auction={a} index={i} />)}
          </AnimatePresence>
        </motion.div>
      )}
    </main>
  );
}
