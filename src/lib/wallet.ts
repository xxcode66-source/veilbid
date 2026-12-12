import { ethers } from "ethers";
import { CHAIN_ID } from "./abi";

export interface Eip1193Provider {
  request: (args: { method: string; params?: unknown[] }) => Promise<unknown>;
  on?: (event: string, handler: (...args: never[]) => void) => void;
  removeListener?: (event: string, handler: (...args: never[]) => void) => void;
}

declare global {
  interface Window {
    ethereum?: Eip1193Provider;
  }
}

export function injected(): Eip1193Provider | null {
  return typeof window !== "undefined" ? window.ethereum ?? null : null;
}

export function browserProvider(): ethers.BrowserProvider {
  const eth = injected();
  if (!eth) throw new Error("No injected wallet found. Install MetaMask (or another EIP-1193 wallet) to play on-chain.");
  return new ethers.BrowserProvider(eth as ethers.Eip1193Provider);
}

export async function connectWallet(): Promise<{ address: string; chainId: number }> {
  const eth = injected();
  if (!eth) throw new Error("No injected wallet found. Install MetaMask to play on-chain — or flip on Demo mode.");
  const accounts = (await eth.request({ method: "eth_requestAccounts" })) as string[];
  const chainHex = (await eth.request({ method: "eth_chainId" })) as string;
  const address = accounts[0];
  if (!address) throw new Error("Wallet returned no account.");
  return { address: ethers.getAddress(address), chainId: parseInt(chainHex, 16) };
}

export async function switchToSepolia(): Promise<void> {
  const eth = injected();
  if (!eth) throw new Error("No injected wallet found.");
  try {
    await eth.request({ method: "wallet_switchEthereumChain", params: [{ chainId: `0x${CHAIN_ID.toString(16)}` }] });
  } catch (err) {
    const code = (err as { code?: number }).code;
    if (code === 4902) {
      await eth.request({
        method: "wallet_addEthereumChain",
        params: [{
          chainId: `0x${CHAIN_ID.toString(16)}`,
          chainName: "Sepolia",
          nativeCurrency: { name: "Sepolia ETH", symbol: "ETH", decimals: 18 },
          rpcUrls: ["https://ethereum-sepolia-rpc.publicnode.com"],
          blockExplorerUrls: ["https://sepolia.etherscan.io"],
        }],
      });
    } else {
      throw err;
    }
  }
}
