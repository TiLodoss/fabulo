import { NextResponse } from "next/server";
import { errorResponse } from "@/lib/local-mode/http";
import { listLocalRoomPlayers } from "@/lib/local-mode/service";

type RouteContext = {
  params: Promise<{ code: string }>;
};

export async function GET(_request: Request, context: RouteContext) {
  try {
    const { code } = await context.params;
    return NextResponse.json(await listLocalRoomPlayers(code));
  } catch (error) {
    return errorResponse(error);
  }
}
