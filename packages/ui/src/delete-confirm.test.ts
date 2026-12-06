import { describe, expect, it } from "vitest";
import { CONFIRM_ARM_DELAY_MS, CONFIRM_REVERT_MS, armedLabel, mayConfirm } from "./delete-confirm";

describe("the two-tap delete's timing", () => {
  it("is 400ms to arm and 5s to revert", () => {
    expect(CONFIRM_ARM_DELAY_MS).toBe(400);
    expect(CONFIRM_REVERT_MS).toBe(5000);
  });

  it("ignores a tap that was never armed", () => {
    expect(mayConfirm(null, 10_000)).toBe(false);
  });

  it("ignores a second tap inside the first 400ms, however close", () => {
    expect(mayConfirm(1000, 1000)).toBe(false);
    expect(mayConfirm(1000, 1050)).toBe(false);
    expect(mayConfirm(1000, 1399)).toBe(false);
  });

  it("accepts a second tap from 400ms on", () => {
    expect(mayConfirm(1000, 1400)).toBe(true);
    expect(mayConfirm(1000, 3000)).toBe(true);
  });

  it("names the row in the armed label", () => {
    expect(armedLabel("0.0617", "BTC", "3 Dec 2026")).toBe("Tap again to delete 0.0617 BTC from 3 Dec 2026");
    // Masked quantity still leaves a specific row.
    expect(armedLabel("••••", "BTC", "3 Dec 2026")).toContain("3 Dec 2026");
  });
});
