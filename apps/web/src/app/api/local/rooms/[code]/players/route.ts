import { NextResponse } from "next/server";
import { LocalModeError, listLocalRoomPlayers } from "@/lib/local-mode/service";

type RouteContext = {
  params: Promise<{ code: string }>;
};

export async function GET(_request: Request, context: RouteContext) {
  const { code } = await context.params;

  try {
    const room = await listLocalRoomPlayers(code);

    return NextResponse.json({
      roomCode: room.roomCode,
      players: room.players,
    });
  } catch (error) {
    if (error instanceof LocalModeError) {
      return NextResponse.json(
        { error: error.message, code: error.code },
        { status: error.status },
      );
    }

    return NextResponse.json({ error: "Failed to load players." }, { status: 500 });
  }
}
