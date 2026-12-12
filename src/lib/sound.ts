/** Tiny synthesized sfx (no audio assets). Off by default; toggle in header. */
let ctx: AudioContext | null = null;

function tone(freq: number, at: number, dur: number, type: OscillatorType = "sine", gain = 0.06): void {
  if (!ctx) ctx = new AudioContext();
  const t = ctx.currentTime + at;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(g).connect(ctx.destination);
  osc.start(t);
  osc.stop(t + dur);
}

export function playSfx(kind: "seal" | "reveal" | "coin", enabled: boolean): void {
  if (!enabled) return;
  try {
    if (kind === "seal") { tone(180, 0, 0.18, "triangle", 0.1); tone(90, 0.05, 0.25, "sine", 0.12); }
    if (kind === "reveal") { tone(523, 0, 0.3); tone(659, 0.12, 0.3); tone(784, 0.24, 0.5); }
    if (kind === "coin") { tone(988, 0, 0.12, "square", 0.03); tone(1319, 0.09, 0.3, "square", 0.03); }
  } catch {
    /* audio unavailable — stay silent */
  }
}
