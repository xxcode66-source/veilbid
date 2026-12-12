import { create } from "zustand";
import { toast } from "sonner";
import { CHAIN_ID, isContractConfigured } from "../lib/abi";
import { friendlyError } from "../lib/errors";
import { connectWallet, injected, switchToSepolia } from "../lib/wallet";
import { demo, DEMO_ME } from "../lib/demo";
import * as chain from "../lib/contract";
import { decryptOwnValue, encryptBid, publicDecryptHandles, publicDecryptReveal, resetFheSdk } from "../lib/fhe";
import type { Auction, Route } from "../lib/types";
import { hashToRoute, routeToHash } from "../lib/types";

export type BidStage = "idle" | "encrypting" | "signing" | "broadcasting" | "sealed";
export type RevealStage = "idle" | "closing" | "decrypting" | "verifying" | "done";

interface State {
  route: Route;
  demoMode: boolean;
  address: string | null;
  chainId: number | null;
  connecting: boolean;
  auctions: Auction[];
  loadingAuctions: boolean;
  hasPurse: boolean;
  purseHandle: string | null;
  purseChips: number | null; // only ever the connected user's own decrypted value
  lotsWon: number;
  dailyStreak: number;
  buyBonusPct: number;
  myBids: Record<number, number>; // own decrypted bids only
  bidStage: BidStage;
  revealStage: RevealStage;
  createOpen: boolean;
  privacyOpen: boolean;
  soundOn: boolean;
  fheReady: boolean;

  navigate: (r: Route) => void;
  setDemoMode: (on: boolean) => Promise<void>;
  connect: () => Promise<void>;
  disconnect: () => void;
  switchNetwork: () => Promise<void>;
  refresh: () => Promise<void>;
  claimPurse: () => Promise<void>;
  buyChips: (ethAmount: string) => Promise<void>;
  revealPurse: () => Promise<void>;
  createAuction: (lot: string, durationSeconds: number, imageId: number, supply?: number) => Promise<number | null>;
  placeBid: (id: number, amount: number) => Promise<boolean>;
  revealMyBid: (id: number) => Promise<void>;
  runReveal: (id: number) => Promise<void>;
  claimRefund: (id: number) => Promise<void>;
  setCreateOpen: (open: boolean) => void;
  setPrivacyOpen: (open: boolean) => void;
  toggleSound: () => void;
}

const wrongNetwork = (s: State) => !s.demoMode && s.chainId !== null && s.chainId !== CHAIN_ID;
export const selectWrongNetwork = wrongNetwork;

