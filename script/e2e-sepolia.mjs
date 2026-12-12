// Full-round Sepolia E2E proof for VEILBID.
// Run: node script/e2e-sepolia.mjs   (reads deployer key from ~/.config/veilbid)
import { readFileSync, existsSync, writeFileSync, chmodSync } from "node:fs";
import { homedir } from "node:os";
import { ethers } from "ethers";
import { ZamaSDK, memoryStorage } from "@zama-fhe/sdk";
import { createConfig } from "@zama-fhe/sdk/ethers";
import { node } from "@zama-fhe/sdk/node";
import { sepolia } from "@zama-fhe/sdk/chains";

const RPC = process.env.SEPOLIA_RPC || "https://ethereum-sepolia-rpc.publicnode.com";
const CONTRACT = process.env.CONTRACT_ADDRESS; if (!CONTRACT) throw new Error("set CONTRACT_ADDRESS");
const provider = new ethers.JsonRpcProvider(RPC);
const abi = JSON.parse(readFileSync(new URL("../out/DarkAuctionHouse.sol/DarkAuctionHouse.json", import.meta.url), "utf8")).abi;

function loadKey(path) {
  const d = JSON.parse(readFileSync(path, "utf8"));
  const find = (o) => {
    if (o && typeof o === "object") {
      for (const [k, v] of Object.entries(o)) {
        if (k.toLowerCase().includes("private")) return v;
        const r = find(v);
        if (r) return r;
      }
    }
    return null;
  };
  return find(d);
}

const alice = new ethers.Wallet(loadKey(`${homedir()}/.config/veilbid/deployer.json`), provider);
const bobPath = `${homedir()}/.config/veilbid/player2.json`;
let bob;
if (existsSync(bobPath)) {
  bob = new ethers.Wallet(loadKey(bobPath), provider);
} else {
  bob = ethers.Wallet.createRandom().connect(provider);
  writeFileSync(bobPath, JSON.stringify({ address: bob.address, private_key: bob.privateKey }));
  chmodSync(bobPath, 0o600);
}
const carolPath = `${homedir()}/.config/veilbid/player3.json`;
let carol;
if (existsSync(carolPath)) carol = new ethers.Wallet(loadKey(carolPath), provider);
else { carol = ethers.Wallet.createRandom().connect(provider);
  writeFileSync(carolPath, JSON.stringify({ address: carol.address, private_key: carol.privateKey })); chmodSync(carolPath, 0o600); }
console.log("Alice (bid 500):", alice.address);
console.log("Carol (bid 310):", carol.address);
console.log("Bob   (bid 310):", bob.address);

for (const w of [bob, carol]) {
  if ((await provider.getBalance(w.address)) < ethers.parseEther("0.002")) {
    console.log("Funding", w.address, "with 0.004 Sepolia ETH…");
    await (await alice.sendTransaction({ to: w.address, value: ethers.parseEther("0.004") })).wait();
  }
}

