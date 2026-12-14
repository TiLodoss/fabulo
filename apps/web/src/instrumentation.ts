import { getTokenSecret } from "@/lib/local-mode/config";

// Runs once at server start (not during `next build`): fail fast on missing configuration.
export function register(): void {
  getTokenSecret();
}
