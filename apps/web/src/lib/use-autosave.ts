import { useCallback, useEffect, useRef } from "react";

const DEFAULT_DELAY_MS = 800;

/**
 * Saves a text some time after the last change, one request at a time: only the latest text matters,
 * intermediate versions are skipped. `flush` saves at once, for a deadline or a page being hidden.
 */
export function useAutosave(savedText: string, save: (text: string) => Promise<unknown>) {
  const state = useRef({
    latest: savedText,
    saved: savedText,
    isSaving: false,
    timer: undefined as ReturnType<typeof setTimeout> | undefined,
  });
  const saveRef = useRef(save);

  useEffect(() => {
    saveRef.current = save;
  });

  const flush = useCallback(async (): Promise<void> => {
    const current = state.current;
    clearTimeout(current.timer);

    // A save in progress sends the latest text when it is done.
    if (current.isSaving || current.latest === current.saved) {
      return;
    }

    const text = current.latest;
    current.isSaving = true;

    try {
      await saveRef.current(text);
      current.saved = text;
    } catch {
      // Kept unsaved: the next change or flush tries again.
      return;
    } finally {
      current.isSaving = false;
    }

    await flush();
  }, []);

  const change = useCallback(
    (text: string, delayMs = DEFAULT_DELAY_MS): void => {
      const current = state.current;
      current.latest = text;
      clearTimeout(current.timer);
      current.timer = setTimeout(() => void flush(), delayMs);
    },
    [flush],
  );

  // A text typed in a phase must not be sent later, for instance into the next round.
  useEffect(() => () => clearTimeout(state.current.timer), []);

  return { change, flush };
}
