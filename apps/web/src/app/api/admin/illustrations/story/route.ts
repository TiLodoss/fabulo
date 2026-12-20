import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin/auth";
import { adminErrorResponse, readPassages, type LabStory } from "@/lib/admin/illustrations";
import { getStoryProvider } from "@/lib/story/provider";

/** Composes a story from passages, exactly as at the end of a game. Nothing is stored. */
export async function POST(request: Request) {
  try {
    requireAdmin(request);
    const { pieces, theme } = await readPassages(request);
    const startedAt = Date.now();
    const story = await getStoryProvider().composeStory(pieces, theme);

    return NextResponse.json({
      ...story.value,
      attempts: story.attempts,
      durationMs: Date.now() - startedAt,
      inputTokens: story.inputTokens,
      outputTokens: story.outputTokens,
    } satisfies LabStory);
  } catch (error) {
    return adminErrorResponse(error);
  }
}
