/**
 * Demo engine — a local, faithful simulation of DarkAuctionHouse semantics
 * for recording the demo video and for trying the game before the contract
 * address is configured. Other players' bid amounts live ONLY in this
 * module's closure: they are never put in the store, never rendered, and
 * never logged. The UI sees exactly what it would see on-chain: counts,
 * countdowns, and — after finalize — the winner and winning price.
 */
import type { Auction } from "./types";

export const DEMO_ME = "0xDEMO00000000000000000000000000000000B1D";
const BOTS = [
  "0x7a3f00000000000000000000000000000000c41e",
  "0x91be00000000000000000000000000000000a207",
  "0x3d88000000000000000000000000000000005f19",
  "0xb512000000000000000000000000000000009d63",
  "0x6e04000000000000000000000000000000002a8b",
  "0xf209000000000000000000000000000000007c55",
];

interface SealedBid { bidder: string; amount: number; seq: number }
interface DemoAuction extends Auction { bids: SealedBid[]; hiddenTrait: number; winners: string[] }

let seq = 0;
let purse = 1000;
let hasPurse = false;
let lotsWonCount = 0;
let dailyStreak = 0;
let dailyClaimedDay = -1;
let auctions: DemoAuction[] = [];
let seeded = false;

const now = () => Math.floor(Date.now() / 1000);
const delay = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

function seed(): void {
  if (seeded) return;
  seeded = true;
  const t = now();
  const mk = (id: number, lot: string, endsIn: number, botBids: number[], imageId: number): DemoAuction => ({
    id, lot, imageId, seller: BOTS[id % BOTS.length]!, endTime: t + endsIn, createdAt: t - Math.min(120, endsIn),
    closed: false, finalized: false, bidCount: botBids.length, winner: null, winningBid: null, trait: null,
    hiddenTrait: Math.floor(Math.random() * 4), supply: 1, minted: 0, winners: [],
    myHasBid: false, myRefunded: false,
    bids: botBids.map((amount, i) => ({ bidder: BOTS[(id + i) % BOTS.length]!, amount, seq: seq++ })),
  });
  auctions = [
    mk(0, "Cursed Crown", 5 * 60, [1800, 2400, 3100], 0),
    mk(1, "Whispering Key", 14 * 60, [950, 1500], 1),
    mk(2, "Moonlit Relic", 58 * 60, [4200, 3850, 4600, 2900], 2),
    mk(3, "Dragon's Ledger", 23 * 3600, [6100], 3),
    mk(4, "Veil of Echoes", 90, [1200, 1750, 1400, 2050, 1600], 4),
    { ...mk(5, "Black Diamond — Edition of 10", 8 * 60, [900, 1400, 2100, 1750, 2600, 3200, 1300, 2400, 1900, 2850, 1600, 2250], 22), supply: 10 },
  ];
}

function pub(a: DemoAuction): Auction {
  const { bids: _bids, hiddenTrait: _trait, winners: _w, ...rest } = a;
  return { ...rest, bidCount: a.bids.length };
}

