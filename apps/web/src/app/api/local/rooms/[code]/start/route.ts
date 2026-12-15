import { NextResponse } from "next/server";
import { requireHostRole, requireRoomScopedSession, toActor } from "@/lib/local-mode/auth";
import { errorResponse, readGameSettings } from "@/lib/local-mode/http";
import { getRoomState, startGame } from "@/lib/local-mode/lobby";

type RouteContext = {
  params: Promise<{ code: string }>;
};

export async function POST(request: Request, context: RouteContext) {
  try {
    const { code } = await context.params;
    const session = await requireRoomScopedSession(code);
    requireHostRole(session);

    await startGame(toActor(session), await readGameSettings(request));

    return NextResponse.json(await getRoomState(toActor(session)));
  } catch (error) {
    return errorResponse(error);
  }
}
