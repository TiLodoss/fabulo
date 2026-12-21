import { requireRoomScopedSession, toActor } from "@/lib/local-mode/auth";
import { errorResponse } from "@/lib/local-mode/http";
import { getIllustration } from "@/lib/story/final-story";
import { renderDrawing } from "@/lib/story/svg";

type RouteContext = {
  params: Promise<{ code: string; position: string }>;
};

/**
 * A generated SVG, served so that nothing in it can run even if opened directly. `?still=1` gives it
 * without its animations.
 */
export async function GET(request: Request, context: RouteContext) {
  try {
    const { code, position } = await context.params;
    const session = await requireRoomScopedSession(code);
    const svg = await getIllustration(toActor(session), Number(position));

    const still = new URL(request.url).searchParams.get("still") === "1";

    return new Response(renderDrawing(svg, { still }), {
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
