# VEILBID — Sealed bids. Encrypted state. One reveal.

**A sealed-bid Vickrey auction with cursed lots.** You don't know what the lot
is worth (its trait — Cursed / Hollow / Blessed / Radiant — is sealed by
on-chain encrypted randomness), and if you win you pay the *second-highest*
bid, never your own. Your own bid is never revealed.

A sealed-bid auction **game** built on the [Zama Protocol](https://docs.zama.org/protocol)
(FHEVM) for the Zama Developer Program Season 5 — Confidential Gaming.

Every player claims a private purse of **1,000 free chips** — after that,
chips are **bought with ETH** (1 ETH = 6,000,000 chips, ≈$10 ≈ 20,000;
consecutive-day purchases earn up to +50% streak bonus). Lots carry artwork
from a bank of **24 relic NFTs** with 3D tilt/holographic cards, and come in
two modes: **classic 1-of-1 lots** (winner mints the NFT, pays the
second-highest bid, own bid never revealed) and **edition drops** (supply
of N, top-N sealed bids mint, everyone pays one uniform clearing price —
the first losing bid). Chips winners pay are **burned** and the creator is paid **80% of their ETH value** from the chip-sale pool (house keeps 20%) — creators earn real ETH and chips deflate. Bids in the final minute extend the deadline by 60s (anti-snipe). Auctions sell lots
("Cursed Crown", "Whispering Key", …), each hiding a trait generated with
encrypted on-chain randomness: **Cursed** (−1,000 chips), **Hollow** (±0),
**Blessed** (+2,000) or **Radiant** (+5,000), settled into the winner's encrypted
purse. Each player places **one sealed, encrypted bid** per lot under
**Vickrey rules** — the winner pays the second-highest bid (500-chip reserve),
so bidding your true value is the dominant strategy. Nobody can see any bid,
any purse, the highest or second-highest bid, the leader, or the trait.
After the deadline, only the **price, the winner and the trait** are revealed
— verified on-chain. The winner's own bid stays secret forever; losers
reclaim their full bid, the winner reclaims bid − price.

> VEILBID is a hackathon project built for the Zama Developer Program. It is not affiliated with, endorsed by, or sponsored by Zama.
>
> On a transparent chain this game would be broken: every bid is public the
> second it lands, so the last bidder always wins by one. VEILBID runs the
> whole game on encrypted state. The contract compares bids it cannot read.

## How confidentiality is made visible

- **Ciphertext everywhere** — highest bid, leader and purses render as
  scrambling hex handles, never numbers. A faint ciphertext rain falls
  behind the whole app.
- **Anonymous silhouettes** — rival bidders are a count and a row of locked
  silhouettes. No amounts, no leader, ever.
- **Scramble/decode** — when you decrypt your own purse or bid, glyphs
  resolve into the number. Only you can do this (EIP-712 permit).
- **Wax-seal stamp** when your bid lands; **reveal ceremony** stepper
  (Seal broken → Decrypting with KMS → Verified on-chain), typewriter winner
  address, count-up price, gold confetti for the winner, refund CTA for
  losers.
- **"Why it's private"** split view: public chain (everything visible, red)
  vs VEILBID (ciphertext, green). This is the money slide for the demo.

## Quick start

```bash
npm install
cp .env.example .env   # already points at the live DarkAuctionHouse on Sepolia
npm run dev
```

No contract address yet? The app boots in **Demo mode** — a faithful local
simulation of the contract semantics (one bid per player, bid-above-purse
counts as 0, tie → earlier bidder, refunds after finalize) with a 5-minute
"Cursed Crown" auction pre-filled. Toggle it any time in the header. Demo
mode is what makes recording the 3-minute video painless.

```bash
npm run build   # tsc --noEmit && vite build — zero TS errors
npm test        # Vitest unit tests (format + error mapping)
```

## Environment

| Variable | Meaning |
| --- | --- |
| `VITE_CONTRACT_ADDRESS` | DarkAuctionHouse deployment on Sepolia |
| `VITE_CHAIN_ID` | `11155111` (Sepolia) |
| `VITE_SEPOLIA_RPC` | Optional custom RPC; defaults to a public endpoint |

## Architecture

```
src/
  lib/abi.ts       DarkAuctionHouse ABI + env config
  lib/wallet.ts    Injected wallet (EIP-1193) via ethers BrowserProvider — no wagmi
  lib/fhe.ts       Zama SDK: encrypt bid, user-decrypt own values, public-decrypt reveal
  lib/contract.ts  Typed ethers contract reads/writes, event-friendly polling refresh
  lib/demo.ts      Local simulation (rival amounts live only in a module closure)
  lib/errors.ts    Every custom error → friendly copy; raw reverts never surface
  store/useStore.ts  zustand: wallet, chain, purse, auctions, modals, stages
  pages/           Lobby · Hall · AuctionDetail (bid + reveal ceremony) · Vault
  components/      layout / auction / vault / effects / ui
```

### FHE flows

1. **Encrypt bid** — `sdk.encrypt({ values: [{ value, type: "euint64" }], contractAddress, userAddress })`
   → `{ encryptedValues[0], inputProof }` → `bid(id, handle, inputProof)`.
2. **User decrypt** (own purse / own bid) — `sdk.decryption.decryptValues([{ encryptedValue, contractAddress }])`.
   The SDK assembles the transport keypair + EIP-712 permit and **caches the
   signature**, so the user signs once per session, not per click.
3. **Reveal pipeline** — `closeAuction(id)` computes the Vickrey price on
   ciphertext (`clamp(second, reserve, highest)`) and marks price/leader/trait
   publicly decryptable → `revealHandles(id)` →
   `sdk.decryption.decryptPublicValues([price, leader, trait])` **in that
   order** → `finalizeAuction(id, abiEncodedClearValues, decryptionProof)`,
   verified on-chain with `FHE.checkSignatures`; the trait effect settles
   into the winner's encrypted purse.
4. **Refund** — after finalize, losers reclaim their full bid and the winner
   reclaims bid − price via `claimRefund(id)`.

### A note on the SDK (docs win)

The original brief pinned `@zama-fhe/relayer-sdk@0.4.5`
(`createInstance` / `SepoliaConfig` / `userDecrypt` / `publicDecrypt`).
That package is now **deprecated**; the official docs point to
**`@zama-fhe/sdk`** (`createConfig` from `@zama-fhe/sdk/ethers`, `web()`
transport, `sepolia` preset). Following the brief's own rule — *if the
prompt conflicts with the docs, the docs win* — this app uses
`@zama-fhe/sdk@3.9.2`. The contract interface is unchanged. `vite.config.ts`
sets COOP/COEP headers so the encrypt worker can use multi-threaded WASM,
and `vercel.json` ships the same headers plus `worker-src 'self' blob:` CSP
for production.

### Contract

**Live on Sepolia:** [`0x5Fd2A8E978c22D5bc11bb59f25Ef0Adf9a87Bdd1`](https://sepolia.etherscan.io/address/0x5Fd2A8E978c22D5bc11bb59f25Ef0Adf9a87Bdd1)


`contracts/DarkAuctionHouse.sol` (Solidity 0.8.27, `@fhevm/solidity` 0.13.4,
`ZamaEthereumConfig`) implements the whole game on encrypted state:
encrypted purses, Vickrey highest/second/leader tracking with `FHE.select`,
trait generation via `FHE.randEuint8(4)`, price clamping at close, and
`FHE.checkSignatures` finalization. `src/lib/abi.ts` is generated from the
**Proven on Sepolia (12 Dec 2026)** — full two-wallet round, auction #4
("E2E Proof Lot"), reproducible with `node script/e2e-sepolia.mjs`:

| Step | Result |
| --- | --- |
| Alice sealed bid 500 / Bob sealed bid 310 | [Alice](https://sepolia.etherscan.io/tx/0xbbfa5ae7773a93d539072e59d6b5a0c6bb1d0bae87c22be1d90c3c47c7118047) · [Bob](https://sepolia.etherscan.io/tx/0xf4786bb83299440cb4d3985e27aff353e4c6982d0f379d3f02a163456fba6d08) — ciphertext only on-chain |
| `closeAuction` → KMS public decrypt | price **310**, leader Alice, trait **0 (Cursed)** — [tx](https://sepolia.etherscan.io/tx/0x3d0b5afb32eee5b6a5096015bb1ad9312f4eda6132b923f1798c288f6b644b96) |
| `finalizeAuction` (proof verified on-chain) | [tx](https://sepolia.etherscan.io/tx/0x49062c16d99c4019a0069ea59184bda59c184351a11de520aaf53a9c6de2992f) |
| Refunds | Alice reclaimed 500−310, Bob reclaimed full 310 |
| Alice's decrypted purse | **640** = 1000 − 310 price − 50 Cursed trait ✓ |

The winner's own bid (500) was never revealed — only the second-highest
price, the winner, and the trait.

**Edition drop + chip purchase proven (12 Dec 2026)** — edition of 2,
sealed bids 500 / 310 / 200 (`node script/e2e-edition.mjs`): top two minted
the relic NFT, both paid the uniform clearing price **200** (first losing
bid), loser refunded in full, seller collected 2×200 into his encrypted
purse (1,000 → 1,400), and a 0.0005 ETH chip purchase credited exactly
3,000 chips (buyer purse 3,800 after paying clearing).
Finalize tx: https://sepolia.etherscan.io/tx/0x0c2fb34f320d9d06ee2e405a0786cb47ca61ba53dfa05e1fcb576a76a86c64e9

**Economy v2 proven (12 Dec 2026)** — edition of 2, sealed bids
5000 / 3100 / 2000 after chip purchases (`node script/e2e-economy.mjs`):
clearing **2000**, **4,000 chips burned**, creator paid **0.000533 ETH**
(80% of sale value) from the chip-sale pool, reserve 500.
Finalize tx: https://sepolia.etherscan.io/tx/0xede6d6cfb9f4cfedb5cf4f23c76773cf554d6f4e26421f510029b64ac67a2cc0

compiled artifact. Build + deploy:

```bash
forge build
PRIVATE_KEY=0x... ./script/deploy.sh   # deploys to Sepolia + seeds 3 lots
```

## Deploy (Vercel)

1. Import the repo, framework preset **Vite**.
2. Set `VITE_CONTRACT_ADDRESS`, `VITE_CHAIN_ID=11155111`, optionally `VITE_SEPOLIA_RPC`.
3. Deploy. `vercel.json` already sets COOP/COEP + CSP worker headers.

## 3-minute demo script

1. **0:00 — The problem (20s).** Open "Why it's private". Public chain:
   Alice bids 420, everyone sees it, Carol snipes at 421. Sealed-bid is
   theatre on a transparent chain.
2. **0:20 — The purse (25s).** Connect wallet → switch to Sepolia if asked →
   claim 1,000 chips. Open My Vault: the balance is scrambling ciphertext.
   Click "Reveal my chips", sign once, watch it decode. Re-seal it.
3. **0:45 — The sealed bid (45s).** Auction Hall → Cursed Crown. Point at
   "highest bid: 0x…" and the anonymous silhouettes. Drag the slider, hit
   **Seal & submit** — encrypting (scrambling) → signing → broadcasting →
   wax-seal stamp. Reveal *your own* bid to prove only you can.
4. **1:30 — Create a 1-minute lot (30s).** Create auction with a custom
   1-minute duration (or use Demo mode's 5-minute Cursed Crown). Show bids
   arriving as a count only.
5. **2:00 — The reveal ceremony (45s).** Deadline passes → **Break the seal**
   → stepper: Seal broken → Decrypting with KMS → Verified on-chain.
   Winner types out, price counts up, confetti if you won.
6. **2:45 — Refund + close (15s).** Loser claims refund, chips return to the
   encrypted purse. End on the badge: *Encrypted by Zama FHE · Sepolia*.
   "Only the winner and the price were ever revealed. Everything else stays
   encrypted — forever."

## Tech

Vite 8 · React 19 · TypeScript 7 · Tailwind CSS 4 · motion · lucide-react ·
ethers 6 · @zama-fhe/sdk 3.9.2 · zustand · sonner · canvas-confetti.
All versions pinned exactly in `package.json`. Dark-first "midnight vault"
design, responsive 360px→1440px+, `prefers-reduced-motion` respected,
keyboard-operable with visible focus rings.