function sdkFor(wallet) {
  return new ZamaSDK(createConfig({
    chains: [sepolia],
    signer: wallet,
    storage: memoryStorage,
    relayers: { [sepolia.id]: node() },
  }));
}
const contractFor = (wallet) => new ethers.Contract(CONTRACT, abi, wallet);
const log = (step, hash) => console.log(`✓ ${step}${hash ? `  https://sepolia.etherscan.io/tx/${hash}` : ""}`);

// 1. Purses
for (const [name, w] of [["Alice", alice], ["Bob (seller)", bob], ["Carol", carol]]) {
  const c = contractFor(w);
  if (!(await c.hasPurse(w.address))) {
    const tx = await c.claimPurse({ gasLimit: 1000000n });
    await tx.wait();
    log(`${name} claimed encrypted purse`, tx.hash);
  } else log(`${name} purse already claimed`);
}

// 2. Encrypt bids FIRST (first SDK call fetches the FHE key and is slow),
//    then create the auction so the deadline can't expire mid-encryption.
async function encryptBid(wallet, amount) {
  const sdk = sdkFor(wallet);
  return sdk.encrypt({
    values: [{ value: BigInt(amount), type: "euint64" }],
    contractAddress: CONTRACT,
    userAddress: wallet.address,
  });
}
console.log("Encrypting bids (first call fetches the FHE public key)…");
const aliceEnc = await encryptBid(alice, 500);
const carolEnc = await encryptBid(carol, 310);
log("Both bids encrypted off-chain");

// 3. Auction (600s) + sealed bids
const aliceC = contractFor(alice);
const bobC = contractFor(bob);
const createTx = await bobC.createAuction("E2E Proof Lot", 420n, 0, { gasLimit: 2500000n });
await createTx.wait();
const id = Number(await aliceC.auctionCount()) - 1;
log(`Bob created auction #${id} (420s, relic #0)`, createTx.hash);

async function sealedBid(wallet, enc, name) {
  const tx = await contractFor(wallet).bid(id, enc.encryptedValues[0], enc.inputProof, { gasLimit: 4000000n });
  await tx.wait();
  log(`${name} sealed bid (ciphertext on-chain)`, tx.hash);
}
await sealedBid(alice, aliceEnc, "Alice");
await sealedBid(carol, carolEnc, "Carol");

// 4. Wait for deadline, close, public decrypt [price, leader, trait]
const auction = await aliceC.getAuction(id);
const waitMs = Number(auction[2]) * 1000 - Date.now() + 4000;
console.log(`Waiting ${Math.ceil(waitMs / 1000)}s for deadline…`);
await new Promise((r) => setTimeout(r, Math.max(0, waitMs)));
const closeTx = await aliceC.closeAuction(id, { gasLimit: 3000000n });
await closeTx.wait();
log("closeAuction — price/leader/trait marked publicly decryptable", closeTx.hash);

const [priceH, leaderH, traitH] = await aliceC.revealHandles(id);
const sdk = sdkFor(alice);
const { clearValues, abiEncodedClearValues, decryptionProof } =
  await sdk.decryption.decryptPublicValues([priceH, leaderH, traitH]);
console.log("KMS public decrypt:", Object.values(clearValues).map(String).join(" · "));

const finTx = await aliceC.finalizeAuction(id, abiEncodedClearValues, decryptionProof, { gasLimit: 1500000n });
await finTx.wait();
log("finalizeAuction — proof verified on-chain (FHE.checkSignatures)", finTx.hash);

// 5. Refunds: Bob full 310 back, Alice 500−310=190 back
for (const [name, w] of [["Alice (winner, bid−price)", alice], ["Carol (loser, full bid)", carol]]) {
  const tx = await contractFor(w).claimRefund(id, { gasLimit: 1500000n });
  await tx.wait();
  log(`${name} refund claimed`, tx.hash);
}

// 6. Verify final state + decrypt Alice's own purse
const final = await aliceC.getAuction(id);
const traits = ["Cursed", "Hollow", "Blessed", "Radiant"];
console.log("\n=== FINAL STATE ===");
console.log("lot:", final[0], "| bidCount:", String(final[5]));
console.log("winner:", final[6], final[6].toLowerCase() === alice.address.toLowerCase() ? "(Alice ✓)" : "(unexpected!)");
console.log("price paid (second-highest):", String(final[7]), String(final[7]) === "310" ? "✓ Vickrey correct" : "✗ expected 310");
console.log("trait:", traits[Number(final[8])], `(${final[8]})`);
const purseHandle = await aliceC.purseOf(alice.address);
const values = await sdk.decryption.decryptValues([{ encryptedValue: purseHandle, contractAddress: CONTRACT }]);
console.log("Alice decrypted purse:", String(values[purseHandle]), "chips (1000 − 310 price ± trait effect)");
console.log("lotsWon(Alice):", String(await aliceC.lotsWon(alice.address)));
console.log("imageId:", String(final[9]));
// Daily claim + seller proceeds
const dailyBefore = await aliceC.dailyInfo(alice.address);
console.log("Alice dailyInfo: streak", String(dailyBefore[1]), "claimable", String(dailyBefore[2]));
if (dailyBefore[2] > 0n) {
  const dtx = await aliceC.claimDaily({ gasLimit: 1000000n }); await dtx.wait();
  log("Alice claimed daily chips", dtx.hash);
}
const bobSdk = sdkFor(bob);
const bobHandle = await bobC.purseOf(bob.address);
const bobValues = await bobSdk.decryption.decryptValues([{ encryptedValue: bobHandle, contractAddress: CONTRACT }]);
console.log("Bob (seller) decrypted purse:", String(bobValues[bobHandle]), "chips (1000 claim + 310 sale price = 1310 expected)");
