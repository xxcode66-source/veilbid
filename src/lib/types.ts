export interface Auction {
  id: number;
  lot: string;
  seller: string;
  endTime: number; // unix seconds
  closed: boolean;
  finalized: boolean;
  bidCount: number;
  winner: string | null;
  /** Vickrey price actually paid (second-highest bid) — never the winner's own bid */
  winningBid: number | null;
  /** 0 Cursed · 1 Hollow · 2 Blessed · 3 Radiant — null until reveal */
  trait: number | null;
  /** relic artwork id 0..23 */
  imageId: number;
  /** 1 = classic lot, >1 = edition drop supply */
  supply: number;
  minted: number;
  /** connected user state (never other players' amounts) */
  myHasBid: boolean;
  myRefunded: boolean;
  createdAt: number; // unix seconds, for countdown ring proportion
}

export type Route =
  | { name: "lobby" }
  | { name: "hall" }
  | { name: "auction"; id: number }
  | { name: "vault" };

export function routeToHash(r: Route): string {
  switch (r.name) {
    case "lobby": return "#/";
    case "hall": return "#/hall";
    case "vault": return "#/vault";
    case "auction": return `#/auction/${r.id}`;
  }
}

export function hashToRoute(hash: string): Route {
  const m = hash.match(/^#\/auction\/(\d+)/);
  if (m) return { name: "auction", id: Number(m[1]) };
  if (hash.startsWith("#/hall")) return { name: "hall" };
  if (hash.startsWith("#/vault")) return { name: "vault" };
  return { name: "lobby" };
}
