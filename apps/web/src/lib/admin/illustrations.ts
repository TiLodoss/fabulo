import type { NextResponse } from "next/server";
import { errorResponse, invalidBody, readJsonObject } from "@/lib/local-mode/http";
import { LocalModeError } from "@/lib/local-mode/service";
import { ILLUSTRATION_MODELS, isIllustrationModelKey } from "@/lib/story/models";
import { isSafeSvg } from "@/lib/story/svg";
import { isStoryTheme, type StoryTheme } from "@/lib/story/themes";
import {
  GenerationError,
  type ComposedStory,
  type DrawingContext,
  type StoryPiece,
  type StorySectionInput,
} from "@/lib/story/types";

export const MAX_PASSAGES = 10;

type Diagnostics = {
  attempts: number;
  durationMs: number;
  inputTokens: number;
  outputTokens: number;
};

/** Answer of `GET /api/admin/illustrations`. */
export type LabConfig = {
  provider: string;
  model: string | null;
  illustrationModel: string | null;
  style: string;
};
/** Answer of `POST /api/admin/illustrations/story`. */
export type LabStory = ComposedStory & Diagnostics;
/** Answer of `POST /api/admin/illustrations/draw`: as drawn (for a reference), and as shown. */
export type LabDrawing = { svg: string; image: string } & Diagnostics;

/** Unlike in a game, nothing is made offline instead: the admin wants to know what failed. */
export function adminErrorResponse(error: unknown): NextResponse {
  return errorResponse(
    error instanceof GenerationError
      ? new LocalModeError(
          `La génération a échoué (${error.code}, ${error.attempts} essai${error.attempts > 1 ? "s" : ""}).`,
          502,
          error.code,
        )
      : error,
  );
}

function readText(body: Record<string, unknown>, name: string, max: number): string {
  const value = body[name] ?? "";

  if (typeof value !== "string" || value.length > max) {
    throw invalidBody(`\`${name}\` doit être un texte d’au plus ${max} caractères.`);
  }

  return value.trim();
}

/** Reads the passages as the winning pieces of a game. */
export async function readPassages(
  request: Request,
): Promise<{ pieces: StoryPiece[]; theme: StoryTheme | null }> {
  const { passages, theme = null } = await readJsonObject(request);

  if (
    !Array.isArray(passages) ||
    passages.length === 0 ||
    passages.length > MAX_PASSAGES ||
    !passages.every((text) => typeof text === "string" && text.trim() && text.length <= 2_000)
  ) {
    throw invalidBody(`\`passages\` doit contenir de 1 à ${MAX_PASSAGES} textes.`);
  }

  if (theme !== null && !isStoryTheme(theme)) {
    throw invalidBody("`theme` n’est pas valide.");
  }

  return {
    pieces: passages.map((text: string, index) => ({
      roundNumber: index + 1,
      submissionId: `admin-${index + 1}`,
      author: "",
      text: text.trim(),
    })),
    theme,
  };
}

export async function readDrawing(
  request: Request,
): Promise<{ section: StorySectionInput; context: DrawingContext }> {
  const body = await readJsonObject(request);
  const imagePrompt = readText(body, "imagePrompt", 2_000);
  const { reference = null, model = null } = body;

  if (!imagePrompt) {
    throw invalidBody("`imagePrompt` ne peut pas être vide.");
  }

  if (reference !== null && (typeof reference !== "string" || !isSafeSvg(reference))) {
    throw invalidBody("`reference` doit être un dessin déjà généré.");
  }

  if (model !== null && !isIllustrationModelKey(model)) {
    throw invalidBody("`model` n’est pas valide.");
  }

  return {
    section: { imagePrompt, text: readText(body, "text", 2_000) },
    context: {
      artDirection: readText(body, "artDirection", 5_000) || null,
      reference,
      style: readText(body, "style", 10_000) || undefined,
      model: model
        ? { id: ILLUSTRATION_MODELS[model].id, fast: ILLUSTRATION_MODELS[model].fast }
        : undefined,
    },
  };
}
