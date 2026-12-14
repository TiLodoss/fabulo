import { NextResponse } from "next/server";
import { LocalModeError, createLocalRoom } from "@/lib/local-mode/service";
import { setLocalModeCookie } from "@/lib/local-mode/cookie";

type CreateRoomBody = {
  username?: string;
};

export async function POST(request: Request) {
  let body: CreateRoomBody;

  try {
    body = (await request.json()) as CreateRoomBody;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const username = body.username ?? "Host";

  try {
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
    if (error instanceof LocalModeError) {
      return NextResponse.json(
        { error: error.message, code: error.code },
        { status: error.status },
      );
    }

    return NextResponse.json({ error: "Failed to create room." }, { status: 500 });
  }
}
