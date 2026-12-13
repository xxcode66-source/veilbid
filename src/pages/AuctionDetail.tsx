import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import confetti from "canvas-confetti";
import {
  ArrowLeft, BadgeCheck, Coins, Crown, Eye, Fingerprint, Loader2, Lock, LockOpen,
  Radio, ShieldCheck, Stamp, Trophy, User, Vault,
} from "lucide-react";
import { useStore, type BidStage, type RevealStage } from "../store/useStore";
import { auctionStatus, formatChips, shortAddress, TRAITS } from "../lib/format";
import { CountdownRing, StatusChip, useNow } from "../components/ui/Ui";
import { CipherText, CountUp, ScrambleText, Typewriter } from "../components/effects/Effects";
import { playSfx } from "../lib/sound";
import { RelicArt } from "../components/auction/RelicArt";

const STAGE_LABEL: Record<Exclude<BidStage, "idle" | "sealed">, string> = {
  encrypting: "Encrypting your bid with FHE…",
  signing: "Sign in your wallet…",
  broadcasting: "Broadcasting ciphertext…",
};

function Silhouettes({ count }: { count: number }) {
  return (
    <div className="flex flex-wrap gap-2" aria-label={`${count} sealed bids from anonymous players`}>
      {Array.from({ length: Math.min(count, 12) }).map((_, i) => (
        <motion.span
          key={i} initial={{ opacity: 0, scale: 0.6 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: i * 0.05 }}
          className="relative grid h-11 w-11 place-items-center rounded-full border border-white/10 bg-[#141830]"
          title="Anonymous sealed bidder"
        >
          <User size={19} className="text-[var(--color-faint)]" />
          <Lock size={11} className="absolute -bottom-0.5 -right-0.5 rounded-full bg-[#07080d] p-px text-emerald-300" />
        </motion.span>
      ))}
      {count > 12 && <span className="grid h-11 place-items-center px-2 text-sm text-[var(--color-dim)]">+{count - 12} more</span>}
      {count === 0 && <span className="text-sm text-[var(--color-dim)]">No bids yet. Yours could be the first — and still invisible.</span>}
    </div>
  );
}

