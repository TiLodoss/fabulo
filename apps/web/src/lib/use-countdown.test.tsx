import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { formatCountdown, useCountdown } from "./use-countdown";

describe("useCountdown", () => {
  beforeEach(() => vi.useFakeTimers({ now: 1_000_000 }));
  afterEach(() => vi.useRealTimers());

  it("ticks from the time left at reception", async () => {
    const { result, rerender } = renderHook((props) => useCountdown(...props), {
      initialProps: [10_000, Date.now(), false] as [number, number, boolean],
    });
    expect(result.current).toBe(10_000);

    await act(() => vi.advanceTimersByTimeAsync(3_000));
    expect(result.current).toBe(7_000);

    // A new state from the server is the new reference, even between two ticks.
    await act(() => vi.advanceTimersByTimeAsync(100));
    rerender([9_000, Date.now(), false]);
    expect(result.current).toBe(9_000);

    await act(() => vi.advanceTimersByTimeAsync(20_000));
    expect(result.current).toBe(0);
  });

  it("stands still while paused", async () => {
    const { result } = renderHook(() => useCountdown(10_000, Date.now() - 5_000, true));

    await act(() => vi.advanceTimersByTimeAsync(3_000));

    expect(result.current).toBe(10_000);
  });

  it("formats minutes and seconds, rounding up", () => {
    expect(formatCountdown(120_000)).toBe("2:00");
    expect(formatCountdown(61_001)).toBe("1:02");
    expect(formatCountdown(500)).toBe("0:01");
    expect(formatCountdown(0)).toBe("0:00");
  });
});
