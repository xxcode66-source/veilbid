export function shortAddress(addr: string | null | undefined): string {
  if (!addr) return "—";
  return addr.length > 12 ? `${addr.slice(0, 6)}…${addr.slice(-4)}` : addr;
}

export function formatChips(n: number | bigint): string {
  return Number(n).toLocaleString("en-US");
}

export interface CountdownParts {
  totalSeconds: number;
  label: string;
  ended: boolean;
}

export function countdown(endTimeSec: number, nowMs: number = Date.now()): CountdownParts {
  const totalSeconds = Math.max(0, Math.floor(endTimeSec - nowMs / 1000));
  if (totalSeconds <= 0) return { totalSeconds: 0, label: "Ended", ended: true };
  const d = Math.floor(totalSeconds / 86400);
  const h = Math.floor((totalSeconds % 86400) / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  const s = totalSeconds % 60;
  const pad = (v: number) => String(v).padStart(2, "0");
  const label = d > 0 ? `${d}d ${pad(h)}:${pad(m)}:${pad(s)}` : h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
  return { totalSeconds, label, ended: false };
}

export type AuctionStatus = "open" | "closing" | "awaiting-reveal" | "revealed" | "unsold";

export function auctionStatus(a: {
  endTime: number;
  closed: boolean;
  finalized: boolean;
  winner: string | null;
}, nowMs: number = Date.now()): AuctionStatus {
  if (a.finalized) {
    return a.winner && !/^0x0{40}$/i.test(a.winner) ? "revealed" : "unsold";
  }
  if (a.closed || a.endTime * 1000 <= nowMs) return "awaiting-reveal";
  if (a.endTime * 1000 - nowMs < 5 * 60_000) return "closing";
  return "open";
}

export const STATUS_LABEL: Record<AuctionStatus, string> = {
  open: "Open",
  closing: "Closing soon",
  "awaiting-reveal": "Awaiting reveal",
  revealed: "Revealed",
  unsold: "Unsold",
};

const GLYPHS = "0123456789abcdef#%&@$§";
/** Deterministic-looking scramble for encrypted values. */
export function scramble(seed: string, length = 10): string {
  let h = 2166136261;
  let out = "";
  for (let i = 0; i < length; i++) {
    h ^= seed.charCodeAt(i % Math.max(1, seed.length)) + i * 31;
    h = Math.imul(h, 16777619);
    out += GLYPHS[Math.abs(h) % GLYPHS.length];
  }
  return out;
}

export const TRAITS = [
  { name: "Cursed", effect: "−50 chips from the winner's purse", blurb: "The lot bites back." },
  { name: "Hollow", effect: "No effect", blurb: "Beautiful. Empty. Yours." },
  { name: "Blessed", effect: "+100 chips to the winner's purse", blurb: "Fortune favours the sealed." },
  { name: "Radiant", effect: "+250 chips to the winner's purse", blurb: "A jackpot hiding in plain sight." },
] as const;

export function durationLabel(seconds: number): string {
  if (seconds < 3600) return `${Math.round(seconds / 60)} min`;
  if (seconds < 86400) return `${Math.round(seconds / 3600)} h`;
  return `${Math.round(seconds / 86400)} d`;
}
