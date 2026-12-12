import { ethers } from "ethers";
import { CONTRACT_ADDRESS, DARK_AUCTION_HOUSE_ABI, SEPOLIA_RPC, isContractConfigured } from "./abi";
import { browserProvider } from "./wallet";
import type { Auction } from "./types";

type Tx = Promise<ethers.ContractTransactionResponse>;
export interface DarkAuctionContract {
  getAuction(id: number): Promise<unknown[]>;
  hasBid(id: number, who: string): Promise<boolean>;
  refunded(id: number, who: string): Promise<boolean>;
  auctionCount(): Promise<bigint>;
  hasPurse(who: string): Promise<boolean>;
  purseOf(who: string): Promise<string>;
  lotsWon(who: string): Promise<bigint>;
  myBid(id: number, who: string): Promise<string>;
  revealHandles(id: number): Promise<unknown[]>;
  claimPurse(overrides?: { gasLimit: bigint }): Tx;
  createAuction(lot: string, duration: bigint, overrides?: { gasLimit: bigint }): Tx;
  bid(id: number, handle: string, proof: string, overrides?: { gasLimit: bigint }): Tx;
  closeAuction(id: number, overrides?: { gasLimit: bigint }): Tx;
  finalizeAuction(id: number, clear: string, proof: string, overrides?: { gasLimit: bigint }): Tx;
  claimRefund(id: number, overrides?: { gasLimit: bigint }): Tx;
}

export function readContract(): DarkAuctionContract {
  if (!isContractConfigured) throw new Error("VITE_CONTRACT_ADDRESS is not set — running in Demo mode.");
  return new ethers.Contract(CONTRACT_ADDRESS, DARK_AUCTION_HOUSE_ABI as unknown as ethers.InterfaceAbi, new ethers.JsonRpcProvider(SEPOLIA_RPC)) as unknown as DarkAuctionContract;
}

export async function writeContract(): Promise<DarkAuctionContract> {
  if (!isContractConfigured) throw new Error("VITE_CONTRACT_ADDRESS is not set — running in Demo mode.");
  const signer = await browserProvider().getSigner();
  return new ethers.Contract(CONTRACT_ADDRESS, DARK_AUCTION_HOUSE_ABI as unknown as ethers.InterfaceAbi, signer) as unknown as DarkAuctionContract;
}

async function fetchOne(c: DarkAuctionContract, id: number, me: string | null): Promise<Auction | null> {
  try {
    const r = (await c.getAuction(id)) as unknown[];
    const [lot, seller, endTime, closed, finalized, bidCount, winner, winningBid, trait] = r;
    let myHasBid = false;
    let myRefunded = false;
    if (me) {
      [myHasBid, myRefunded] = await Promise.all([
        c.hasBid(id, me),
        c.refunded(id, me),
      ]);
    }
    const end = Number(endTime);
    return {
      id,
      lot: String(lot),
      seller: String(seller),
      endTime: end,
      closed: Boolean(closed),
      finalized: Boolean(finalized),
      bidCount: Number(bidCount),
      winner: finalized ? String(winner) : null,
      winningBid: finalized ? Number(winningBid) : null,
      trait: finalized && Number(trait) !== 255 ? Number(trait) : null,
      myHasBid,
      myRefunded,
      createdAt: end - 3600,
    };
  } catch {
    return null;
  }
}

/**
 * Auction ids may start at 0 or 1 depending on the deployment; probe both
 * ranges and keep whichever resolves. Bounded to the newest 60 auctions.
 */
export async function fetchAuctions(me: string | null): Promise<Auction[]> {
  const c = readContract();
  const count = Number(await c.auctionCount());
  if (count === 0) return [];
  const probe = await fetchOne(c, 0, me);
  const start = probe ? 0 : 1;
  const ids: number[] = [];
  for (let i = start; i < start + count; i++) ids.push(i);
  const recent = ids.slice(-60);
  const rows = await Promise.all(recent.map((id) => (id === 0 && probe ? Promise.resolve(probe) : fetchOne(c, id, me))));
  return rows.filter((r): r is Auction => r !== null).sort((a, b) => b.id - a.id);
}

export async function fetchPurseState(me: string): Promise<{ hasPurse: boolean; handle: string | null; lotsWon: number }> {
  const c = readContract();
  const hasPurse = await c.hasPurse(me);
  const [handle, lotsWon] = await Promise.all([
    hasPurse ? c.purseOf(me) : Promise.resolve(null),
    c.lotsWon(me).catch(() => 0n),
  ]);
  return { hasPurse, handle, lotsWon: Number(lotsWon) };
}

export async function fetchMyBidHandle(id: number, me: string): Promise<string> {
  const c = readContract();
  return c.myBid(id, me);
}

async function send(fn: (c: DarkAuctionContract) => Promise<ethers.ContractTransactionResponse>): Promise<string> {
  const c = await writeContract();
  const tx = await fn(c);
  await tx.wait();
  return tx.hash;
}

// FHE operations (ACL grants, ciphertext arithmetic) cost far more gas than
// ethers' estimator predicts — it underestimates and the tx runs out of gas
// inside the ACL contract (verified on Sepolia). Explicit limits fix it;
// unused gas is refunded.
const GAS = { claim: 1_000_000n, create: 2_500_000n, bid: 4_000_000n, close: 3_000_000n, finalize: 1_500_000n, refund: 1_500_000n };
export const txClaimPurse = () => send((c) => c.claimPurse({ gasLimit: GAS.claim }));
export const txCreateAuction = (lot: string, durationSeconds: number) =>
  send((c) => c.createAuction(lot, BigInt(durationSeconds), { gasLimit: GAS.create }));
export const txBid = (id: number, handle: string, inputProof: string) =>
  send((c) => c.bid(id, handle, inputProof, { gasLimit: GAS.bid }));
export const txClose = (id: number) => send((c) => c.closeAuction(id, { gasLimit: GAS.close }));
export const txFinalize = (id: number, abiEncodedClear: string, proof: string) =>
  send((c) => c.finalizeAuction(id, abiEncodedClear, proof, { gasLimit: GAS.finalize }));
export const txRefund = (id: number) => send((c) => c.claimRefund(id, { gasLimit: GAS.refund }));

export async function fetchRevealHandles(id: number): Promise<{ price: string; leader: string; trait: string }> {
  const c = readContract();
  const r = (await c.revealHandles(id)) as unknown[];
  // ORDER MATTERS: [price, leader, trait]
  return { price: String(r[0]), leader: String(r[1]), trait: String(r[2]) };
}
