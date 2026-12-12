import { motion } from "motion/react";
import { ArrowRight, Coins, Crown, EyeOff, Flame, Gavel, Lock, ShieldCheck, Trophy, Wallet } from "lucide-react";
import { useStore } from "../store/useStore";
import { AuctionCard } from "../components/auction/AuctionCard";
import { BuyChips } from "../components/auction/BuyChips";
import { CipherText, CountUp } from "../components/effects/Effects";
import { SkeletonCard } from "../components/ui/Ui";
import { auctionStatus, shortAddress } from "../lib/format";

const fadeUp = {
  initial: { opacity: 0, y: 28 },
  animate: { opacity: 1, y: 0 },
};

export function Lobby() {
  const { navigate, auctions, loadingAuctions, address, connect, connecting, demoMode, hasPurse, claimPurse, setPrivacyOpen, } = useStore();
  const totalBids = auctions.reduce((sum, a) => sum + a.bidCount, 0);
  const live = auctions.filter((a) => auctionStatus(a) === "open" || auctionStatus(a) === "closing");
  const featured = (live.length ? live : auctions).slice(0, 3);
  const champions = Object.entries(
    auctions.filter((a) => a.finalized && a.winner).reduce<Record<string, number>>((acc, a) => {
      const w = a.winner!.toLowerCase();
      acc[w] = (acc[w] ?? 0) + 1;
      return acc;
    }, {}),
  ).sort((a, b) => b[1] - a[1]).slice(0, 5);

  return (
    <main className="relative z-10 mx-auto max-w-7xl px-4 sm:px-6">
      <section className="pb-14 pt-14 text-center sm:pt-20">
        <motion.p {...fadeUp} transition={{ duration: 0.5 }} className="mb-5 inline-flex items-center gap-2 rounded-full border border-emerald-400/25 bg-emerald-400/10 px-3.5 py-1.5 text-xs font-bold uppercase tracking-widest text-emerald-300">
          <ShieldCheck size={14} /> Zama Developer Program · Confidential Gaming
        </motion.p>
        <motion.h1 {...fadeUp} transition={{ duration: 0.6, delay: 0.08 }} className="mx-auto max-w-4xl font-[family-name:var(--font-display)] text-5xl font-bold leading-[1.04] tracking-tight sm:text-7xl">
          Sealed bids.<br />
          <span className="gold-text">Encrypted state.</span><br />
          One reveal.
        </motion.h1>
        <motion.p {...fadeUp} transition={{ duration: 0.6, delay: 0.16 }} className="mx-auto mt-6 max-w-2xl text-lg leading-relaxed text-[var(--color-dim)]">
          VEILBID is a sealed-bid Vickrey auction where your bid, your purse, the leader —
          and each lot's hidden trait, cursed or blessed — are ciphertext on-chain. The winner
          pays the second-highest bid and their own bid is never revealed. On a transparent
          chain this game would be broken; here, nobody sees anything until the seal breaks.
        </motion.p>
        <motion.div {...fadeUp} transition={{ duration: 0.6, delay: 0.24 }} className="mt-9 flex flex-wrap items-center justify-center gap-3">
          {!address || demoMode ? (
            <button onClick={() => (demoMode && address ? navigate({ name: "hall" }) : void connect())} disabled={connecting} className="btn-gold inline-flex items-center gap-2 rounded-full px-7 py-3.5 text-base">
              <Wallet size={19} />{connecting ? "Connecting…" : demoMode ? "Enter the Auction Hall" : "Connect wallet to play"}
            </button>
          ) : !hasPurse ? (
            <button onClick={() => void claimPurse()} className="btn-gold inline-flex items-center gap-2 rounded-full px-7 py-3.5 text-base">
              <Coins size={19} /> Claim your 1,000 chips
            </button>
          ) : (
            <button onClick={() => navigate({ name: "hall" })} className="btn-gold inline-flex items-center gap-2 rounded-full px-7 py-3.5 text-base">
              Enter the Auction Hall <ArrowRight size={19} />
            </button>
          )}
          <button onClick={() => setPrivacyOpen(true)} className="btn-ghost inline-flex items-center gap-2 rounded-full px-6 py-3.5">
            <EyeOff size={18} className="text-emerald-300" /> Why it's private
          </button>
        </motion.div>

        <motion.div {...fadeUp} transition={{ duration: 0.6, delay: 0.32 }} className="glass mx-auto mt-12 grid max-w-2xl grid-cols-3 divide-x divide-white/5 px-2 py-5">
          {[
            { value: auctions.length, label: "auctions" },
            { value: totalBids, label: "sealed bids placed" },
            { value: 0, label: "amounts leaked" },
          ].map((s) => (
            <div key={s.label} className="px-2">
              <div className="font-[family-name:var(--font-display)] text-3xl font-bold"><CountUp value={s.value} /></div>
              <div className="mt-1 text-xs uppercase tracking-widest text-[var(--color-faint)]">{s.label}</div>
            </div>
          ))}
        </motion.div>
        <p className="mt-4 font-mono text-xs text-[var(--color-faint)]">
          highest bid right now: <CipherText length={16} className="text-emerald-300/80" /> · leader: <CipherText length={10} className="text-emerald-300/80" />
        </p>
      </section>

      {hasPurse && <div className="mb-10"><BuyChips /></div>}

      <section aria-label="How it works" className="pb-16">
        <div className="grid gap-4 md:grid-cols-3">
          {[
            { icon: Coins, title: "1 · Claim your purse", body: "Every player gets 1,000 chips — as an encrypted balance. After that, chips are bought with ETH — streaks earn up to +50% bonus." },
            { icon: Lock, title: "2 · Seal one bid", body: "FHE-encrypted in your browser. Vickrey rules: win and you pay the second-highest bid, so bid your true value. But the lot's trait — cursed or radiant — stays sealed." },
            { icon: Trophy, title: "3 · The reveal", body: "Only the price, the winner and the trait are decrypted — verified on-chain. The winner's own bid stays secret forever; losers get their chips back." },
          ].map((step, i) => (
            <motion.article key={step.title} initial={{ opacity: 0, y: 24 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: "-60px" }} transition={{ delay: i * 0.1 }} className="glass p-6">
              <step.icon size={26} className="mb-4 text-[#f5c451]" />
              <h2 className="font-[family-name:var(--font-display)] text-lg font-bold">{step.title}</h2>
              <p className="mt-2 leading-relaxed text-[var(--color-dim)]">{step.body}</p>
            </motion.article>
          ))}
        </div>
      </section>

      <section aria-label="Featured lots" className="pb-20">
        <div className="mb-6 flex items-end justify-between gap-4">
          <h2 className="flex items-center gap-2.5 font-[family-name:var(--font-display)] text-3xl font-bold">
            <Gavel className="text-[#f5c451]" /> On the block
          </h2>
          <button onClick={() => navigate({ name: "hall" })} className="btn-ghost inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-sm">
            All lots <ArrowRight size={15} />
          </button>
        </div>
        {loadingAuctions && auctions.length === 0 ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3"><SkeletonCard /><SkeletonCard /><SkeletonCard /></div>
        ) : featured.length === 0 ? (
          <div className="glass p-10 text-center text-[var(--color-dim)]">No lots yet — be the first to put one on the block.</div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {featured.map((a, i) => <AuctionCard key={a.id} auction={a} index={i} />)}
          </div>
        )}
      </section>

      {champions.length > 0 && (
        <section aria-label="House champions" className="pb-20">
          <h2 className="mb-6 flex items-center gap-2.5 font-[family-name:var(--font-display)] text-3xl font-bold">
            <Crown className="text-[#f5c451]" /> House Champions
          </h2>
          <ol className="glass divide-y divide-white/5 overflow-hidden">
            {champions.map(([addr, wins], i) => (
              <li key={addr} className="flex items-center gap-4 px-6 py-4">
                <span className={`font-[family-name:var(--font-display)] text-2xl font-bold ${i === 0 ? "gold-text" : "text-[var(--color-faint)]"}`}>{i + 1}</span>
                <span className="font-mono text-sm">{shortAddress(addr)}{address && addr === address.toLowerCase() ? " (you)" : ""}</span>
                <span className="ml-auto inline-flex items-center gap-1.5 font-bold text-[#f5c451]"><Trophy size={15} /> {wins} lot{wins === 1 ? "" : "s"} won</span>
              </li>
            ))}
          </ol>
          <p className="mt-3 text-sm text-[var(--color-faint)]">Wins are public. Bids never are. Think you can take the crown?</p>
        </section>
      )}
    </main>
  );
}
