import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { clearLocalModeCookie, LOCAL_MODE_SESSION_COOKIE } from "@/lib/local-mode/cookie";
import { resolveLocalSession } from "@/lib/local-mode/service";

export async function GET() {
  const cookieStore = await cookies();
  const token = cookieStore.get(LOCAL_MODE_SESSION_COOKIE)?.value;

  if (!token) {
    return NextResponse.json({ error: "No local session cookie." }, { status: 401 });
  }

  const session = await resolveLocalSession(token);

  if (!session) {
    const response = NextResponse.json(
      { error: "Local session is invalid or expired.", code: "SESSION_INVALID" },
      { status: 401 },
    );
    clearLocalModeCookie(response);
    return response;
  }

  return NextResponse.json({
    roomCode: session.roomCode,
    sessionExpiresAt: session.expiresAt.toISOString(),
    player: session.player,
  });
}
