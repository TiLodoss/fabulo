import { requireRoomScopedSession, toActor } from "@/lib/local-mode/auth";
import { errorResponse } from "@/lib/local-mode/http";
import { getIllustration } from "@/lib/story/final-story";

type RouteContext = {
  params: Promise<{ code: string; position: string }>;
};

/** A generated SVG, served so that nothing in it can run even if opened directly. */
export async function GET(_request: Request, context: RouteContext) {
  try {
    const { code, position } = await context.params;
    const session = await requireRoomScopedSession(code);
    const svg = await getIllustration(toActor(session), Number(position));

    return new Response(svg, {
      headers: {
        "Content-Type": "image/svg+xml",
        "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; sandbox",
        "X-Content-Type-Options": "nosniff",
        // The URL in the state changes with the illustration.
        "Cache-Control": "private, max-age=86400",
      },
    });
  } catch (error) {
    return errorResponse(error);
  }
}
