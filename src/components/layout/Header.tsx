import { useState } from "react";
import { Check, Copy, ExternalLink, Eye, Lock, Play, ShieldCheck, Volume2, VolumeX, Wallet } from "lucide-react";
import { toast } from "sonner";
import { useStore, selectWrongNetwork } from "../../store/useStore";
import { CONTRACT_ADDRESS, isContractConfigured } from "../../lib/abi";
import { shortAddress } from "../../lib/format";

function Logo() {
  const navigate = useStore((s) => s.navigate);
  return (
    <button onClick={() => navigate({ name: "lobby" })} className="flex items-center gap-2.5" aria-label="VEILBID home">
      <span className="relative grid h-10 w-10 place-items-center rounded-xl border border-[#f5c451]/40 bg-[#f5c451]/10">
        <span className="font-[family-name:var(--font-display)] text-xl font-bold text-[#f5c451]">V</span>
        <Lock size={11} className="absolute -bottom-1 -right-1 rounded-full bg-[#07080d] p-px text-emerald-300" />
      </span>
      <span className="font-[family-name:var(--font-display)] text-lg font-bold tracking-[0.18em]">VEIL<span className="text-[#f5c451]">BID</span></span>
    </button>
  );
}

export function Header() {
  const { route, navigate, address, connecting, connect, demoMode, setDemoMode, setPrivacyOpen, soundOn, toggleSound } = useStore();
  const wrongNetwork = useStore(selectWrongNetwork);
  const switchNetwork = useStore((s) => s.switchNetwork);
  const link = (active: boolean) =>
    `rounded-full px-3.5 py-2 text-sm font-semibold transition ${active ? "bg-white/10 text-white" : "text-[var(--color-dim)] hover:text-white"}`;
  return (
    <header className="sticky top-0 z-40 border-b border-white/5 bg-[#07080d]/75 backdrop-blur-xl">
      <div className="mx-auto flex max-w-7xl items-center gap-2 px-4 py-3 sm:gap-4 sm:px-6">
        <Logo />
        <nav className="ml-2 hidden items-center gap-1 md:flex" aria-label="Primary">
          <button className={link(route.name === "hall" || route.name === "auction")} onClick={() => navigate({ name: "hall" })}>Auction Hall</button>
          <button className={link(route.name === "vault")} onClick={() => navigate({ name: "vault" })}>My Vault</button>
          <button className={link(false)} onClick={() => setPrivacyOpen(true)}>
            <span className="inline-flex items-center gap-1.5"><Eye size={15} /> Why it's private</span>
          </button>
        </nav>
        <div className="ml-auto flex items-center gap-2">
          <button
            onClick={() => void setDemoMode(!demoMode)}
            aria-pressed={demoMode}
            className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-2 text-xs font-bold transition ${demoMode ? "border-[#f5c451]/60 bg-[#f5c451]/15 text-[#f5c451]" : "border-white/10 text-[var(--color-dim)] hover:text-white"}`}
            title="Demo mode: local simulation with a 5-minute auction, perfect for recording"
          >
            <Play size={13} /> Demo{demoMode ? " ON" : ""}
          </button>
          <button onClick={toggleSound} aria-label={soundOn ? "Mute sounds" : "Unmute sounds"} className="btn-ghost hidden rounded-full p-2.5 sm:block">
            {soundOn ? <Volume2 size={16} /> : <VolumeX size={16} />}
          </button>
          {wrongNetwork ? (
            <button onClick={() => void switchNetwork()} className="rounded-full bg-[#ff6b7a]/15 px-4 py-2.5 text-sm font-bold text-[#ff8b96] border border-[#ff6b7a]/40">
              Switch to Sepolia
            </button>
          ) : address && !demoMode ? (
            <button onClick={() => navigate({ name: "vault" })} className="btn-ghost inline-flex items-center gap-2 rounded-full px-4 py-2.5 font-mono text-sm">
              <span className="h-2 w-2 rounded-full bg-emerald-400" />{shortAddress(address)}
            </button>
          ) : (
            <button onClick={() => void connect()} disabled={connecting} className="btn-gold inline-flex items-center gap-2 whitespace-nowrap rounded-full px-4 py-2.5 text-sm">
              <Wallet size={16} />{connecting ? "Connecting…" : "Connect wallet"}
            </button>
          )}
        </div>
      </div>
      <nav className="flex items-center justify-center gap-1 pb-2.5 md:hidden" aria-label="Primary mobile">
        <button className={link(route.name === "hall" || route.name === "auction")} onClick={() => navigate({ name: "hall" })}>Auction Hall</button>
        <button className={link(route.name === "vault")} onClick={() => navigate({ name: "vault" })}>My Vault</button>
        <button className={link(false)} onClick={() => setPrivacyOpen(true)}>Why private</button>
      </nav>
    </header>
  );
}

export function Footer() {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    await navigator.clipboard.writeText(CONTRACT_ADDRESS);
    setCopied(true);
    toast.success("Contract address copied.");
    window.setTimeout(() => setCopied(false), 1600);
  };
  return (
    <footer className="relative z-10 border-t border-white/5 py-8">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-3 px-4 text-sm text-[var(--color-faint)] sm:px-6">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/25 bg-emerald-400/10 px-3 py-1.5 font-semibold text-emerald-300">
          <ShieldCheck size={14} /> Encrypted by Zama FHE · Sepolia
        </span>
        {isContractConfigured ? (
          <span className="inline-flex items-center gap-2 font-mono text-xs">
            DarkAuctionHouse {shortAddress(CONTRACT_ADDRESS)}
            <button onClick={() => void copy()} aria-label="Copy contract address" className="rounded p-1 hover:text-white">{copied ? <Check size={14} /> : <Copy size={14} />}</button>
            <a href={`https://sepolia.etherscan.io/address/${CONTRACT_ADDRESS}`} target="_blank" rel="noreferrer" aria-label="View contract on Etherscan" className="rounded p-1 hover:text-white"><ExternalLink size={14} /></a>
          </span>
        ) : (
          <span className="font-mono text-xs">DarkAuctionHouse address not configured — Demo mode</span>
        )}
        <span className="ml-auto">Sealed bids. Encrypted state. One reveal.</span>
        <span className="w-full text-xs text-[var(--color-faint)]">VEILBID is a hackathon project built for the Zama Developer Program. It is not affiliated with, endorsed by, or sponsored by Zama.</span>
      </div>
    </footer>
  );
}
