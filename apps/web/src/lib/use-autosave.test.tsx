import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useAutosave } from "./use-autosave";

type Pending = { text: string; resolve: () => void; reject: () => void };

function setup(savedText = "") {
  const requests: Pending[] = [];
  const save = vi.fn(
    (text: string) =>
      new Promise<void>((resolve, reject) => {
        requests.push({ text, resolve, reject: () => reject(new Error("offline")) });
      }),
  );
  const { result, unmount } = renderHook(() => useAutosave(savedText, save));
  return { requests, save, result, unmount };
}

describe("useAutosave", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("waits for the typing to pause and saves the last text only", async () => {
    const { result, save } = setup();

    act(() => result.current.change("O"));
    await act(() => vi.advanceTimersByTimeAsync(500));
    act(() => result.current.change("Once"));
    await act(() => vi.advanceTimersByTimeAsync(500));
    expect(save).not.toHaveBeenCalled();

    await act(() => vi.advanceTimersByTimeAsync(300));
    expect(save.mock.calls).toEqual([["Once"]]);
  });

  it("sends one request at a time, then the latest text", async () => {
    const { result, save, requests } = setup();

    act(() => result.current.change("Once"));
    await act(() => vi.advanceTimersByTimeAsync(800));
    act(() => result.current.change("Once upon"));
    act(() => result.current.change("Once upon a time"));
    await act(() => vi.advanceTimersByTimeAsync(800));
    await act(() => result.current.flush());
    expect(save.mock.calls).toEqual([["Once"]]);

    await act(async () => requests[0]!.resolve());
    expect(save.mock.calls).toEqual([["Once"], ["Once upon a time"]]);

    await act(async () => requests[1]!.resolve());
    await act(() => result.current.flush());
    expect(save).toHaveBeenCalledTimes(2);
  });

  it("saves at once on flush, and only what changed since the last save", async () => {
    const { result, save, requests } = setup("Saved");

    await act(() => result.current.flush());
    expect(save).not.toHaveBeenCalled();

    act(() => result.current.change("Saved, then more"));
    act(() => void result.current.flush());
    expect(save.mock.calls).toEqual([["Saved, then more"]]);

    await act(async () => requests[0]!.resolve());
    await act(() => vi.advanceTimersByTimeAsync(1_000));
    expect(save).toHaveBeenCalledTimes(1);
  });

  it("keeps a text whose save failed for the next flush", async () => {
    const { result, save, requests } = setup();

    act(() => result.current.change("Once"));
    act(() => void result.current.flush());
    await act(async () => requests[0]!.reject());
    act(() => void result.current.flush());

    expect(save.mock.calls).toEqual([["Once"], ["Once"]]);
  });

  it("sends nothing once unmounted", async () => {
    const { result, save, unmount } = setup();

    act(() => result.current.change("Once"));
    unmount();
    await act(() => vi.advanceTimersByTimeAsync(1_000));

    expect(save).not.toHaveBeenCalled();
  });
});
