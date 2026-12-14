import { NextResponse } from "next/server";
import { requireRoomScopedSession, toActor } from "@/lib/local-mode/auth";
import { errorResponse } from "@/lib/local-mode/http";
import { getRoomState } from "@/lib/local-mode/lobby";

type RouteContext = {
  params: Promise<{ code: string }>;
};

export async function GET(_request: Request, context: RouteContext) {
  try {
    const { code } = await context.params;
    const session = await requireRoomScopedSession(code);

    return NextResponse.json(await getRoomState(toActor(session)));
  } catch (error) {
    return errorResponse(error);
  }
}
