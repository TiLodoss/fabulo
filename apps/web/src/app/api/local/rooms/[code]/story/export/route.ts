import { requireRoomScopedSession, toActor } from "@/lib/local-mode/auth";
import { errorResponse } from "@/lib/local-mode/http";
import { exportStory } from "@/lib/story/final-story";

type RouteContext = {
  params: Promise<{ code: string }>;
};

/** The story as one HTML file to download, readable offline. */
export async function GET(_request: Request, context: RouteContext) {
  try {
    const { code } = await context.params;
    const session = await requireRoomScopedSession(code);
    const html = await exportStory(toActor(session));

    return new Response(html, {
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Content-Disposition": `attachment; filename="fabulo-histoire-${session.roomCode}.html"`,
        "Content-Security-Policy": "default-src 'none'; img-src data:; style-src 'unsafe-inline'",
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    return errorResponse(error);
  }
}
