import { ethers } from "ethers";
import { DARK_AUCTION_HOUSE_ABI } from "./abi";

const iface = new ethers.Interface(DARK_AUCTION_HOUSE_ABI as unknown as ethers.InterfaceAbi);

export const CONTRACT_ERROR_MESSAGES: Record<string, string> = {
  AlreadyHasPurse: "You already claimed your purse of 1,000 chips.",
  NoPurse: "Claim your purse of 1,000 chips before bidding.",
  AuctionEnded: "This auction has ended — bids are closed.",
  AlreadyBid: "You already sealed a bid on this lot. One bid per player.",
  BuyTooSmall: "Minimum purchase is 0.0005 ETH (3,000 chips).",
  SellerCannotBid: "You created this lot — you can't bid on it. You earn 80% of its sale price in ETH instead.",
  BadImageId: "Pick a relic artwork from the bank.",
  AuctionStillRunning: "The auction is still running. The seal breaks at the deadline.",
  AlreadyClosed: "This auction is already closed and awaiting reveal.",
  NotClosed: "Close the auction first, then the reveal can begin.",
  AlreadyFinalized: "This auction was already revealed and finalized.",
  NotFinalized: "The winner hasn't been revealed yet — no refunds until then.",
  AlreadyRefunded: "Your chips were already returned to your purse.",
  NoBidToRefund: "There's no refundable bid for you on this lot.",
  EmptyLot: "Give the lot a name first.",
  AuctionNotFound: "That auction doesn't exist.",
};

function extractRevertData(err: unknown): string | null {
  if (typeof err !== "object" || err === null) return null;
  const e = err as Record<string, unknown>;
  for (const key of ["data", "error", "info"]) {
    const v = e[key];
    if (typeof v === "string" && v.startsWith("0x") && v.length >= 10) return v;
    if (typeof v === "object" && v !== null) {
      const nested = extractRevertData(v);
      if (nested) return nested;
    }
  }
  return null;
}

/** Map any thrown error to a human sentence. Never leaks raw revert strings. */
export function friendlyError(err: unknown): string {
  const data = extractRevertData(err);
  if (data) {
    try {
      const parsed = iface.parseError(data);
      if (parsed && CONTRACT_ERROR_MESSAGES[parsed.name]) return CONTRACT_ERROR_MESSAGES[parsed.name]!;
    } catch {
      /* fall through */
    }
  }
  const msg = err instanceof Error ? err.message : String(err ?? "");
  const code = (err as { code?: string | number } | null)?.code;
  if (code === 4001 || code === "ACTION_REJECTED" || /user rejected|denied|rejected the request/i.test(msg)) {
    return "You declined the request in your wallet. Nothing was sent.";
  }
  if (/insufficient funds/i.test(msg)) return "Not enough Sepolia ETH for gas. Top up from a faucet and retry.";
  if (/network|chain/i.test(msg) && /switch|wrong|mismatch/i.test(msg)) return "Switch your wallet to Sepolia to continue.";
  if (/timeout|timed out/i.test(msg)) return "The network took too long to answer. Check the transaction, then retry.";
  for (const [name, friendly] of Object.entries(CONTRACT_ERROR_MESSAGES)) {
    if (msg.includes(name)) return friendly;
  }
  return "Something went wrong. Please try again.";
}

export function isUserRejection(err: unknown): boolean {
  const code = (err as { code?: string | number } | null)?.code;
  const msg = err instanceof Error ? err.message : "";
  return code === 4001 || code === "ACTION_REJECTED" || /user rejected|denied/i.test(msg);
}
