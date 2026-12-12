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
- GitHub profile * — https://github.com/… (Axell)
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

VEILBID is a sealed-bid Vickrey auction game with cursed lots — a game that could not exist on a transparent
blockchain. Every player claims a private purse of 1,000 chips — an
encrypted balance. Auctions sell lots like the "Cursed Crown"; each player
places exactly one FHE-encrypted bid. Nobody can see any bid, any purse,
the running highest bid, or who is leading — the DarkAuctionHouse contract
compares ciphertexts it cannot read, enforces "bid above your purse counts
as 0" and "ties go to the earlier bidder" entirely on encrypted state.
Each lot also hides a trait sealed by on-chain encrypted randomness
(Cursed/Hollow/Blessed/Radiant, settled into the winner's encrypted purse),
so you bid blind on what the lot is even worth. Under Vickrey rules the
winner pays the second-highest bid, never their own — bidding your true
value is the dominant strategy, and it only works because the second price
is encrypted. After the deadline, only the price, the winner and the trait
are decrypted through the KMS and verified on-chain with
FHE.checkSignatures; the winner's own bid and every losing bid stay
encrypted forever.

Why it matters: on a public chain a sealed-bid auction is theatre — the
last bidder always wins by one. VEILBID makes confidentiality visible:
ciphertext handles instead of numbers, anonymous bidder silhouettes, a
wax-seal bid moment, and a reveal ceremony. Built with the Zama Protocol
(@zama-fhe/sdk, web transport) + ethers on Sepolia, React 19 + Vite +
Tailwind 4 frontend. A built-in Demo mode lets anyone play a full round in
five minutes without a wallet.

## X thread draft (tag @zama, #ZamaDeveloperProgram)

1/ Sealed-bid auctions are broken on transparent chains. Everyone sees
every bid, so the last bidder always wins by 1. 🧵
I built VEILBID for the #ZamaDeveloperProgram Season 5 (Confidential
Gaming) — a sealed-bid auction game where the state stays encrypted. @zama

2/ Your purse of 1,000 chips? Encrypted. Your bid? Encrypted in your
browser before it touches the chain. The current leader? Nobody knows —
not rivals, not the seller, not even the contract. It compares
ciphertexts it cannot read.

3/ At the deadline, only the winner + winning price are decrypted via the
KMS and verified on-chain (FHE.checkSignatures). Losing bids stay
encrypted forever. Losers get their chips back.

4/ Confidentiality you can see: scrambling ciphertext instead of numbers,
anonymous bidder silhouettes, a wax-seal moment when your bid lands, and a
reveal ceremony at the end. [attach demo video / screenshots]

5/ Play it: [demo URL] · Code: [repo URL]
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

- [ ] DarkAuctionHouse deployed on Sepolia; address in VITE_CONTRACT_ADDRESS
- [ ] Full round played on Sepolia: claim → bid (2 wallets) → close →
      reveal → finalize → refund; tx hashes saved
- [ ] Frontend deployed (Vercel) with the contract address; demo link works
      in a fresh browser, wallet connect + Sepolia switch tested
- [ ] GitHub repo public, README + disclaimer present
- [ ] 3-min video, real person presenting (script in README), posted on X
      tagging @zama #ZamaDeveloperProgram (or YouTube/Loom)
- [ ] X thread posted with disclaimer + demo + repo links
- [ ] Form submitted once, before 15 Dec 2026 18:59 WIB


## On-chain proof (12 Dec 2026)
- Contract: 0x247D55CbACcc8944e848CCe67e18747f9c577dd4 (Sepolia)
- Full round auction #4: bids 500 vs 310 sealed -> price 310, winner Alice,
  trait Cursed, purse 640 (=1000-310-50). Tx hashes in README.
- Repo: https://github.com/xxcode66-source/veilbid

- Final contract (edition drops + buy chips + relic NFT bank): 0x247D55CbACcc8944e848CCe67e18747f9c577dd4
- Demo: https://veilbid.vercel.app (update VITE_CONTRACT_ADDRESS to final contract)
