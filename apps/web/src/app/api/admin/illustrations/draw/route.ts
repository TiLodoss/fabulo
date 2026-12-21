import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin/auth";
import { adminErrorResponse, readDrawing, type LabDrawing } from "@/lib/admin/illustrations";
import { getStoryProvider } from "@/lib/story/provider";
import { renderDrawing } from "@/lib/story/svg";

/** Draws one illustration. Nothing is stored. */
export async function POST(request: Request) {
  try {
    requireAdmin(request);
    const { section, context } = await readDrawing(request);
    const startedAt = Date.now();
    const drawing = await getStoryProvider().drawIllustration(section, context);

    return NextResponse.json({
      svg: drawing.value,
      image: renderDrawing(drawing.value),
      attempts: drawing.attempts,
      durationMs: Date.now() - startedAt,
      inputTokens: drawing.inputTokens,
      outputTokens: drawing.outputTokens,
    } satisfies LabDrawing);
  } catch (error) {
    return adminErrorResponse(error);
  }
}
