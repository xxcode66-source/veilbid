import { useState } from "react";
import { Gavel, Loader2, Sparkles } from "lucide-react";
import { Modal } from "../ui/Ui";
import { useStore } from "../../store/useStore";
import { RELICS, relicImage } from "../../lib/format";

const PRESETS = [
  { label: "5 min", seconds: 300 },
  { label: "15 min", seconds: 900 },
  { label: "1 hour", seconds: 3600 },
  { label: "24 hours", seconds: 86400 },
];
const IDEAS = ["Cursed Crown", "Whispering Key", "Moonlit Relic", "Dragon's Ledger", "Veil of Echoes", "The Ninth Seal"];

export function CreateAuctionModal() {
  const { createOpen, setCreateOpen, createAuction, navigate, demoMode } = useStore();
  const [lot, setLot] = useState("");
  const [imageId, setImageId] = useState(0);
  const [mode, setMode] = useState<"classic" | "edition">("classic");
  const [supply, setSupply] = useState(10);
  const [duration, setDuration] = useState(300);
  const [customMin, setCustomMin] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    const seconds = customMin ? Math.max(30, Math.round(Number(customMin) * 60)) : duration;
    if (!lot.trim() || !Number.isFinite(seconds)) return;
    setBusy(true);
    const id = await createAuction(lot.trim(), seconds, imageId, mode === "edition" ? supply : 1);
    setBusy(false);
    if (id !== null) {
      setCreateOpen(false);
      setLot("");
      navigate({ name: "auction", id });
    }
  };

  return (
    <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Put a lot on the block">
      <p className="mb-5 text-sm leading-relaxed text-[var(--color-dim)]">
        Anyone can bid — but nobody, including you, will see a single amount until the reveal.
        The lot's hidden trait (Cursed / Hollow / Blessed / Radiant) is sealed by encrypted
        randomness the moment you create it. Not even you know what you're selling —
        and you earn 80% of the sale price in ETH — winners' chips are burned. You can't bid on your own lot.
        {demoMode ? " In Demo mode a rival bid drifts in after a few seconds." : ""}
      </p>
      <span className="mb-1.5 block text-sm font-semibold">Auction type</span>
      <div className="mb-5 grid grid-cols-2 gap-2" role="radiogroup" aria-label="Auction type">
        <button role="radio" aria-checked={mode === "classic"} onClick={() => setMode("classic")}
          className={`rounded-2xl border px-3 py-3 text-left transition ${mode === "classic" ? "border-[#f5c451]/70 bg-[#f5c451]/15" : "border-white/10 hover:border-white/25"}`}>
          <span className="block text-sm font-bold">Classic lot · 1 of 1</span>
          <span className="mt-0.5 block text-xs text-[var(--color-dim)]">One winner mints the relic. Their bid stays secret forever.</span>
        </button>
        <button role="radio" aria-checked={mode === "edition"} onClick={() => setMode("edition")}
          className={`rounded-2xl border px-3 py-3 text-left transition ${mode === "edition" ? "border-[#f5c451]/70 bg-[#f5c451]/15" : "border-white/10 hover:border-white/25"}`}>
          <span className="block text-sm font-bold">Edition drop · top N mint</span>
          <span className="mt-0.5 block text-xs text-[var(--color-dim)]">100 sealed bids, top N win the NFT, all pay one clearing price.</span>
        </button>
      </div>
      {mode === "edition" && (
        <div className="mb-5">
          <label className="mb-1.5 block text-sm font-semibold" htmlFor="supply">Edition size — <span className="text-[#f5c451]">{supply} NFTs</span></label>
          <input id="supply" type="range" min={2} max={25} value={supply} onChange={(e) => setSupply(Number(e.target.value))} className="w-full" aria-label="Edition size" />
          <p className="mt-1 text-xs text-[var(--color-faint)]">Scarcer edition, fiercer sealed war. Bids open only at the reveal to rank the winners.</p>
        </div>
      )}
      <label className="mb-1.5 block text-sm font-semibold" htmlFor="lot-name">Lot name</label>
      <input
        id="lot-name" value={lot} onChange={(e) => setLot(e.target.value)} maxLength={64}
        placeholder="e.g. Cursed Crown" autoFocus
        className="glass-soft w-full px-4 py-3 text-base outline-none placeholder:text-[var(--color-faint)] focus:border-[#f5c451]/50"
        onKeyDown={(e) => { if (e.key === "Enter") void submit(); }}
      />
      <div className="mt-2.5 flex flex-wrap gap-1.5">
        {IDEAS.map((idea) => (
          <button key={idea} onClick={() => setLot(idea)} className="btn-ghost inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs">
            <Sparkles size={11} className="text-[#f5c451]" />{idea}
          </button>
        ))}
      </div>
      <span className="mb-1.5 mt-6 block text-sm font-semibold">Relic artwork <span className="font-normal text-[var(--color-faint)]">— {RELICS[imageId]}</span></span>
      <div className="grid max-h-56 grid-cols-6 gap-1.5 overflow-y-auto pr-1" role="radiogroup" aria-label="Relic artwork">
        {RELICS.map((name, i) => (
          <button
            key={name} role="radio" aria-checked={imageId === i} aria-label={name} title={name}
            onClick={() => { setImageId(i); if (!lot) setLot(name); }}
            className={`overflow-hidden rounded-xl border-2 transition ${imageId === i ? "border-[#f5c451] scale-[1.04]" : "border-transparent opacity-70 hover:opacity-100"}`}
          >
            <img src={relicImage(i)} alt={name} loading="lazy" className="aspect-square w-full object-cover" />
          </button>
        ))}
      </div>
      <span className="mb-1.5 mt-6 block text-sm font-semibold">Duration</span>
      <div className="grid grid-cols-4 gap-2" role="radiogroup" aria-label="Auction duration">
        {PRESETS.map((p) => (
          <button
            key={p.seconds} role="radio" aria-checked={!customMin && duration === p.seconds}
            onClick={() => { setDuration(p.seconds); setCustomMin(""); }}
            className={`rounded-2xl border px-2 py-3 text-sm font-bold transition ${!customMin && duration === p.seconds ? "border-[#f5c451]/70 bg-[#f5c451]/15 text-[#f5c451]" : "border-white/10 text-[var(--color-dim)] hover:text-white"}`}
          >{p.label}</button>
        ))}
      </div>
      <label className="mb-1.5 mt-4 block text-sm font-semibold" htmlFor="custom-min">…or custom minutes</label>
      <input
        id="custom-min" type="number" min={1} max={10080} value={customMin}
        onChange={(e) => setCustomMin(e.target.value)} placeholder="e.g. 3 — great for a demo"
        className="glass-soft w-full px-4 py-3 outline-none placeholder:text-[var(--color-faint)] focus:border-[#f5c451]/50"
      />
      <button onClick={() => void submit()} disabled={busy || !lot.trim()} className="btn-gold mt-6 inline-flex w-full items-center justify-center gap-2 rounded-2xl px-5 py-3.5">
        {busy ? <Loader2 size={18} className="animate-spin" /> : <Gavel size={18} />}
        {busy ? "Opening the lot…" : "Create sealed auction"}
      </button>
    </Modal>
  );
}
