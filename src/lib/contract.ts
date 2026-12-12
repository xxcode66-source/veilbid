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
  buyChips(overrides?: { gasLimit: bigint; value: bigint }): Tx;
  purchaseInfo(who: string): Promise<unknown[]>;
  createAuction(lot: string, duration: bigint, imageId: number, overrides?: { gasLimit: bigint }): Tx;
  createEdition(lot: string, duration: bigint, imageId: number, supply: number, overrides?: { gasLimit: bigint }): Tx;
  editionRevealHandles(id: number): Promise<unknown[]>;
  finalizeEdition(id: number, clear: string, proof: string, overrides?: { gasLimit: bigint }): Tx;
  nftCount(): Promise<bigint>;
  getNFT(tokenId: number): Promise<unknown[]>;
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
    const [lot, seller, endTime, closed, finalized, bidCount, winner, winningBid, trait, imageId, supply, minted] = r;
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
      imageId: Number(imageId ?? 0),
      supply: Number(supply ?? 1),
      minted: Number(minted ?? 0),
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

export interface DailyState { streak: number; bonusPct: number }
export async function fetchPurseState(me: string): Promise<{ hasPurse: boolean; handle: string | null; lotsWon: number; daily: DailyState }> {
  const c = readContract();
  const hasPurse = await c.hasPurse(me);
  const [handle, lotsWon, dailyRaw] = await Promise.all([
    hasPurse ? c.purseOf(me) : Promise.resolve(null),
    c.lotsWon(me).catch(() => 0n),
    c.purchaseInfo(me).catch(() => [0n, 0n] as unknown[]),
  ]);
  const d = dailyRaw as unknown[];
  return { hasPurse, handle, lotsWon: Number(lotsWon), daily: { streak: Number(d[0] ?? 0), bonusPct: Number(d[1] ?? 0) } };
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
export const txCreateAuction = (lot: string, durationSeconds: number, imageId: number) =>
  send((c) => c.createAuction(lot, BigInt(durationSeconds), imageId, { gasLimit: GAS.create }));
export const CHIPS_PER_ETH = 6_000_000;
export const txBuyChips = (ethAmount: string) =>
  send((c) => c.buyChips({ gasLimit: GAS.claim, value: ethers.parseEther(ethAmount) }));
export const txCreateEdition = (lot: string, durationSeconds: number, imageId: number, supply: number) =>
  send((c) => c.createEdition(lot, BigInt(durationSeconds), imageId, supply, { gasLimit: GAS.create }));
export const txFinalizeEdition = (id: number, clear: string, proof: string) =>
  send((c) => c.finalizeEdition(id, clear, proof, { gasLimit: 4_000_000n }));
export async function fetchEditionHandles(id: number): Promise<string[]> {
  const c = readContract();
  const r = (await c.editionRevealHandles(id)) as unknown[];
  return (r[0] as unknown[]).map(String);
}
export interface OwnedNFT { tokenId: number; imageId: number; trait: number; auctionId: number }
export async function fetchMyNFTs(me: string): Promise<OwnedNFT[]> {
  const c = readContract();
  const count = Number(await c.nftCount());
  const ids = Array.from({ length: Math.min(count, 200) }, (_, i) => count - 1 - i);
  const rows = await Promise.all(ids.map(async (tokenId) => {
    const r = (await c.getNFT(tokenId)) as unknown[];
    return { tokenId, owner: String(r[0]), imageId: Number(r[1]), trait: Number(r[2]), auctionId: Number(r[3]) };
  }));
  return rows.filter((n) => n.owner.toLowerCase() === me.toLowerCase());
}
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
