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
interface DemoAuction extends Auction { bids: SealedBid[]; hiddenTrait: number }

let seq = 0;
let purse = 1000;
let hasPurse = false;
let lotsWonCount = 0;
let auctions: DemoAuction[] = [];
let seeded = false;

const now = () => Math.floor(Date.now() / 1000);
const delay = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

function seed(): void {
  if (seeded) return;
  seeded = true;
  const t = now();
  const mk = (id: number, lot: string, endsIn: number, botBids: number[]): DemoAuction => ({
    id, lot, seller: BOTS[id % BOTS.length]!, endTime: t + endsIn, createdAt: t - Math.min(120, endsIn),
    closed: false, finalized: false, bidCount: botBids.length, winner: null, winningBid: null, trait: null,
    hiddenTrait: Math.floor(Math.random() * 4),
    myHasBid: false, myRefunded: false,
    bids: botBids.map((amount, i) => ({ bidder: BOTS[(id + i) % BOTS.length]!, amount, seq: seq++ })),
  });
  auctions = [
    mk(0, "Cursed Crown", 5 * 60, [180, 240, 310]),
    mk(1, "Whispering Key", 14 * 60, [95, 150]),
    mk(2, "Moonlit Relic", 58 * 60, [420, 385, 460, 290]),
    mk(3, "Dragon's Ledger", 23 * 3600, [610]),
    mk(4, "Veil of Echoes", 90, [120, 175, 140, 205, 160]),
  ];
}

function pub(a: DemoAuction): Auction {
  const { bids: _bids, hiddenTrait: _trait, ...rest } = a;
  return { ...rest, bidCount: a.bids.length };
}

export const demo = {
  reset(): void {
    seeded = false; seq = 0; purse = 1000; hasPurse = false; lotsWonCount = 0; auctions = [];
    seed();
  },
  list(): Auction[] { seed(); return auctions.map(pub).sort((a, b) => b.id - a.id); },
  purseState(): { hasPurse: boolean; lotsWon: number } { seed(); return { hasPurse, lotsWon: lotsWonCount }; },
  async claimPurse(): Promise<void> { await delay(700); if (hasPurse) throw new Error("AlreadyHasPurse"); hasPurse = true; purse = 1000; },
  async decryptPurse(): Promise<number> { await delay(900); return purse; },
  async createAuction(lot: string, durationSeconds: number): Promise<number> {
    await delay(800);
    if (!lot.trim()) throw new Error("EmptyLot");
    const id = auctions.length;
    const t = now();
    auctions.push({
      id, lot: lot.trim(), seller: DEMO_ME, endTime: t + durationSeconds, createdAt: t,
      closed: false, finalized: false, bidCount: 0, winner: null, winningBid: null, trait: null,
      hiddenTrait: Math.floor(Math.random() * 4),
      myHasBid: false, myRefunded: false, bids: [],
    });
    // A couple of sealed rival bids drift in so the lot feels alive.
    window.setTimeout(() => {
      const a = auctions.find((x) => x.id === id);
      if (a && !a.finalized && a.endTime > now()) {
        a.bids.push({ bidder: BOTS[id % BOTS.length]!, amount: 80 + Math.floor(Math.random() * 260), seq: seq++ });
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
    if (a.myHasBid) throw new Error("AlreadyBid");
    // Contract semantics: a bid above the purse silently counts as 0.
    const effective = amount > purse ? 0 : amount;
    purse -= effective;
    a.bids.push({ bidder: DEMO_ME, amount: effective, seq: seq++ });
    a.myHasBid = true;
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
    const top = valid[0];
    const second = valid[1];
    a.finalized = true;
    a.trait = a.hiddenTrait;
    a.winner = top ? top.bidder : null;
    // Vickrey: winner pays the second-highest bid, floored at the 25-chip
    // reserve, capped at their own bid. Their own bid is never revealed.
    a.winningBid = top ? Math.min(top.amount, Math.max(second?.amount ?? 0, 25)) : 0;
    if (top?.bidder === DEMO_ME) {
      lotsWonCount += 1;
      // Trait settles into the winner's purse.
      if (a.trait === 0) purse = Math.max(0, purse - 50);
      if (a.trait === 2) purse += 100;
      if (a.trait === 3) purse += 250;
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
    const back = a.winner === DEMO_ME ? mine.amount - (a.winningBid ?? 0) : mine.amount;
    purse += back;
    a.myRefunded = true;
    return back;
  },
};
