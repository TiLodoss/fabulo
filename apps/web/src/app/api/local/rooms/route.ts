import { NextResponse } from "next/server";
import { setLocalModeCookie } from "@/lib/local-mode/cookie";
import { errorResponse, readUsername } from "@/lib/local-mode/http";
import { createLocalRoom } from "@/lib/local-mode/service";

// Session bootstrap endpoint; auth not required by design.
export async function POST(request: Request) {
  try {
    const username = (await readUsername(request)) ?? "Host";
    const result = await createLocalRoom({ username });

    const response = NextResponse.json(
      {
        roomCode: result.roomCode,
        roomExpiresAt: result.roomExpiresAt.toISOString(),
        sessionExpiresAt: result.sessionExpiresAt.toISOString(),
        player: result.player,
      },
      { status: 201 },
    );

    setLocalModeCookie(response, result.token, result.sessionExpiresAt);
    return response;
  } catch (error) {
    return errorResponse(error);
  }
}
