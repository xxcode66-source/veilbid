import { Eye, EyeOff, Lock, ShieldCheck } from "lucide-react";
import { Modal } from "../ui/Ui";
import { useStore } from "../../store/useStore";
import { CipherText } from "../effects/Effects";

const ROWS: Array<[string, string]> = [
  ["Alice bids 420", "bid(0x8f3a…c41e)"],
  ["Bob bids 385", "bid(0x1b9d…07aa)"],
  ["Alice leads with 420", "leader: encrypted"],
  ["Alice has 580 left", "purse: encrypted"],
  ["Carol can snipe at 421", "nobody knows what to beat"],
];

export function PrivacyModal() {
  const { privacyOpen, setPrivacyOpen } = useStore();
  return (
    <Modal open={privacyOpen} onClose={() => setPrivacyOpen(false)} title="Why it's private" wide>
      <p className="mb-6 max-w-2xl leading-relaxed text-[var(--color-dim)]">
        A sealed-bid auction on a transparent chain is broken by design — every bid is public the
        second it lands, so the last bidder always wins by one. VEILBID runs the whole game on
        encrypted state with Zama FHE: the contract compares bids it cannot read.
      </p>
      <div className="grid gap-4 md:grid-cols-2">
        <section className="rounded-3xl border border-[#ff6b7a]/30 bg-[#ff6b7a]/5 p-5" aria-label="Public chain">
          <h3 className="mb-4 flex items-center gap-2 font-[family-name:var(--font-display)] text-lg font-bold text-[#ff8b96]">
            <Eye size={19} /> Public chain — broken game
          </h3>
          <ul className="space-y-2.5 font-mono text-[13px]">
            {ROWS.map(([left]) => (
              <li key={left} className="flex items-center justify-between gap-3 rounded-xl bg-black/30 px-3 py-2.5">
                <span>{left}</span><Eye size={14} className="shrink-0 text-[#ff8b96]" />
              </li>
            ))}
          </ul>
          <p className="mt-4 text-sm text-[#ffb3ba]">Front-running, sniping and collusion are free. The “sealed” bid is theatre.</p>
        </section>
        <section className="rounded-3xl border border-emerald-400/30 bg-emerald-400/5 p-5" aria-label="VEILBID">
          <h3 className="mb-4 flex items-center gap-2 font-[family-name:var(--font-display)] text-lg font-bold text-emerald-300">
            <EyeOff size={19} /> VEILBID — state stays encrypted
          </h3>
          <ul className="space-y-2.5 font-mono text-[13px]">
            {ROWS.map(([, right]) => (
              <li key={right} className="flex items-center justify-between gap-3 rounded-xl bg-black/30 px-3 py-2.5">
                <span className="text-emerald-200">{right}</span><Lock size={14} className="shrink-0 text-emerald-300" />
              </li>
            ))}
          </ul>
          <p className="mt-4 text-sm text-emerald-200/90">
            Bids, purses and the leader are ciphertext. Only the winner and winning price are
            decrypted at the end — verified on-chain with <span className="font-mono">FHE.checkSignatures</span>.
          </p>
        </section>
      </div>
      <div className="glass-soft mt-5 flex flex-wrap items-center gap-3 px-4 py-3.5 text-sm">
        <ShieldCheck size={18} className="text-emerald-300" />
        <span>What the chain actually stores:</span>
        <CipherText length={24} className="font-mono text-emerald-300" />
        <span className="text-[var(--color-faint)]">— an FHE handle, not a number.</span>
      </div>
    </Modal>
  );
}