export const useStore = create<State>((set, get) => ({
  route: hashToRoute(window.location.hash),
  demoMode: !isContractConfigured,
  address: null,
  chainId: null,
  connecting: false,
  auctions: [],
  loadingAuctions: true,
  hasPurse: false,
  purseHandle: null,
  purseChips: null,
  lotsWon: 0,
  dailyStreak: 0,
  buyBonusPct: 0,
  myBids: {},
  bidStage: "idle",
  revealStage: "idle",
  createOpen: false,
  privacyOpen: false,
  soundOn: false,
  fheReady: false,

  navigate: (r) => {
    window.location.hash = routeToHash(r);
    set({ route: r });
    window.scrollTo({ top: 0, behavior: "smooth" });
  },
  setCreateOpen: (createOpen) => set({ createOpen }),
  setPrivacyOpen: (privacyOpen) => set({ privacyOpen }),
  toggleSound: () => set((s) => ({ soundOn: !s.soundOn })),

  setDemoMode: async (on) => {
    if (on) demo.reset();
    set({ demoMode: on, purseChips: null, myBids: {}, bidStage: "idle", revealStage: "idle" });
    if (on && !get().address) set({ address: DEMO_ME, chainId: CHAIN_ID });
    await get().refresh();
    toast(on ? "Demo mode on — a 5-minute Cursed Crown auction is live." : "Demo mode off — on-chain Sepolia mode.");
  },

  connect: async () => {
    set({ connecting: true });
    try {
      const { address, chainId } = await connectWallet();
      set({ address, chainId, demoMode: false, purseChips: null, myBids: {} });
      toast.success("Wallet connected. Your purse stays encrypted — even from us.");
      await get().refresh();
    } catch (err) {
      toast.error(friendlyError(err));
    } finally {
      set({ connecting: false });
    }
  },

  disconnect: () => {
    resetFheSdk();
    set({ address: get().demoMode ? DEMO_ME : null, purseChips: null, myBids: {}, hasPurse: false, lotsWon: 0 });
  },

  switchNetwork: async () => {
    try {
      await switchToSepolia();
      const eth = injected();
      const hex = eth ? ((await eth.request({ method: "eth_chainId" })) as string) : "0x0";
      set({ chainId: parseInt(hex, 16) });
      await get().refresh();
    } catch (err) {
      toast.error(friendlyError(err));
    }
  },

  refresh: async () => {
    const s = get();
    set({ loadingAuctions: true });
    try {
      if (s.demoMode) {
        const ps = demo.purseState();
        const auctions = demo.list();
        notifyRivalBids(s.auctions, auctions);
        set({ auctions, hasPurse: ps.hasPurse, lotsWon: ps.lotsWon, dailyStreak: ps.daily.streak, buyBonusPct: ps.daily.bonusPct, loadingAuctions: false });
        return;
      }
      if (!isContractConfigured) {
        set({ auctions: [], loadingAuctions: false });
        return;
      }
      const auctions = await chain.fetchAuctions(s.address);
      notifyRivalBids(s.auctions, auctions);
      set({ auctions, loadingAuctions: false });
      if (s.address && s.chainId === CHAIN_ID) {
        const ps = await chain.fetchPurseState(s.address);
        set({ hasPurse: ps.hasPurse, purseHandle: ps.handle, lotsWon: ps.lotsWon, dailyStreak: ps.daily.streak, buyBonusPct: ps.daily.bonusPct });
      }
    } catch (err) {
      set({ loadingAuctions: false });
      if (!s.demoMode && isContractConfigured) toast.error(`Couldn't load auctions: ${friendlyError(err)}`);
    }
  },

  claimPurse: async () => {
    const s = get();
    try {
      if (s.demoMode) await demo.claimPurse();
      else await chain.txClaimPurse();
      toast.success("1,000 chips sealed into your purse. Nobody can see the balance — not even the contract's creator.");
      await get().refresh();
    } catch (err) {
      toast.error(friendlyError(err));
    }
  },

  buyChips: async (ethAmount) => {
    const s = get();
    try {
      const chips = Math.floor(Number(ethAmount) * chain.CHIPS_PER_ETH * (100 + s.buyBonusPct) / 100);
      if (s.demoMode) {
        const r = await demo.buyChips(Number(ethAmount));
        toast.success(`+${r.chips.toLocaleString()} chips sealed into your purse — streak day ${r.streak}.`);
      } else {
        await chain.txBuyChips(ethAmount);
        toast.success(`+${chips.toLocaleString()} chips sealed into your encrypted purse.`);
      }
      set({ purseChips: null });
      await get().refresh();
    } catch (err) {
      toast.error(friendlyError(err));
    }
  },

  revealPurse: async () => {
    const s = get();
    try {
      let chips: number;
      if (s.demoMode) {
        chips = await demo.decryptPurse();
      } else {
        if (!s.address || !s.purseHandle) throw new Error("No purse handle yet — claim your purse first.");
        set({ fheReady: false });
        chips = Number(await decryptOwnValue(s.address, s.purseHandle));
        set({ fheReady: true });
      }
      set({ purseChips: chips });
    } catch (err) {
      toast.error(friendlyError(err));
    }
  },

  createAuction: async (lot, durationSeconds, imageId, supply = 1) => {
    const s = get();
    try {
      let id: number | null = null;
      if (s.demoMode) id = await demo.createAuction(lot, durationSeconds, imageId, supply);
      else if (supply > 1) await chain.txCreateEdition(lot, durationSeconds, imageId, supply);
      else await chain.txCreateAuction(lot, durationSeconds, imageId);
      toast.success(`“${lot}” is on the block. Every chip it sells for lands in your purse.`);
      await get().refresh();
      if (id === null) id = get().auctions[0]?.id ?? null;
      return id;
    } catch (err) {
      toast.error(friendlyError(err));
      return null;
    }
  },

  placeBid: async (id, amount) => {
    const s = get();
    try {
      set({ bidStage: "encrypting" });
      if (s.demoMode) {
        await new Promise((r) => setTimeout(r, 1100)); // FHE encryption beat
        set({ bidStage: "signing" });
        await new Promise((r) => setTimeout(r, 600));
        set({ bidStage: "broadcasting" });
        await demo.bid(id, amount);
      } else {
        if (!s.address) throw new Error("Connect your wallet first.");
        const { handle, inputProof } = await encryptBid(s.address, amount);
        set({ bidStage: "signing" });
        const pending = chain.txBid(id, handle, inputProof);
        set({ bidStage: "broadcasting" });
        await pending;
      }
      set({ bidStage: "sealed", purseChips: null });
      toast.success("Bid sealed. On-chain it's ciphertext — no amount, no leader, no tell.");
      await get().refresh();
      return true;
    } catch (err) {
      set({ bidStage: "idle" });
      toast.error(friendlyError(err));
      return false;
    }
  },

  revealMyBid: async (id) => {
    const s = get();
    try {
      let amount: number | null;
      if (s.demoMode) amount = await demo.myBidAmount(id);
      else {
        if (!s.address) throw new Error("Connect your wallet first.");
        const handle = await chain.fetchMyBidHandle(id, s.address);
        amount = Number(await decryptOwnValue(s.address, handle));
      }
      if (amount !== null) set((st) => ({ myBids: { ...st.myBids, [id]: amount } }));
    } catch (err) {
      toast.error(friendlyError(err));
    }
  },

  runReveal: async (id) => {
    const s = get();
    const auction = s.auctions.find((a) => a.id === id);
    if (!auction) return;
    try {
      if (!auction.closed) {
        set({ revealStage: "closing" });
        if (s.demoMode) await demo.close(id);
        else await chain.txClose(id);
        await get().refresh();
      }
      set({ revealStage: "decrypting" });
      if (s.demoMode) {
        await demo.finalize(id);
      } else if (auction.supply > 1) {
        if (!s.address) throw new Error("Connect your wallet to run the reveal.");
        const handles = await chain.fetchEditionHandles(id);
        const { abiEncodedClearValues, decryptionProof } = await publicDecryptHandles(s.address, handles);
        set({ revealStage: "verifying" });
        await chain.txFinalizeEdition(id, abiEncodedClearValues, decryptionProof);
      } else {
        if (!s.address) throw new Error("Connect your wallet to run the reveal.");
        const handles = await chain.fetchRevealHandles(id);
        // ORDER MATTERS: [price, leader, trait]
        const { abiEncodedClearValues, decryptionProof } = await publicDecryptReveal(
          s.address, handles.price, handles.leader, handles.trait,
        );
        set({ revealStage: "verifying" });
        await chain.txFinalize(id, abiEncodedClearValues, decryptionProof);
      }
      set({ revealStage: "done" });
      await get().refresh();
    } catch (err) {
      set({ revealStage: "idle" });
      toast.error(friendlyError(err));
      await get().refresh();
    }
  },

  claimRefund: async (id) => {
    const s = get();
    try {
      if (s.demoMode) {
        const back = await demo.refund(id);
        toast.success(`${back.toLocaleString()} chips returned to your encrypted purse.`);
      } else {
        await chain.txRefund(id);
        toast.success("Refund claimed — chips are back in your encrypted purse.");
      }
      set({ purseChips: null });
      await get().refresh();
    } catch (err) {
      toast.error(friendlyError(err));
    }
  },
}));

