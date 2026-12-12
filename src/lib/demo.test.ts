import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { demo } from "./demo";

describe("demo engine — Vickrey + cursed lots", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-12T12:00:00Z"));
    demo.reset();
  });
  afterEach(() => vi.useRealTimers());

  it("never exposes rival amounts or the hidden trait before reveal", () => {
    const lots = demo.list();
    expect(lots.length).toBeGreaterThan(0);
    for (const lot of lots) {
      expect(lot.trait).toBeNull();
      expect(JSON.stringify(lot)).not.toContain("hiddenTrait");
      expect(JSON.stringify(lot)).not.toContain("bids");
    }
  });

  it("winner pays the second-highest bid and reclaims the difference", async () => {
    const claim = demo.claimPurse();
    await vi.advanceTimersByTimeAsync(1000);
    await claim;
    const buy = demo.buyChips(0.001); // +6,000 chips
    await vi.advanceTimersByTimeAsync(1000);
    await buy;
    // Cursed Crown (id 0) has rival bids 1800/2400/3100. Bid 5000 → win, pay 3100.
    const bid = demo.bid(0, 5000);
    await vi.advanceTimersByTimeAsync(1000);
    await bid;
    const purseP = demo.decryptPurse();
    await vi.advanceTimersByTimeAsync(1000);
    expect(await purseP).toBe(2000);

    vi.setSystemTime(new Date("2026-12-12T12:06:00Z")); // past the 5-min deadline
    const close = demo.close(0);
    await vi.advanceTimersByTimeAsync(1000);
    await close;
    const fin = demo.finalize(0);
    await vi.advanceTimersByTimeAsync(2000);
    const result = await fin;
    expect(result.winningBid).toBe(3100); // second price, not 5000
    expect(result.trait).toBeGreaterThanOrEqual(0);
    expect(result.trait).toBeLessThanOrEqual(3);

    const purseBefore = demo.list().length; // sanity
    expect(purseBefore).toBeGreaterThan(0);
    const refund = demo.refund(0);
    await vi.advanceTimersByTimeAsync(1000);
    expect(await refund).toBe(1900); // 5000 − 3100 back
  });

  it("a bid above the purse silently counts as 0", async () => {
    const claim = demo.claimPurse();
    await vi.advanceTimersByTimeAsync(1000);
    await claim;
    const bid = demo.bid(1, 5000);
    await vi.advanceTimersByTimeAsync(1000);
    await bid;
    const mine = demo.myBidAmount(1);
    await vi.advanceTimersByTimeAsync(1000);
    expect(await mine).toBe(0);
  });
});
