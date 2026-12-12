// Economy v2 proof: scaled reserve/traits, chip burn sink, creator paid
// 80% in ETH, anti-snipe extension. Alice sells edition of 2; Bob 5000 /
// Carol 3100 / Dave 2000 bid sealed after buying chips. Expected: Bob+Carol
// mint, clearing 2000, 4000 chips burned, Alice +0.000533 ETH (80% value).
import { readFileSync, existsSync } from "node:fs";
import { homedir } from "node:os";
import { ethers } from "ethers";
import { ZamaSDK, memoryStorage } from "@zama-fhe/sdk";
import { createConfig } from "@zama-fhe/sdk/ethers";
import { node } from "@zama-fhe/sdk/node";
import { sepolia } from "@zama-fhe/sdk/chains";

const CONTRACT = process.env.CONTRACT_ADDRESS;
if (!CONTRACT) throw new Error("set CONTRACT_ADDRESS");
const provider = new ethers.JsonRpcProvider("https://ethereum-sepolia-rpc.publicnode.com");
const abi = JSON.parse(readFileSync(new URL("../out/DarkAuctionHouse.sol/DarkAuctionHouse.json", import.meta.url), "utf8")).abi;
function loadKey(path) {
  const d = JSON.parse(readFileSync(path, "utf8"));
  const find = (o) => { if (o && typeof o === "object") for (const [k, v] of Object.entries(o)) {
    if (k.toLowerCase().includes("private")) return v; const r = find(v); if (r) return r; } return null; };
  return find(d);
}
const wallet = (f) => new ethers.Wallet(loadKey(`${homedir()}/.config/veilbid/${f}`), provider);
const alice = wallet("deployer.json"), bob = wallet("player2.json"), carol = wallet("player3.json"), dave = wallet("player4.json");
const C = (w) => new ethers.Contract(CONTRACT, abi, w);
const sdkFor = (w) => new ZamaSDK(createConfig({ chains: [sepolia], signer: w, storage: memoryStorage, relayers: { [sepolia.id]: node() } }));
const log = (s, h) => console.log(`✓ ${s}${h ? `  https://sepolia.etherscan.io/tx/${h}` : ""}`);

for (const [name, w] of [["Alice(seller)", alice], ["Bob", bob], ["Carol", carol], ["Dave", dave]]) {
  if (!(await C(w).hasPurse(w.address))) {
    const tx = await C(w).claimPurse({ gasLimit: 1000000n }); await tx.wait(); log(`${name} claimed purse`, tx.hash);
  }
}
for (const [name, w, eth] of [["Bob", bob, "0.001"], ["Carol", carol, "0.0005"], ["Dave", dave, "0.0005"]]) {
  const tx = await C(w).buyChips({ gasLimit: 1000000n, value: ethers.parseEther(eth) }); await tx.wait();
  log(`${name} bought chips with ${eth} ETH`, tx.hash);
}
async function enc(w, amount) {
  return sdkFor(w).encrypt({ values: [{ value: BigInt(amount), type: "euint64" }], contractAddress: CONTRACT, userAddress: w.address });
}
console.log("Encrypting 3 bids…");
const [bE, cE, dE] = [await enc(bob, 5000), await enc(carol, 3100), await enc(dave, 2000)];
const aliceBefore = await provider.getBalance(alice.address);
const createTx = await C(alice).createEdition("Black Diamond — Edition of 2", 180n, 22, 2, { gasLimit: 2500000n });
await createTx.wait();
const id = Number(await C(alice).auctionCount()) - 1;
log(`Alice created edition #${id} supply 2`, createTx.hash);
for (const [name, w, e] of [["Bob 5000", bob, bE], ["Carol 3100", carol, cE], ["Dave 2000", dave, dE]]) {
  const tx = await C(w).bid(id, e.encryptedValues[0], e.inputProof, { gasLimit: 4000000n });
  await tx.wait(); log(`${name} sealed`, tx.hash);
}
const a = await C(alice).getAuction(id);
const wait = Number(a[2]) * 1000 - Date.now() + 4000;
console.log(`Waiting ${Math.ceil(wait / 1000)}s…`);
await new Promise((r) => setTimeout(r, Math.max(0, wait)));
const closeTx = await C(bob).closeAuction(id, { gasLimit: 3000000n }); await closeTx.wait();
log("closeAuction", closeTx.hash);
const [handles] = await C(bob).editionRevealHandles(id);
const { clearValues, abiEncodedClearValues, decryptionProof } =
  await sdkFor(bob).decryption.decryptPublicValues(handles);
console.log("KMS decrypt:", Object.values(clearValues).map(String).join(" · "));
const finTx = await C(bob).finalizeEdition(id, abiEncodedClearValues, decryptionProof, { gasLimit: 4000000n });
await finTx.wait(); log("finalizeEdition — NFTs minted, creator paid", finTx.hash);
for (const [name, w] of [["Bob winner", bob], ["Carol winner", carol], ["Dave loser", dave]]) {
  const tx = await C(w).claimRefund(id, { gasLimit: 1500000n }); await tx.wait(); log(`${name} refund`, tx.hash);
}
const final = await C(alice).getAuction(id);
const aliceAfter = await provider.getBalance(alice.address);
console.log("\n=== ECONOMY FINAL ===");
console.log("clearing:", String(final[7]), String(final[7]) === "2000" ? "✓" : "✗ expected 2000");
console.log("minted:", String(final[11]), "| trait:", String(final[8]));
console.log("totalChipsBurned:", String(await C(alice).totalChipsBurned()), "(4000 expected)");
console.log("totalCreatorPaidWei:", String(await C(alice).totalCreatorPaidWei()));
console.log("Alice ETH delta (payout − create gas):", ethers.formatEther(aliceAfter - aliceBefore));
console.log("reserve:", String(await C(alice).RESERVE_PRICE()));
