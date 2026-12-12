import { useState } from "react";
import { Coins, Flame } from "lucide-react";
import { useStore } from "../../store/useStore";
import { CHIPS_PER_ETH } from "../../lib/contract";

const PACKS = [
  { eth: "0.001", label: "Starter" },
  { eth: "0.0033", label: "≈ $10 pack" },
  { eth: "0.01", label: "Whale" },
];

/** Exchange Sepolia ETH for chips. First 1,000 are free; after that chips
 *  are bought. Consecutive-day purchases earn streak bonus chips. */
export function BuyChips({ compact = false }: { compact?: boolean }) {
  const { buyChips, buyBonusPct, dailyStreak, hasPurse, demoMode } = useStore();
  const [eth, setEth] = useState("0.0033");
  const [busy, setBusy] = useState(false);
  const chips = Math.floor((Number(eth) || 0) * CHIPS_PER_ETH * (100 + buyBonusPct) / 100);

  const buy = async () => {
    setBusy(true);
    await buyChips(eth);
    setBusy(false);
  };

  return (
    <section className="glass relative overflow-hidden p-6" aria-label="Buy chips">
      <div aria-hidden className="pointer-events-none absolute -left-16 -top-16 h-48 w-48 rounded-full bg-orange-500/20 blur-3xl" />
      <div className="relative flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="flex items-center gap-2 font-[family-name:var(--font-display)] text-2xl font-bold">
            <Coins className="text-[#f5c451]" /> Buy chips
          </h2>
          <p className="mt-1 max-w-md text-sm leading-relaxed text-[var(--color-dim)]">
            1 {demoMode ? "demo " : "Sepolia "}ETH = {CHIPS_PER_ETH.toLocaleString()} chips.
            {buyBonusPct > 0
              ? <> <Flame size={14} className="heartbeat inline text-orange-400" /> Streak day {dailyStreak + 1}: <strong className="text-[#f5c451]">+{buyBonusPct}% bonus</strong> on this purchase.</>
              : <> Buy on consecutive days to build a streak worth up to +50% bonus chips.</>}
            {!compact && " Chips are game currency — they can't be redeemed back for ETH."}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {PACKS.map((p) => (
            <button
              key={p.eth}
              onClick={() => setEth(p.eth)}
              className={`rounded-2xl border px-3.5 py-2.5 text-left transition ${eth === p.eth ? "border-[#f5c451]/70 bg-[#f5c451]/15" : "border-white/10 hover:border-white/25"}`}
            >
              <span className="block text-sm font-bold">{p.eth} ETH</span>
              <span className="block text-[11px] text-[var(--color-faint)]">{p.label} · {Math.floor(Number(p.eth) * CHIPS_PER_ETH).toLocaleString()} chips</span>
            </button>
          ))}
          <button
            onClick={() => void buy()}
            disabled={busy || !hasPurse || chips <= 0}
            className="btn-gold inline-flex items-center gap-2 rounded-full px-6 py-3.5 disabled:opacity-40"
          >
            <Coins size={18} /> {busy ? "Sealing chips…" : `Buy ${chips.toLocaleString()} chips`}
          </button>
        </div>
      </div>
      {!hasPurse && <p className="relative mt-3 text-sm text-[var(--color-faint)]">Claim your free 1,000-chip purse first — purchases land in it, encrypted.</p>}
    </section>
  );
}
