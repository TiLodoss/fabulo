import { NextResponse } from "next/server";
import { requireRoomScopedSession, toActor } from "@/lib/local-mode/auth";
import { errorResponse, readVote } from "@/lib/local-mode/http";
import { getRoomState } from "@/lib/local-mode/lobby";
import { castVote } from "@/lib/local-mode/rounds";

type RouteContext = {
  params: Promise<{ code: string }>;
};

export async function POST(request: Request, context: RouteContext) {
  try {
    const { code } = await context.params;
    const session = await requireRoomScopedSession(code);

    await castVote(toActor(session), await readVote(request));

    return NextResponse.json(await getRoomState(toActor(session)));
  } catch (error) {
    return errorResponse(error);
  }
}