export const demo = {
  reset(): void {
    seeded = false; seq = 0; purse = 1000; hasPurse = false; lotsWonCount = 0; auctions = []; dailyStreak = 0; dailyClaimedDay = -1;
    seed();
  },
  list(): Auction[] { seed(); return auctions.map(pub).sort((a, b) => b.id - a.id); },
  purseState(): { hasPurse: boolean; lotsWon: number; daily: { streak: number; bonusPct: number } } {
    seed();
    const today = Math.floor(Date.now() / 86400000);
    const effective = dailyClaimedDay === today ? dailyStreak : dailyClaimedDay === today - 1 ? dailyStreak + 1 : 1;
    return { hasPurse, lotsWon: lotsWonCount, daily: { streak: dailyClaimedDay >= today - 1 ? dailyStreak : 0, bonusPct: Math.min((effective - 1) * 10, 50) } };
  },
  async buyChips(ethAmount: number): Promise<{ chips: number; streak: number }> {
    await delay(800);
    if (!hasPurse) throw new Error("NoPurse");
    if (ethAmount < 0.0005) throw new Error("BuyTooSmall");
    const today = Math.floor(Date.now() / 86400000);
    if (dailyClaimedDay !== today) {
      dailyStreak = dailyClaimedDay === today - 1 ? dailyStreak + 1 : 1;
      dailyClaimedDay = today;
    }
    const bonusPct = Math.min((dailyStreak - 1) * 10, 50);
    const chips = Math.floor(ethAmount * 6_000_000 * (100 + bonusPct) / 100);
    purse += chips;
    return { chips, streak: dailyStreak };
  },
  async claimPurse(): Promise<void> { await delay(700); if (hasPurse) throw new Error("AlreadyHasPurse"); hasPurse = true; purse = 1000; },
  async decryptPurse(): Promise<number> { await delay(900); return purse; },
  async createAuction(lot: string, durationSeconds: number, imageId = 0, supply = 1): Promise<number> {
    await delay(800);
    if (!lot.trim()) throw new Error("EmptyLot");
    const id = auctions.length;
    const t = now();
    auctions.push({
      id, lot: lot.trim(), imageId, seller: DEMO_ME, endTime: t + durationSeconds, createdAt: t,
      closed: false, finalized: false, bidCount: 0, winner: null, winningBid: null, trait: null,
      hiddenTrait: Math.floor(Math.random() * 4), supply, minted: 0, winners: [],
      myHasBid: false, myRefunded: false, bids: [],
    });
    // A couple of sealed rival bids drift in so the lot feels alive.
    window.setTimeout(() => {
      const a = auctions.find((x) => x.id === id);
      if (a && !a.finalized && a.endTime > now()) {
        a.bids.push({ bidder: BOTS[id % BOTS.length]!, amount: 800 + Math.floor(Math.random() * 2600), seq: seq++ });
        window.dispatchEvent(new CustomEvent("veilbid:demo-refresh"));
      }
    }, 6000);
    return id;
  },
  async bid(id: number, amount: number): Promise<void> {
    await delay(500);
    const a = auctions.find((x) => x.id === id);
    if (!a) throw new Error("AuctionNotFound");
    if (!hasPurse) throw new Error("NoPurse");
    if (a.endTime <= now()) throw new Error("AuctionEnded");
    if (a.seller === DEMO_ME) throw new Error("SellerCannotBid");
    if (a.myHasBid) throw new Error("AlreadyBid");
    // Contract semantics: a bid above the purse silently counts as 0.
    const effective = amount > purse ? 0 : amount;
    purse -= effective;
    a.bids.push({ bidder: DEMO_ME, amount: effective, seq: seq++ });
    a.myHasBid = true;
    if (a.endTime - now() < 60) a.endTime = now() + 60; // anti-snipe
  },
  async myBidAmount(id: number): Promise<number | null> {
    await delay(800);
    const a = auctions.find((x) => x.id === id);
    const mine = a?.bids.find((b) => b.bidder === DEMO_ME);
    return mine ? mine.amount : null;
  },
  async close(id: number): Promise<void> {
    await delay(800);
    const a = auctions.find((x) => x.id === id);
    if (!a) throw new Error("AuctionNotFound");
    if (a.endTime > now()) throw new Error("AuctionStillRunning");
    if (a.closed) throw new Error("AlreadyClosed");
    a.closed = true;
  },
  async finalize(id: number): Promise<{ winner: string | null; winningBid: number; trait: number }> {
    await delay(1400); // KMS public decryption round-trip
    const a = auctions.find((x) => x.id === id);
    if (!a) throw new Error("AuctionNotFound");
    if (!a.closed) throw new Error("NotClosed");
    if (a.finalized) throw new Error("AlreadyFinalized");
    const valid = a.bids.filter((b) => b.amount > 0).sort((x, y) => y.amount - x.amount || x.seq - y.seq);
    a.finalized = true;
    a.trait = a.hiddenTrait;
    if (a.supply > 1) {
      // Edition drop: top-supply mint, everyone pays the clearing price
      // (first losing bid, floored at reserve, capped at lowest winner).
      const winners = valid.slice(0, a.supply);
      const firstLosing = valid[a.supply]?.amount ?? 0;
      const clearing = winners.length
        ? Math.min(winners[winners.length - 1]!.amount, Math.max(firstLosing, 500))
        : 0;
      a.winners = winners.map((w) => w.bidder);
      a.minted = winners.length;
      a.winner = winners[0]?.bidder ?? null;
      a.winningBid = clearing;
      // chips burned; creator paid 80% in ETH (on-chain)
      if (a.winners.includes(DEMO_ME)) {
        lotsWonCount += 1;
        if (a.trait === 0) purse = Math.max(0, purse - 1000);
        if (a.trait === 2) purse += 2000;
        if (a.trait === 3) purse += 5000;
      }
      return { winner: a.winner, winningBid: clearing, trait: a.trait };
    }
    const top = valid[0];
    const second = valid[1];
    a.winner = top ? top.bidder : null;
    a.winners = top ? [top.bidder] : [];
    a.minted = top ? 1 : 0;
    // Vickrey: winner pays the second-highest bid, floored at the 500-chip
    // reserve, capped at their own bid. Their own bid is never revealed.
    a.winningBid = top ? Math.min(top.amount, Math.max(second?.amount ?? 0, 500)) : 0;
    // chips burned; creator paid 80% in ETH (on-chain)
    if (top?.bidder === DEMO_ME) {
      lotsWonCount += 1;
      if (a.trait === 0) purse = Math.max(0, purse - 1000);
      if (a.trait === 2) purse += 2000;
      if (a.trait === 3) purse += 5000;
    }
    return { winner: a.winner, winningBid: a.winningBid, trait: a.trait };
  },
  async refund(id: number): Promise<number> {
    await delay(800);
    const a = auctions.find((x) => x.id === id);
    if (!a) throw new Error("AuctionNotFound");
    if (!a.finalized) throw new Error("NotFinalized");
    if (a.myRefunded) throw new Error("AlreadyRefunded");
    const mine = a.bids.find((b) => b.bidder === DEMO_ME);
    if (!mine) throw new Error("NoBidToRefund");
    const back = a.winners.includes(DEMO_ME) ? mine.amount - (a.winningBid ?? 0) : mine.amount;
    purse += back;
    a.myRefunded = true;
    return back;
  },
};
