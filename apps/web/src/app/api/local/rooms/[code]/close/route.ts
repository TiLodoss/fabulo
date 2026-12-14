import { NextResponse } from "next/server";
import { requireHostRole, requireRoomScopedSession, toActor } from "@/lib/local-mode/auth";
import { clearLocalModeCookie } from "@/lib/local-mode/cookie";
import { errorResponse } from "@/lib/local-mode/http";
import { closeRoom } from "@/lib/local-mode/lobby";

type RouteContext = {
  params: Promise<{ code: string }>;
};

export async function POST(_request: Request, context: RouteContext) {
  try {
    const { code } = await context.params;
    const session = await requireRoomScopedSession(code);
    requireHostRole(session);

    await closeRoom(toActor(session));

    const response = new NextResponse(null, { status: 204 });
    clearLocalModeCookie(response);
    return response;
  } catch (error) {
    return errorResponse(error);
  }
}