/** The tension feed: when a rival seals a bid on a lot you're watching or
 *  contesting, you feel it — but never learn the amount. */
let firstLoad = true;
function notifyRivalBids(prev: Auction[], next: Auction[]): void {
  if (firstLoad) { firstLoad = false; return; }
  const before = new Map(prev.map((a) => [a.id, a.bidCount]));
  for (const a of next) {
    const was = before.get(a.id);
    if (was !== undefined && a.bidCount > was && !a.finalized && a.endTime * 1000 > Date.now()) {
      toast(`A rival just sealed a bid on “${a.lot}”. ${a.bidCount} sealed bids — amounts unknown.`, { icon: "🕯️" });
    }
  }
}

/** Wallet lifecycle listeners + hash routing + polling. Call once. */
export function initStore(): () => void {
  const s = useStore.getState();
  if (s.demoMode && !s.address) useStore.setState({ address: DEMO_ME, chainId: CHAIN_ID });
  void s.refresh();

  const onHash = () => useStore.setState({ route: hashToRoute(window.location.hash) });
  window.addEventListener("hashchange", onHash);
  const onDemo = () => void useStore.getState().refresh();
  window.addEventListener("veilbid:demo-refresh", onDemo);

  const eth = injected();
  const onAccounts = (...args: never[]) => {
    const accounts = args[0] as unknown as string[];
    resetFheSdk();
    useStore.setState({
      address: accounts[0] ?? null, purseChips: null, myBids: {}, hasPurse: false, lotsWon: 0,
    });
    void useStore.getState().refresh();
  };
  const onChain = (...args: never[]) => {
    useStore.setState({ chainId: parseInt(args[0] as unknown as string, 16) });
    void useStore.getState().refresh();
  };
  eth?.on?.("accountsChanged", onAccounts);
  eth?.on?.("chainChanged", onChain);

  const poll = window.setInterval(() => {
    if (document.visibilityState === "visible") void useStore.getState().refresh();
  }, 15000);

  return () => {
    window.removeEventListener("hashchange", onHash);
    window.removeEventListener("veilbid:demo-refresh", onDemo);
    eth?.removeListener?.("accountsChanged", onAccounts);
    eth?.removeListener?.("chainChanged", onChain);
    window.clearInterval(poll);
  };
}
