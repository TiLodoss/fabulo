import { NextResponse } from "next/server";
import { requireAuthenticatedLocalSession } from "@/lib/local-mode/auth";
import { clearLocalModeCookie } from "@/lib/local-mode/cookie";
import { errorResponse } from "@/lib/local-mode/http";
import { LocalModeError } from "@/lib/local-mode/service";

export async function GET() {
  try {
    const session = await requireAuthenticatedLocalSession();

    return NextResponse.json({
      roomCode: session.roomCode,
      sessionExpiresAt: session.expiresAt.toISOString(),
      player: session.player,
    });
  } catch (error) {
    const response = errorResponse(error);

    if (error instanceof LocalModeError && error.code === "LOCAL_SESSION_INVALID") {
      clearLocalModeCookie(response);
    }

    return response;
  }
}
