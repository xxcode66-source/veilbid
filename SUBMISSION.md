# VEILBID — Zama Developer Program Mainnet Season 5 submission pack

Deadline: **14 Dec 2026, 23:59 AOE = 15 Dec 2026, 18:59 WIB.**
Form: https://forms.zama.org/zama-developer-program-mainnet-season-5-confidential-gaming
One project per email — only the first submission counts. Do not submit
until every link below is final.

> VEILBID is a hackathon project built for the Zama Developer Program. It is
> not affiliated with, endorsed by, or sponsored by Zama.
> (This disclaimer must appear in: demo website footer ✓, GitHub repo ✓,
> X post — include it in the thread.)

## Form fields → what to paste

### Step 1: Register
- Email * — (Axell)
- GitHub profile * — https://github.com/xxcode66-source
- X Profile * — https://x.com/… (Axell)
- LinkedIn (optional) — skip
- Team members (optional) — skip (solo)

### Step 2: Submit your project
- Project name *: `VEILBID` (must not contain "Zama" ✓)
- Description *: paste the draft below
- Link to smart contract code base *: GitHub repo URL (same repo is fine)
- Link to frontend code base *: same GitHub repo URL
- Demo website *: deployed URL (Vercel)
- Video pitch *: X post with video tagging @zama + #ZamaDeveloperProgram
  (preferred), else YouTube/Loom. Max 3 min, REAL PERSON presenting —
  AI video/voice is disqualified.
- Link to X post *: thread below, tagging @zama, #ZamaDeveloperProgram
- Feedback on Zama Protocol (optional): draft below
- Featured if you win? *: Yes, with GitHub + X handles (recommended)
- reCAPTCHA + Submit

## Description draft (paste-ready)

VEILBID is a sealed-bid auction game with cursed relic NFTs — a game that
could not exist on a transparent blockchain. Every player claims a private
purse of 1,000 free chips (an encrypted balance); after that chips are
bought with ETH (1 ETH = 6,000,000 chips) with consecutive-day streak
bonuses. Creators mint lots from a bank of 24 relic artworks in two modes:
classic 1-of-1 lots under Vickrey rules (winner pays the second-highest
bid, never their own, and their bid stays encrypted forever) and edition
drops (supply of N, the top-N sealed bids mint the NFT, everyone pays one
uniform clearing price — the first losing bid). Chips winners pay are burned and creators are paid 80% of their ETH value from the chip-sale pool, so making lots others covet earns real ETH while chips deflate. Final-minute bids extend the deadline (anti-snipe).
Every lot hides a trait sealed by on-chain encrypted randomness
(Cursed/Hollow/Blessed/Radiant) settled into winners' encrypted purses.
Nobody can see any bid, any purse, the running highest bid, or who is
leading — the DarkAuctionHouse contract compares ciphertexts it cannot
read, enforces "bid above your purse counts as 0" and "ties go to the
earlier bidder" entirely on encrypted state. After the deadline, only the
price, winner and trait are decrypted through the KMS and verified
on-chain with FHE.checkSignatures.

Proven on Sepolia (contract 0x5Fd2A8E978c22D5bc11bb59f25Ef0Adf9a87Bdd1):
classic round 500 vs 310 settled at 310 with a Cursed trait; edition drop
500/310/200 minted 2 NFTs at a 200 clearing price; a 0.0005 ETH purchase
credited exactly 3,000 chips.

Why it matters: on a public chain a sealed-bid auction is theatre — the
last bidder always wins by one, and whales intimidate everyone else out.
VEILBID makes confidentiality visible: 3D holographic relic cards,
ciphertext handles instead of numbers, anonymous bidder silhouettes, a
wax-seal bid moment, rival-bid tension alerts, a House Champions
leaderboard (wins are public, bids never are), and a reveal ceremony.
Built with the Zama Protocol (@zama-fhe/sdk, web transport) + ethers on
Sepolia, React 19 + Vite + Tailwind 4 frontend. A built-in Demo mode lets
anyone play a full round in five minutes without a wallet.

## X thread draft (tag @zama, #ZamaDeveloperProgram)

1/ Sealed-bid auctions are broken on transparent chains. Everyone sees
every bid, so the last bidder always wins by 1. 🧵
I built VEILBID for the #ZamaDeveloperProgram Season 5 (Confidential
Gaming) — a sealed-bid auction game where the state stays encrypted. @zama

2/ Your purse of 1,000 chips? Encrypted. Your bid? Encrypted in your
browser before it touches the chain. The current leader? Nobody knows —
not rivals, not the seller, not even the contract. It compares
ciphertexts it cannot read.

3/ Two modes: classic 1-of-1 lots (Vickrey — winner pays the
second-highest bid, own bid never revealed) and edition drops (top-N
sealed bids mint the relic NFT, all pay one clearing price). Chips are
bought with ETH after the free first 1,000; sale prices land in the
creator in ETH (80% of sale value).

4/ Confidentiality you can see: scrambling ciphertext instead of numbers,
anonymous bidder silhouettes, a wax-seal moment when your bid lands, and a
reveal ceremony at the end. [attach demo video / screenshots]

5/ Play it: https://veilbid.vercel.app · Code: https://github.com/xxcode66-source/veilbid
VEILBID is a hackathon project built for the Zama Developer Program and is
not affiliated with Zama. #ZamaDeveloperProgram

## Feedback draft (optional field)

The new @zama-fhe/sdk is a big step up: sdk.encrypt / decryptValues /
decryptPublicValues with cached EIP-712 permits made the frontend flow
clean, and decryptPublicValues returning abiEncodedClearValues +
decryptionProof is exactly what on-chain finalization needs. Two wishes:
(1) a Vite-specific starter showing COOP/COEP + worker CSP headers, since
the encrypt worker silently falls back without them; (2) the deprecation
path from @zama-fhe/relayer-sdk (createInstance/SepoliaConfig) to the new
SDK could be signposted more loudly in older tutorials that still rank
first in search.

## Checklist before submit

- [x] DarkAuctionHouse deployed on Sepolia (0x247D…7dd4); address in VITE_CONTRACT_ADDRESS ← Axell to update on Vercel
- [x] Full rounds played on Sepolia: classic + edition drop + chip purchase; tx hashes in README
- [ ] Frontend deployed (Vercel) with the contract address; demo link works
      in a fresh browser, wallet connect + Sepolia switch tested
- [x] GitHub repo public, README + disclaimer present
- [ ] 3-min video, real person presenting (script in README), posted on X
      tagging @zama #ZamaDeveloperProgram (or YouTube/Loom)
- [ ] X thread posted with disclaimer + demo + repo links
- [ ] Form submitted once, before 15 Dec 2026 18:59 WIB


## On-chain proof (12 Dec 2026)
- Contract: 0x5Fd2A8E978c22D5bc11bb59f25Ef0Adf9a87Bdd1 (Sepolia)
- Full round auction #4: bids 500 vs 310 sealed -> price 310, winner Alice,
  trait Cursed, purse 640 (=1000-310-50). Tx hashes in README.
- Repo: https://github.com/xxcode66-source/veilbid

- Final contract (edition drops + buy chips + relic NFT bank): 0x5Fd2A8E978c22D5bc11bb59f25Ef0Adf9a87Bdd1
- Demo: https://veilbid.vercel.app (update VITE_CONTRACT_ADDRESS to final contract)
