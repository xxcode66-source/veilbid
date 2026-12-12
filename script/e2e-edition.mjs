// Edition-drop + buy-chips Sepolia proof.
// Bob sells an edition of 2; Alice 500 / Carol 310 / Dave 200 bid sealed.
// Expected: Alice+Carol mint NFTs, both pay clearing 200, Dave refunded,
// Bob collects 400. Alice also buys 0.001 ETH of chips (+6,000).
import { readFileSync, existsSync, writeFileSync, chmodSync } from "node:fs";
import { homedir } from "node:os";
import { ethers } from "ethers";
import { ZamaSDK, memoryStorage } from "@zama-fhe/sdk";
import { createConfig } from "@zama-fhe/sdk/ethers";
import { node } from "@zama-fhe/sdk/node";
import { sepolia } from "@zama-fhe/sdk/chains";

const RPC = "https://ethereum-sepolia-rpc.publicnode.com";
const CONTRACT = process.env.CONTRACT_ADDRESS;
if (!CONTRACT) throw new Error("set CONTRACT_ADDRESS");
const provider = new ethers.JsonRpcProvider(RPC);
const abi = JSON.parse(readFileSync(new URL("../out/DarkAuctionHouse.sol/DarkAuctionHouse.json", import.meta.url), "utf8")).abi;

function loadKey(path) {
  const d = JSON.parse(readFileSync(path, "utf8"));
  const find = (o) => {
    if (o && typeof o === "object") for (const [k, v] of Object.entries(o)) {
      if (k.toLowerCase().includes("private")) return v;
      const r = find(v); if (r) return r;
    }
    return null;
  };
  return find(d);
}
function wallet(file) {
  const path = `${homedir()}/.config/veilbid/${file}`;
  if (existsSync(path)) return new ethers.Wallet(loadKey(path), provider);
  const w = ethers.Wallet.createRandom().connect(provider);
  writeFileSync(path, JSON.stringify({ address: w.address, private_key: w.privateKey }));
  chmodSync(path, 0o600);
  return w;
}
const alice = wallet("deployer.json");
const bob = wallet("player2.json");
const carol = wallet("player3.json");
const dave = wallet("player4.json");
const C = (w) => new ethers.Contract(CONTRACT, abi, w);
const sdkFor = (w) => new ZamaSDK(createConfig({ chains: [sepolia], signer: w, storage: memoryStorage, relayers: { [sepolia.id]: node() } }));
const log = (s, h) => console.log(`✓ ${s}${h ? `  https://sepolia.etherscan.io/tx/${h}` : ""}`);

for (const w of [bob, carol, dave]) {
  if ((await provider.getBalance(w.address)) < ethers.parseEther("0.002")) {
    await (await alice.sendTransaction({ to: w.address, value: ethers.parseEther("0.004") })).wait();
    console.log("funded", w.address);
  }
}
for (const [name, w] of [["Alice", alice], ["Bob(seller)", bob], ["Carol", carol], ["Dave", dave]]) {
  if (!(await C(w).hasPurse(w.address))) {
    const tx = await C(w).claimPurse({ gasLimit: 1000000n }); await tx.wait();
    log(`${name} claimed purse`, tx.hash);
  }
}
// Buy chips: 0.001 ETH -> 6,000 chips
const buyTx = await C(alice).buyChips({ gasLimit: 1000000n, value: ethers.parseEther("0.0005") });
await buyTx.wait();
log("Alice bought chips with 0.0005 ETH", buyTx.hash);

async function enc(w, amount) {
  return sdkFor(w).encrypt({ values: [{ value: BigInt(amount), type: "euint64" }], contractAddress: CONTRACT, userAddress: w.address });
}
console.log("Encrypting 3 bids…");
const [aE, cE, dE] = [await enc(alice, 500), await enc(carol, 310), await enc(dave, 200)];
const createTx = await C(bob).createEdition("Black Diamond — Edition of 2", 300n, 22, 2, { gasLimit: 2500000n });
await createTx.wait();
const id = Number(await C(alice).auctionCount()) - 1;
log(`Bob created edition #${id} supply 2`, createTx.hash);
for (const [name, w, e] of [["Alice 500", alice, aE], ["Carol 310", carol, cE], ["Dave 200", dave, dE]]) {
  const tx = await C(w).bid(id, e.encryptedValues[0], e.inputProof, { gasLimit: 4000000n });
  await tx.wait(); log(`${name} sealed`, tx.hash);
}
const a = await C(alice).getAuction(id);
const wait = Number(a[2]) * 1000 - Date.now() + 4000;
console.log(`Waiting ${Math.ceil(wait / 1000)}s…`);
await new Promise((r) => setTimeout(r, Math.max(0, wait)));
const closeTx = await C(alice).closeAuction(id, { gasLimit: 3000000n }); await closeTx.wait();
log("closeAuction — bids marked decryptable", closeTx.hash);
const [handles] = await C(alice).editionRevealHandles(id);
const sdk = sdkFor(alice);
const { clearValues, abiEncodedClearValues, decryptionProof } = await sdk.decryption.decryptPublicValues(handles);
console.log("KMS decrypt:", Object.values(clearValues).map(String).join(" · "));
const finTx = await C(alice).finalizeEdition(id, abiEncodedClearValues, decryptionProof, { gasLimit: 4000000n });
await finTx.wait(); log("finalizeEdition — proof verified, NFTs minted", finTx.hash);
for (const [name, w] of [["Alice winner", alice], ["Carol winner", carol], ["Dave loser", dave]]) {
  const tx = await C(w).claimRefund(id, { gasLimit: 1500000n }); await tx.wait();
  log(`${name} refund`, tx.hash);
}
const final = await C(alice).getAuction(id);
console.log("\n=== EDITION FINAL ===");
console.log("clearing price:", String(final[7]), String(final[7]) === "200" ? "✓ uniform price = first losing bid" : "✗ expected 200");
console.log("minted:", String(final[11]), "| trait:", String(final[8]), "| supply:", String(final[10]));
console.log("nftCount:", String(await C(alice).nftCount()));
for (let i = 0; i < Number(await C(alice).nftCount()); i++) {
  const n = await C(alice).getNFT(i);
  console.log(`NFT #${i} owner ${n[0]} image ${n[1]} trait ${n[2]} auction ${n[3]}`);
}
const bobHandle = await C(bob).purseOf(bob.address);
const bobVals = await sdkFor(bob).decryption.decryptValues([{ encryptedValue: bobHandle, contractAddress: CONTRACT }]);
console.log("Bob seller purse:", String(bobVals[bobHandle]), "(1000 + 2x200 clearing = 1400 expected)");
const aliceHandle = await C(alice).purseOf(alice.address);
const aliceVals = await sdk.decryption.decryptValues([{ encryptedValue: aliceHandle, contractAddress: CONTRACT }]);
console.log("Alice purse:", String(aliceVals[aliceHandle]), "(1000 + 3000 bought − 200 clearing ± trait)");
