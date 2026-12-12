import { useEffect, useState } from "react";
import { motion } from "motion/react";
import { Coins, Eye, Flame, Lock, LockOpen, Trophy, Wallet } from "lucide-react";
import { useStore } from "../store/useStore";
import { auctionStatus, formatChips, shortAddress } from "../lib/format";
import { CipherText, CountUp, ScrambleText } from "../components/effects/Effects";
import { StatusChip } from "../components/ui/Ui";
import { RelicArt } from "../components/auction/RelicArt";
import { RELICS, TRAITS } from "../lib/format";
import { fetchMyNFTs, type OwnedNFT } from "../lib/contract";
import { BuyChips } from "../components/auction/BuyChips";

export function Vault() {
  const store = useStore();
  const { address, demoMode, hasPurse, purseChips, purseHandle, lotsWon, auctions, myBids, navigate } = store;
  const [revealing, setRevealing] = useState(false);
  const [scrambleKey, setScrambleKey] = useState(0);
  const myAuctions = auctions.filter((a) => a.myHasBid);
  const myCollection = auctions.filter((a) => a.finalized && address && a.winner?.toLowerCase() === address.toLowerCase());
  const collectedIds = new Set(myCollection.map((a) => a.imageId));
  const [nfts, setNfts] = useState<OwnedNFT[]>([]);
  useEffect(() => {
    if (!demoMode && address) void fetchMyNFTs(address).then(setNfts).catch(() => setNfts([]));
  }, [demoMode, address, auctions.length]);

  const reveal = async () => {
    setRevealing(true);
    setScrambleKey((k) => k + 1);
    await store.revealPurse();
    setRevealing(false);
  };

  if (!address) {
    return (
      <main className="relative z-10 mx-auto max-w-3xl px-4 pb-20 pt-16 text-center">
        <Wallet size={44} className="mx-auto text-[var(--color-faint)]" />
        <h1 className="mt-4 font-[family-name:var(--font-display)] text-3xl font-bold">Your vault is wallet-gated</h1>
        <p className="mx-auto mt-2 max-w-md text-[var(--color-dim)]">Connect to see your encrypted purse, your sealed bids and the lots you've won.</p>
        <button onClick={() => void store.connect()} className="btn-gold mt-6 rounded-full px-6 py-3">Connect wallet</button>
      </main>
    );
  }

  return (
    <main className="relative z-10 mx-auto max-w-6xl px-4 pb-20 pt-10 sm:px-6">
      <h1 className="font-[family-name:var(--font-display)] text-4xl font-bold sm:text-5xl">My Vault</h1>
      <p className="mt-2 font-mono text-sm text-[var(--color-dim)]">
        {demoMode ? "demo player" : shortAddress(address)} · everything here is encrypted until you decrypt it
      </p>

      <div className="mt-8 grid gap-5 lg:grid-cols-[1.2fr_1fr]">
        <section className="glass relative overflow-hidden p-6 sm:p-8" aria-label="Encrypted purse">
          <div aria-hidden className="pointer-events-none absolute -left-20 -top-20 h-64 w-64 rounded-full bg-[#f5c451]/15 blur-3xl" />
          <div className="relative flex items-center justify-between gap-4">
            <h2 className="flex items-center gap-2.5 font-[family-name:var(--font-display)] text-xl font-bold">
              <Coins className="text-[#f5c451]" /> Chip purse
            </h2>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/25 bg-emerald-400/10 px-3 py-1 text-xs font-bold text-emerald-300">
              {purseChips === null ? <Lock size={12} /> : <LockOpen size={12} />}
              {purseChips === null ? "ENCRYPTED" : "DECRYPTED FOR YOU"}
            </span>
          </div>

          {!hasPurse ? (
            <div className="relative mt-8 text-center">
              <p className="text-[var(--color-dim)]">No purse yet. Claim 1,000 chips — they'll exist only as ciphertext.</p>
              <button onClick={() => void store.claimPurse()} className="btn-gold mt-5 inline-flex items-center gap-2 rounded-full px-6 py-3.5">
                <Coins size={18} /> Claim 1,000 chips
              </button>
            </div>
          ) : purseChips === null ? (
            <div className="relative mt-8 text-center">
              <p className="font-mono text-3xl font-bold tracking-wider text-emerald-300 sm:text-4xl">
                <CipherText length={14} />
              </p>
              <p className="mt-3 break-all font-mono text-xs text-[var(--color-faint)]">
                handle {purseHandle ? `${purseHandle.slice(0, 18)}…` : demoMode ? "0xdemo…sealed" : "—"}
              </p>
              <button onClick={() => void reveal()} disabled={revealing} className="btn-gold mt-6 inline-flex items-center gap-2 rounded-full px-6 py-3.5">
                <Eye size={18} /> {revealing ? "Decrypting with your signature…" : "Reveal my chips"}
              </button>
              <p className="mx-auto mt-3 max-w-sm text-xs leading-relaxed text-[var(--color-faint)]">
                One EIP-712 signature per session. The permit is cached — you won't sign on every click.
              </p>
            </div>
          ) : (
            <div className="relative mt-8 text-center">
              <motion.p key={scrambleKey} initial={{ scale: 0.92, opacity: 0.4 }} animate={{ scale: 1, opacity: 1 }} className="font-[family-name:var(--font-display)] text-6xl font-bold">
                <ScrambleText text={formatChips(purseChips)} active className="gold-text" />
              </motion.p>
              <p className="mt-2 text-[var(--color-dim)]">
                chips · <CountUp value={purseChips} /> counted up, visible only to you
              </p>
              <button onClick={() => useStore.setState({ purseChips: null })} className="btn-ghost mt-5 inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-sm">
                <Lock size={15} /> Re-seal my purse
              </button>
            </div>
          )}
        </section>

        <section className="glass p-6 sm:p-8" aria-label="Lots won">
          <h2 className="flex items-center gap-2.5 font-[family-name:var(--font-display)] text-xl font-bold">
            <Trophy className="text-[#f5c451]" /> Lots won
          </h2>
          <p className="mt-6 font-[family-name:var(--font-display)] text-6xl font-bold"><CountUp value={lotsWon} /></p>
          <p className="mt-2 text-[var(--color-dim)]">
            {lotsWon === 0 ? "No trophies yet. The next reveal could be yours." : "Sealed, won, and revealed — congratulations."}
          </p>
          <button onClick={() => navigate({ name: "hall" })} className="btn-ghost mt-6 rounded-full px-5 py-2.5 text-sm">Browse live lots</button>
        </section>
      </div>

      {hasPurse && <div className="mt-5"><BuyChips /></div>}

      <section className="mt-10" aria-label="My relic collection">
        <h2 className="font-[family-name:var(--font-display)] text-2xl font-bold">
          Relic collection <span className="text-base font-normal text-[var(--color-faint)]">{collectedIds.size} / {RELICS.length} pieces</span>
        </h2>
        {!demoMode && nfts.length > 0 ? (
          <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
            {nfts.map((n) => (
              <button key={n.tokenId} onClick={() => navigate({ name: "auction", id: n.auctionId })} className="text-left">
                <RelicArt imageId={n.imageId} trait={n.trait} className="aspect-square w-full" />
                <p className="mt-2 font-[family-name:var(--font-display)] font-bold">{RELICS[n.imageId]}</p>
                <p className="font-mono text-xs text-[var(--color-faint)]">NFT #{n.tokenId} · {TRAITS[n.trait]?.name} · lot #{n.auctionId}</p>
              </button>
            ))}
          </div>
        ) : myCollection.length === 0 ? (
          <div className="glass mt-4 p-10 text-center text-[var(--color-dim)]">
            No relics yet. Win a lot or an edition drop and the minted NFT — aura and all — lives here. Collect all {RELICS.length}.
          </div>
        ) : (
          <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
            {myCollection.map((a) => (
              <button key={a.id} onClick={() => navigate({ name: "auction", id: a.id })} className="text-left">
                <RelicArt imageId={a.imageId} trait={a.trait} className="aspect-square w-full" />
                <p className="mt-2 font-[family-name:var(--font-display)] font-bold">{a.lot}</p>
                <p className="font-mono text-xs text-[var(--color-faint)]">paid {a.winningBid} chips</p>
              </button>
            ))}
          </div>
        )}
      </section>

      <section className="mt-10" aria-label="My sealed bids">
        <h2 className="font-[family-name:var(--font-display)] text-2xl font-bold">My sealed bids</h2>
        {myAuctions.length === 0 ? (
          <div className="glass mt-4 p-10 text-center text-[var(--color-dim)]">
            No bids sealed yet. <button className="font-bold text-[#f5c451] underline-offset-4 hover:underline" onClick={() => navigate({ name: "hall" })}>Find a lot →</button>
          </div>
        ) : (
          <ul className="mt-4 space-y-3">
            {myAuctions.map((a) => (
              <li key={a.id} className="glass flex flex-wrap items-center gap-4 px-5 py-4">
                <button onClick={() => navigate({ name: "auction", id: a.id })} className="font-[family-name:var(--font-display)] text-lg font-bold hover:text-[#f5c451]">
                  {a.lot}
                </button>
                <StatusChip status={auctionStatus(a)} />
                <span className="ml-auto font-mono text-sm">
                  {myBids[a.id] !== undefined ? (
                    <span className="font-bold text-[#f5c451]">my bid: {formatChips(myBids[a.id]!)} chips</span>
                  ) : (
                    <CipherText length={10} className="text-emerald-300" />
                  )}
                </span>
                {myBids[a.id] === undefined && (
                  <button onClick={() => void store.revealMyBid(a.id)} className="btn-ghost inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs">
                    <Eye size={13} /> Reveal mine
                  </button>
                )}
                {a.finalized && a.winner?.toLowerCase() === address.toLowerCase() && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#f5c451] px-3 py-1 text-xs font-bold text-[#221806]"><Trophy size={12} /> WON</span>
                )}
                {a.finalized && !a.myRefunded && a.winner && (
                  <button onClick={() => void store.claimRefund(a.id)} className="btn-gold inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs">
                    <Coins size={13} /> Refund
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
