import { NextResponse } from "next/server";
import { requireHostRole, requireRoomScopedSession, toActor } from "@/lib/local-mode/auth";
import { errorResponse, readControl } from "@/lib/local-mode/http";
import { getRoomState } from "@/lib/local-mode/lobby";
import { controlRound } from "@/lib/local-mode/rounds";

type RouteContext = {
  params: Promise<{ code: string }>;
};

export async function POST(request: Request, context: RouteContext) {
  try {
    const { code } = await context.params;
    const session = await requireRoomScopedSession(code);
    requireHostRole(session);

    await controlRound(toActor(session), await readControl(request));

    return NextResponse.json(await getRoomState(toActor(session)));
  } catch (error) {
    return errorResponse(error);
  }
}
