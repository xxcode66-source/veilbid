/**
 * Zama FHE layer.
 *
 * Docs check (Dec 2026): @zama-fhe/relayer-sdk is deprecated; the official
 * docs now point to @zama-fhe/sdk (createConfig from /ethers, web()
 * transport, sepolia preset). Per the brief ("if the prompt conflicts with
 * the docs, the docs win") this file uses the new SDK:
 *   - encrypt:            sdk.encrypt({ values:[{value,type:"euint64"}], contractAddress, userAddress })
 *   - user decrypt:       sdk.decryption.decryptValues([{ encryptedValue, contractAddress }])
 *                         (transport keypair + EIP-712 permit are assembled and
 *                          cached by the SDK — the user signs once per permit TTL)
 *   - public decrypt:     sdk.decryption.decryptPublicValues([h1, h2])
 *                         -> { clearValues, abiEncodedClearValues, decryptionProof }
 * The SDK is dynamically imported so the landing page paints before the
 * WASM bundle loads.
 */
import { CONTRACT_ADDRESS } from "./abi";
import { injected } from "./wallet";

type ZamaSdk = Awaited<ReturnType<typeof createSdk>>;

let sdkPromise: Promise<ZamaSdk> | null = null;
let sdkAccount: string | null = null;

async function createSdk() {
  const eth = injected();
  if (!eth) throw new Error("Connect a wallet first — FHE operations need your signer.");
  const [{ ZamaSDK }, { createConfig }, { web }, { sepolia }] = await Promise.all([
    import("@zama-fhe/sdk"),
    import("@zama-fhe/sdk/ethers"),
    import("@zama-fhe/sdk/web"),
    import("@zama-fhe/sdk/chains"),
  ]);
  const config = createConfig({
    chains: [sepolia],
    ethereum: eth as never,
    relayers: { [sepolia.id]: web() },
  });
  return new ZamaSDK(config);
}

/** Init once per account, cache the instance. */
export function getFheSdk(account: string): Promise<ZamaSdk> {
  if (!sdkPromise || sdkAccount !== account) {
    sdkAccount = account;
    sdkPromise = createSdk().catch((err: unknown) => {
      sdkPromise = null;
      throw err;
    });
  }
  return sdkPromise;
}

export function resetFheSdk(): void {
  sdkPromise = null;
  sdkAccount = null;
}

/** Encrypt a bid amount for DarkAuctionHouse. Returns handle + input proof. */
export async function encryptBid(
  account: string,
  amount: number,
): Promise<{ handle: string; inputProof: string }> {
  const sdk = await getFheSdk(account);
  const { encryptedValues, inputProof } = await sdk.encrypt({
    values: [{ value: BigInt(amount), type: "euint64" }],
    contractAddress: CONTRACT_ADDRESS as `0x${string}`,
    userAddress: account as `0x${string}`,
  });
  const handle = encryptedValues[0];
  if (!handle) throw new Error("Encryption returned no handle.");
  return { handle: String(handle), inputProof: String(inputProof) };
}

/**
 * Decrypt one of the connected user's own handles (purse / own bid).
 * The SDK caches the EIP-712 permit, so repeat calls don't re-prompt.
 */
export async function decryptOwnValue(account: string, handle: string): Promise<bigint> {
  if (/^0x0{64}$/i.test(handle)) return 0n;
  const sdk = await getFheSdk(account);
  const values = await sdk.decryption.decryptValues([
    { encryptedValue: handle as `0x${string}`, contractAddress: CONTRACT_ADDRESS as `0x${string}` },
  ]);
  const v = values[handle as `0x${string}`];
  if (v === undefined) throw new Error("Decryption returned no value for this handle.");
  return BigInt(v as bigint);
}

export interface PublicReveal {
  abiEncodedClearValues: string;
  decryptionProof: string;
}

/**
 * Publicly decrypt the reveal handles IN ORDER [price, leader, trait] and
 * return the payload finalizeAuction verifies on-chain via
 * FHE.checkSignatures. Order matters — do not reorder.
 */
export async function publicDecryptHandles(
  account: string,
  handles: string[],
): Promise<PublicReveal> {
  const sdk = await getFheSdk(account);
  const { abiEncodedClearValues, decryptionProof } = await sdk.decryption.decryptPublicValues(
    handles as `0x${string}`[],
  );
  return { abiEncodedClearValues, decryptionProof };
}

export async function publicDecryptReveal(
  account: string,
  priceHandle: string,
  leaderHandle: string,
  traitHandle: string,
): Promise<PublicReveal> {
  const sdk = await getFheSdk(account);
  const { abiEncodedClearValues, decryptionProof } = await sdk.decryption.decryptPublicValues([
    priceHandle as `0x${string}`,
    leaderHandle as `0x${string}`,
    traitHandle as `0x${string}`,
  ]);
  return {
    abiEncodedClearValues: String(abiEncodedClearValues),
    decryptionProof: String(decryptionProof),
  };
}
