import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin/auth";
import { adminErrorResponse, type LabConfig } from "@/lib/admin/illustrations";
import { ILLUSTRATION_STYLE } from "@/lib/story/prompts";
import { getStoryProvider } from "@/lib/story/provider";

/** Checks the password, and tells what will draw. */
export async function GET(request: Request) {
  try {
    requireAdmin(request);
    const { name, model, illustrationModel } = getStoryProvider();

    return NextResponse.json({
      provider: name,
      model,
      illustrationModel,
      style: ILLUSTRATION_STYLE,
    } satisfies LabConfig);
  } catch (error) {
    return adminErrorResponse(error);
  }
}
