import { NextResponse } from "next/server";
import { LocalModeError, claimLocalUsername } from "@/lib/local-mode/service";
import { setLocalModeCookie } from "@/lib/local-mode/cookie";

type ClaimUsernameBody = {
  username?: string;
};

type RouteContext = {
  params: Promise<{ code: string }>;
};

export async function POST(request: Request, context: RouteContext) {
  const { code } = await context.params;

  let body: ClaimUsernameBody;

  try {
    body = (await request.json()) as ClaimUsernameBody;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  if (!body.username) {
    return NextResponse.json({ error: "Username is required." }, { status: 400 });
  }

  try {
    const result = await claimLocalUsername({
      roomCode: code,
      username: body.username,
    });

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
    if (error instanceof LocalModeError) {
      return NextResponse.json(
        { error: error.message, code: error.code },
        { status: error.status },
      );
    }

    return NextResponse.json({ error: "Failed to claim username." }, { status: 500 });
  }
}
