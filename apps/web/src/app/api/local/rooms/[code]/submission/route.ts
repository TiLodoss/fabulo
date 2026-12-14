import { NextResponse } from "next/server";
import { requireRoomScopedSession, toActor } from "@/lib/local-mode/auth";
import { errorResponse, readSubmission } from "@/lib/local-mode/http";
import { getRoomState } from "@/lib/local-mode/lobby";
import { saveSubmission } from "@/lib/local-mode/rounds";

type RouteContext = {
  params: Promise<{ code: string }>;
};

export async function PUT(request: Request, context: RouteContext) {
  try {
    const { code } = await context.params;
    const session = await requireRoomScopedSession(code);

    await saveSubmission(toActor(session), await readSubmission(request));

    return NextResponse.json(await getRoomState(toActor(session)));
  } catch (error) {
    return errorResponse(error);
  }
}
