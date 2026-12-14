import { LOCAL_MODE_SESSION_COOKIE } from "@/lib/local-mode/cookie";

// Stands in for `next/headers`, which only works inside a Next.js request:
// vi.mock("next/headers", () => import("@/test/local-mode/next-headers"));

const jar = new Map<string, { value: string }>();

export async function cookies() {
  return jar;
}

export function signIn(token: string): void {
  jar.set(LOCAL_MODE_SESSION_COOKIE, { value: token });
}

export function signOut(): void {
  jar.clear();
}
