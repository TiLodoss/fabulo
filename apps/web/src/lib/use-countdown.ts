import { useEffect, useState } from "react";

/**
 * Time left, ticking locally from `remainingMs` as the server computed it when the state was
 * received (`receivedAt`, local clock). The client clock is never compared with a server date.
 */
export function useCountdown(remainingMs: number, receivedAt: number, isPaused: boolean): number {
  const [now, setNow] = useState(Date.now);

  useEffect(() => {
    if (isPaused) {
      return;
    }

    const interval = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(interval);
  }, [isPaused]);

  if (isPaused) {
    return remainingMs;
  }

  return Math.max(0, remainingMs - (Math.max(now, receivedAt) - receivedAt));
}

export function formatCountdown(ms: number): string {
  const seconds = Math.ceil(ms / 1_000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}
