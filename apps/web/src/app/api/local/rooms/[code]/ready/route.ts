import { NextResponse } from "next/server";
import { requireRoomScopedSession, toActor } from "@/lib/local-mode/auth";
import { errorResponse, readReady } from "@/lib/local-mode/http";
import { getRoomState, setPlayerReady } from "@/lib/local-mode/lobby";

type RouteContext = {
  params: Promise<{ code: string }>;
};

export async function POST(request: Request, context: RouteContext) {
  try {
    const { code } = await context.params;
    const session = await requireRoomScopedSession(code);

    await setPlayerReady(toActor(session), await readReady(request));

    return NextResponse.json(await getRoomState(toActor(session)));
  } catch (error) {
    return errorResponse(error);
  }
}