function RevealStepper({ stage, closed }: { stage: RevealStage; closed: boolean }) {
  const steps = [
    { key: "closing", label: "Seal broken", hint: "closeAuction marks the result publicly decryptable" },
    { key: "decrypting", label: "Decrypting with KMS", hint: "publicDecrypt([price, leader, trait]) — in that order" },
    { key: "verifying", label: "Verified on-chain", hint: "finalizeAuction checks the proof with FHE.checkSignatures" },
  ] as const;
  const order: RevealStage[] = ["closing", "decrypting", "verifying", "done"];
  const current = order.indexOf(stage);
  return (
    <ol className="space-y-3">
      {steps.map((step, i) => {
        const done = stage === "done" || current > i || (i === 0 && closed && stage === "idle");
        const active = current === i;
        return (
          <li key={step.key} className={`flex items-start gap-3.5 rounded-2xl border px-4 py-3.5 transition ${active ? "border-violet-400/50 bg-violet-400/10" : done ? "border-emerald-400/30 bg-emerald-400/5" : "border-white/8 bg-white/[0.02] opacity-60"}`}>
            <span className={`mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-full ${done ? "bg-emerald-400/20 text-emerald-300" : active ? "bg-violet-400/25 text-violet-200" : "bg-white/5 text-[var(--color-faint)]"}`}>
              {active ? <Loader2 size={16} className="animate-spin" /> : done ? <BadgeCheck size={16} /> : <Lock size={15} />}
            </span>
            <span>
              <span className="block font-bold">{step.label}</span>
              <span className="block font-mono text-xs text-[var(--color-dim)]">{step.hint}</span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}

export function AuctionDetail({ id }: { id: number }) {
  const store = useStore();
  const { auctions, navigate, address, hasPurse, purseChips, bidStage, revealStage, myBids } = store;
  const auction = auctions.find((a) => a.id === id);
  const now = useNow(1000);
  const [amount, setAmount] = useState(2500);
  const [amountText, setAmountText] = useState("2500");
  const [scrambleKey, setScrambleKey] = useState(0);
  const confettiFired = useRef(false);

  const status = auction ? auctionStatus(auction, now) : "open";
  const iWon = Boolean(auction?.finalized && address && auction.winner?.toLowerCase() === address.toLowerCase());
  const maxBid = purseChips ?? 20000;

  useEffect(() => {
    if (iWon && !confettiFired.current) {
      confettiFired.current = true;
      playSfx("reveal", store.soundOn);
      const colors = ["#f5c451", "#ffd98a", "#8b7cff", "#2ee6a8"];
      void confetti({ particleCount: 160, spread: 85, origin: { y: 0.35 }, colors });
      window.setTimeout(() => void confetti({ particleCount: 90, angle: 60, spread: 60, origin: { x: 0, y: 0.6 }, colors }), 350);
      window.setTimeout(() => void confetti({ particleCount: 90, angle: 120, spread: 60, origin: { x: 1, y: 0.6 }, colors }), 550);
    }
  }, [iWon, store.soundOn]);

  useEffect(() => {
    if (bidStage === "sealed") playSfx("seal", store.soundOn);
  }, [bidStage, store.soundOn]);

  const stageText = useMemo(() => {
    if (bidStage === "encrypting") return STAGE_LABEL.encrypting;
    if (bidStage === "signing") return STAGE_LABEL.signing;
    if (bidStage === "broadcasting") return STAGE_LABEL.broadcasting;
    return "";
  }, [bidStage]);

  if (!auction) {
    return (
      <main className="relative z-10 mx-auto max-w-3xl px-4 pb-20 pt-16 text-center">
        <Vault size={44} className="mx-auto text-[var(--color-faint)]" />
        <h1 className="mt-4 font-[family-name:var(--font-display)] text-3xl font-bold">This lot is still loading — or doesn't exist.</h1>
        <button onClick={() => navigate({ name: "hall" })} className="btn-gold mt-6 rounded-full px-6 py-3">Back to the Auction Hall</button>
      </main>
    );
  }

  const ended = status === "awaiting-reveal" || status === "revealed" || status === "unsold";
  const canBid = !ended && !auction.myHasBid && hasPurse && Boolean(address);
  const myBid = myBids[auction.id];

  const setBoth = (v: number) => {
    const clamped = Math.max(1, Math.min(100000, Math.round(v) || 1));
    setAmount(clamped);
    setAmountText(String(clamped));
  };

  return (
    <main className="relative z-10 mx-auto max-w-6xl px-4 pb-20 pt-8 sm:px-6">
      <button onClick={() => navigate({ name: "hall" })} className="btn-ghost inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm">
        <ArrowLeft size={15} /> Auction Hall
      </button>

      <div className="mt-6 grid gap-5 lg:grid-cols-[1.25fr_1fr]">
        {/* ---- Lot hero ---- */}
        <section className="glass relative overflow-hidden p-6 sm:p-8">
          <div aria-hidden className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-violet-500/20 blur-3xl" />
          <div className="relative flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="font-mono text-xs uppercase tracking-widest text-[var(--color-faint)]">Lot #{auction.id} · seller {shortAddress(auction.seller)}</p>
              <h1 className="mt-2 font-[family-name:var(--font-display)] text-4xl font-bold leading-tight sm:text-5xl">{auction.lot}</h1>
            </div>
            <StatusChip status={status} />
          </div>

          <RelicArt imageId={auction.imageId} trait={auction.trait} className="relative mt-6 aspect-[16/10] w-full" />
          <div className="relative mt-8 flex flex-wrap items-center gap-8">
            <CountdownRing endTime={auction.endTime} createdAt={auction.createdAt} />
            <div className="min-w-52 flex-1 space-y-3 font-mono text-sm">
              <p className="flex items-center justify-between gap-4 rounded-xl bg-black/30 px-4 py-3">
                <span className="text-[var(--color-dim)]">price to pay (2nd bid)</span>
                {auction.finalized ? <span className="font-bold text-[#f5c451]">{formatChips(auction.winningBid ?? 0)} chips</span> : <CipherText length={14} className="text-emerald-300" />}
              </p>
              <p className="flex items-center justify-between gap-4 rounded-xl bg-black/30 px-4 py-3">
                <span className="text-[var(--color-dim)]">current leader</span>
                {auction.finalized && auction.winner ? <span className="font-bold text-[#f5c451]">{shortAddress(auction.winner)}</span> : <CipherText length={10} className="text-emerald-300" />}
              </p>
              <p className="flex items-center justify-between gap-4 rounded-xl bg-black/30 px-4 py-3">
                <span className="text-[var(--color-dim)]">hidden trait</span>
                {auction.finalized && auction.trait !== null
                  ? <span className="font-bold text-violet-300">{TRAITS[auction.trait]?.name}</span>
                  : <span className="text-violet-300">cursed? blessed? <CipherText length={6} className="text-emerald-300" /></span>}
              </p>
              <p className="flex items-center justify-between gap-4 rounded-xl bg-black/30 px-4 py-3">
                <span className="text-[var(--color-dim)]">sealed bids</span>
                <span className="font-bold">{auction.bidCount}{auction.supply > 1 ? ` · top ${auction.supply} mint the NFT` : ""}</span>
              </p>
              {auction.supply > 1 && (
                <p className="rounded-xl border border-violet-400/30 bg-violet-500/10 px-4 py-3 text-[13px] leading-relaxed text-violet-200">
                  <strong>Edition drop:</strong> {auction.supply} copies. The {auction.supply} highest sealed bids each mint this relic NFT
                  and all pay one clearing price — the first losing bid. Bid big without fear: you never pay your own number.
                  {auction.finalized ? ` ${auction.minted} minted at ${auction.winningBid} chips.` : ""}
                </p>
              )}
            </div>
          </div>

          <div className="relative mt-8">
            <h2 className="mb-3 flex items-center gap-2 text-sm font-bold uppercase tracking-widest text-[var(--color-dim)]">
              <Fingerprint size={16} className="text-violet-300" /> {auction.bidCount} sealed bid{auction.bidCount === 1 ? "" : "s"} — identities & amounts hidden
            </h2>
            <Silhouettes count={auction.bidCount} />
            <p className="mt-4 flex items-start gap-2 text-sm leading-relaxed text-[var(--color-dim)]">
              <ShieldCheck size={17} className="mt-0.5 shrink-0 text-emerald-300" />
              Vickrey rules: the winner pays the <strong className="text-white">second-highest</strong> bid
              (min. 500), never their own — so bid your true value. Ties go to the earlier bidder.
              A bid above your purse silently counts as 0. And every lot hides a trait —
              Cursed, Hollow, Blessed or Radiant — sealed by encrypted randomness at creation.
            </p>
          </div>
        </section>

        {/* ---- Action panel ---- */}
        <section className="glass relative overflow-hidden p-6 sm:p-8">
          <AnimatePresence mode="wait">
            {auction.finalized ? (
              <motion.div key="final" initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} className="relative text-center">
                {status === "unsold" ? (
                  <>
                    <Vault size={52} className="mx-auto text-[var(--color-faint)]" />
                    <h2 className="mt-4 font-[family-name:var(--font-display)] text-3xl font-bold">Unsold</h2>
                    <p className="mt-2 text-[var(--color-dim)]">No valid bids were sealed on this lot. The veil never had anything to hide.</p>
                  </>
                ) : (
                  <>
                    <motion.div initial={{ scale: 0.4, rotate: -14, opacity: 0 }} animate={{ scale: 1, rotate: 0, opacity: 1 }} transition={{ type: "spring", stiffness: 220, damping: 16 }}>
                      <Crown size={56} className="mx-auto text-[#f5c451] drop-shadow-[0_0_24px_rgba(245,196,81,0.55)]" />
                    </motion.div>
                    <p className="mt-4 text-xs font-bold uppercase tracking-[0.25em] text-[var(--color-faint)]">The seal is broken — winner</p>
                    <p className="mt-2 break-all font-mono text-lg font-bold text-[#f5c451]">
                      <Typewriter text={auction.winner ?? ""} />
                    </p>
                    {iWon && <span className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-[#f5c451] px-3.5 py-1.5 text-sm font-bold text-[#221806]"><Trophy size={15} /> Lot won — it's yours</span>}
                    <p className="mt-5 text-[var(--color-dim)]">Price paid — the second-highest bid</p>
                    <p className="font-[family-name:var(--font-display)] text-5xl font-bold">
                      <CountUp value={auction.winningBid ?? 0} /> <span className="text-xl text-[var(--color-dim)]">chips</span>
                    </p>
                    {auction.trait !== null && (
                      <motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 0.5, type: "spring", stiffness: 260, damping: 20 }}
                        className="mx-auto mt-5 max-w-sm rounded-2xl border border-violet-400/40 bg-violet-400/10 px-4 py-3.5">
                        <p className="text-xs font-bold uppercase tracking-[0.2em] text-violet-300">The lot's hidden trait</p>
                        <p className="mt-1 font-[family-name:var(--font-display)] text-2xl font-bold">{TRAITS[auction.trait]?.name}</p>
                        <p className="text-sm text-[var(--color-dim)]">{TRAITS[auction.trait]?.blurb} {TRAITS[auction.trait]?.effect}.</p>
                      </motion.div>
                    )}
                    <p className="mx-auto mt-4 max-w-sm text-sm leading-relaxed text-[var(--color-dim)]">
                      The winner's own bid was never revealed — and every losing bid stays encrypted forever.
                    </p>
                  </>
                )}
                {auction.myHasBid && status !== "unsold" && (
                  auction.myRefunded ? (
                    <p className="mt-6 inline-flex items-center gap-2 rounded-full border border-emerald-400/30 bg-emerald-400/10 px-4 py-2.5 font-semibold text-emerald-300">
                      <BadgeCheck size={17} /> Chips returned to your purse
                    </p>
                  ) : (
                    <button
                      onClick={() => { playSfx("coin", store.soundOn); void store.claimRefund(auction.id); }}
                      className="btn-gold mt-6 inline-flex items-center gap-2 rounded-full px-6 py-3.5"
                    >
                      <Coins size={18} /> {iWon ? "Reclaim bid − price" : "Claim my refund"}
                    </button>
                  )
                )}
              </motion.div>
            ) : ended ? (
              <motion.div key="reveal" initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }}>
                <h2 className="flex items-center gap-2.5 font-[family-name:var(--font-display)] text-2xl font-bold">
                  <LockOpen className="text-violet-300" /> Reveal ceremony
                </h2>
                <p className="mb-5 mt-2 text-sm leading-relaxed text-[var(--color-dim)]">
                  The deadline passed. Anyone can break the seal — the KMS decrypts only the
                  price (second-highest bid), the leader and the trait. The winner's own bid
                  stays secret, and the contract verifies the proof on-chain.
                </p>
                <RevealStepper stage={revealStage} closed={auction.closed} />
                <button
                  onClick={() => void store.runReveal(auction.id)}
                  disabled={revealStage !== "idle" && revealStage !== "done" || !address}
                  className="btn-gold mt-6 inline-flex w-full items-center justify-center gap-2 rounded-2xl px-5 py-4 text-base"
                >
                  {revealStage === "idle" || revealStage === "done" ? <><LockOpen size={19} /> Break the seal & reveal</> : <><Loader2 size={19} className="animate-spin" /> Revealing…</>}
                </button>
                {!address && <p className="mt-3 text-center text-sm text-[var(--color-dim)]">Connect a wallet to run the reveal.</p>}
              </motion.div>
            ) : auction.myHasBid || bidStage === "sealed" ? (
              <motion.div key="sealed" initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} className="relative text-center">
                <motion.div
                  initial={{ scale: 2.2, opacity: 0, rotate: -18 }} animate={{ scale: 1, opacity: 1, rotate: -8 }}
                  transition={{ type: "spring", stiffness: 300, damping: 18 }}
                  className="mx-auto grid h-28 w-28 place-items-center rounded-full border-4 border-[#f5c451]/70 bg-[#f5c451]/10 shadow-[0_0_50px_rgba(245,196,81,0.35)]"
                >
                  <Stamp size={44} className="text-[#f5c451]" />
                </motion.div>
                <h2 className="mt-6 font-[family-name:var(--font-display)] text-3xl font-bold">Your bid is sealed</h2>
                <p className="mx-auto mt-2 max-w-sm leading-relaxed text-[var(--color-dim)]">
                  On-chain it's pure ciphertext. Nobody — not rivals, not the seller, not us —
                  knows your number or whether you're leading.
                </p>
                <p className="mt-5 font-mono text-sm text-emerald-300"><CipherText length={22} /></p>
                {myBid === undefined ? (
                  <button onClick={() => { setScrambleKey((k) => k + 1); void store.revealMyBid(auction.id); }} className="btn-ghost mt-6 inline-flex items-center gap-2 rounded-full px-5 py-3">
                    <Eye size={17} /> Reveal my own bid (only I can)
                  </button>
                ) : (
                  <p className="mt-6 text-lg">
                    Your sealed bid:{" "}
                    <ScrambleText key={scrambleKey} text={`${formatChips(myBid)} chips`} active className="font-mono font-bold text-[#f5c451]" />
                  </p>
                )}
                <p className="mt-5 text-sm text-[var(--color-faint)]">Come back at the deadline for the reveal ceremony.</p>
              </motion.div>
            ) : (
              <motion.div key="bid" initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }}>
                <h2 className="flex items-center gap-2.5 font-[family-name:var(--font-display)] text-2xl font-bold">
                  <Lock className="text-[#f5c451]" /> Seal your bid
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-[var(--color-dim)]">
                  One bid per player, encrypted in your browser. Vickrey rules: if you win, you
                  pay the second-highest bid — so bid what the lot is truly worth to you. But
                  careful: its hidden trait might be a curse.
                </p>

                {address && auction.seller.toLowerCase() === address.toLowerCase() ? (
                  <div className="mt-6 rounded-2xl border border-[#f5c451]/30 bg-[#f5c451]/10 p-5 text-center">
                    <p className="font-[family-name:var(--font-display)] text-lg font-bold text-[#f5c451]">This is your lot</p>
                    <p className="mt-1 text-sm text-[var(--color-dim)]">You can't bid on it — but you earn 80% of its sale price in ETH at the reveal — the chips winners pay are burned. Watch the silhouettes fill up.</p>
                  </div>
                ) : !address ? (
                  <button onClick={() => void store.connect()} className="btn-gold mt-6 w-full rounded-2xl px-5 py-4">Connect wallet to bid</button>
                ) : !hasPurse ? (
                  <button onClick={() => void store.claimPurse()} className="btn-gold mt-6 inline-flex w-full items-center justify-center gap-2 rounded-2xl px-5 py-4">
                    <Coins size={19} /> First, claim your 1,000 chips
                  </button>
                ) : (
                  <>
                    <div className="mt-7 flex items-end justify-between gap-4">
                      <label htmlFor="bid-amount" className="text-sm font-semibold text-[var(--color-dim)]">Your bid (chips)</label>
                      <span className="text-xs text-[var(--color-faint)]">
                        {purseChips !== null ? `purse: ${formatChips(purseChips)}` : "purse: encrypted"}
                      </span>
                    </div>
                    <div className="mt-2 flex items-center gap-3">
                      <input
                        id="bid-amount" type="number" min={1} max={100000} value={amountText}
                        onChange={(e) => { setAmountText(e.target.value); setAmount(Math.max(1, Number(e.target.value) || 1)); }}
                        className="glass-soft w-32 px-4 py-3 font-mono text-xl font-bold outline-none focus:border-[#f5c451]/50"
                        aria-label="Bid amount in chips"
                      />
                      <div className="flex gap-1.5">
                        {[100, 250, 500].map((v) => (
                          <button key={v} onClick={() => setBoth(v)} className="btn-ghost rounded-full px-3 py-2 font-mono text-sm">{v}</button>
                        ))}
                        <button onClick={() => setBoth(maxBid)} className="btn-ghost rounded-full px-3 py-2 font-mono text-sm text-[#f5c451]">MAX</button>
                      </div>
                    </div>
                    <input
                      type="range" min={1} max={maxBid} value={Math.min(amount, maxBid)}
                      onChange={(e) => setBoth(Number(e.target.value))}
                      className="mt-5 w-full" aria-label="Bid amount slider"
                    />
                    <div className="mt-1.5 flex justify-between font-mono text-[11px] text-[var(--color-faint)]">
                      <span>1</span><span>{formatChips(maxBid)}{purseChips === null ? " (decrypt purse for exact max)" : ""}</span>
                    </div>
                    {purseChips !== null && amount > purseChips && (
                      <p className="mt-3 rounded-xl border border-amber-400/30 bg-amber-400/10 px-3.5 py-2.5 text-sm text-amber-200">
                        Above your purse — the contract will silently count this as 0. Lower it to compete.
                      </p>
                    )}
                    <button
                      onClick={() => void store.placeBid(auction.id, amount)}
                      disabled={!canBid || bidStage !== "idle"}
                      className="btn-gold mt-6 inline-flex w-full items-center justify-center gap-2 rounded-2xl px-5 py-4 text-base"
                      aria-live="polite"
                    >
                      {bidStage === "idle" ? (
                        <><Lock size={19} /> Seal & submit {formatChips(amount)} chips</>
                      ) : bidStage === "encrypting" ? (
                        <><Radio size={19} className="pulse-soft" /> <ScrambleText text={stageText} active /></>
                      ) : (
                        <><Loader2 size={19} className="animate-spin" /> {stageText}</>
                      )}
                    </button>
                    <p className="mt-3.5 text-center text-xs leading-relaxed text-[var(--color-faint)]">
                      Encrypted locally with Zama FHE · only a ciphertext handle + proof go on-chain
                    </p>
                  </>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </section>
      </div>
    </main>
  );
}
