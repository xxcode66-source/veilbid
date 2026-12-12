import { describe, expect, it } from "vitest";
import { auctionStatus, countdown, formatChips, scramble, shortAddress } from "./format";
import { friendlyError } from "./errors";

describe("format helpers", () => {
  it("shortens addresses", () => {
    expect(shortAddress("0x1234567890abcdef1234567890abcdef12345678")).toBe("0x1234…5678");
    expect(shortAddress(null)).toBe("—");
  });
  it("formats chips with separators", () => {
    expect(formatChips(1000)).toBe("1,000");
    expect(formatChips(42n)).toBe("42");
  });
  it("counts down and ends", () => {
    const now = 1_700_000_000_000;
    expect(countdown(now / 1000 + 65, now).label).toBe("01:05");
    expect(countdown(now / 1000 - 5, now).ended).toBe(true);
  });
  it("derives auction status without amounts", () => {
    const now = 1_700_000_000_000;
    const base = { endTime: now / 1000 + 3600, closed: false, finalized: false, winner: null };
    expect(auctionStatus(base, now)).toBe("open");
    expect(auctionStatus({ ...base, endTime: now / 1000 + 120 }, now)).toBe("closing");
    expect(auctionStatus({ ...base, endTime: now / 1000 - 1 }, now)).toBe("awaiting-reveal");
    expect(auctionStatus({ ...base, finalized: true, winner: "0xabc" }, now)).toBe("revealed");
    expect(auctionStatus({ ...base, finalized: true, winner: "0x" + "0".repeat(40) }, now)).toBe("unsold");
  });
  it("scrambles deterministically", () => {
    expect(scramble("veil", 10)).toBe(scramble("veil", 10));
    expect(scramble("veil", 10)).toHaveLength(10);
  });
});

describe("error mapping", () => {
  it("maps contract errors to friendly copy", () => {
    expect(friendlyError(new Error("AlreadyBid"))).toContain("already sealed");
    expect(friendlyError(new Error("NoPurse"))).toContain("Claim your purse");
  });
  it("maps wallet rejection", () => {
    expect(friendlyError({ code: 4001, message: "denied" })).toContain("declined");
  });
  it("never leaks raw revert strings", () => {
    expect(friendlyError(new Error("execution reverted: 0xdeadbeef"))).not.toContain("0xdeadbeef");
  });
});
