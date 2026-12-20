import { NextResponse } from "next/server";
import { setLocalModeCookie } from "@/lib/local-mode/cookie";
import { errorResponse, readUsername } from "@/lib/local-mode/http";
import { LocalModeError, claimLocalUsername } from "@/lib/local-mode/service";

type RouteContext = {
  params: Promise<{ code: string }>;
};

// Session bootstrap endpoint; auth not required by design.
export async function POST(request: Request, context: RouteContext) {
  try {
    const { code } = await context.params;
    const username = await readUsername(request);

    if (!username) {
      throw new LocalModeError("Le nom de joueur est requis.", 400, "INVALID_USERNAME");
    }

    const result = await claimLocalUsername({ roomCode: code, username });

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
