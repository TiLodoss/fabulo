import type { NextResponse } from "next/server";
import { localModeConfig } from "./config";

export const LOCAL_MODE_SESSION_COOKIE = "fabulo_local_session";

export function setLocalModeCookie(response: NextResponse, token: string, expiresAt: Date): void {
  response.cookies.set({
    name: LOCAL_MODE_SESSION_COOKIE,
    value: token,
    httpOnly: true,
    sameSite: "lax",
    secure: localModeConfig.secureCookies,
    path: "/",
    expires: expiresAt,
  });
}

export function clearLocalModeCookie(response: NextResponse): void {
  response.cookies.delete(LOCAL_MODE_SESSION_COOKIE);
}
