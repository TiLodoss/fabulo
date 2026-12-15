import { NextResponse } from "next/server";
import { requireHostRole, requireRoomScopedSession, toActor } from "@/lib/local-mode/auth";
import { errorResponse } from "@/lib/local-mode/http";
import { getRoomState } from "@/lib/local-mode/lobby";
import { retryStory } from "@/lib/story/final-story";

type RouteContext = {
  params: Promise<{ code: string }>;
};

export async function POST(_request: Request, context: RouteContext) {
  try {
    const { code } = await context.params;
    const session = await requireRoomScopedSession(code);
    requireHostRole(session);

    await retryStory(toActor(session));

    return NextResponse.json(await getRoomState(toActor(session)));
  } catch (error) {
    return errorResponse(error);
  }
}
