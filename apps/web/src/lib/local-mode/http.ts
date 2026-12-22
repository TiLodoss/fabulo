import { NextResponse } from "next/server";
import { logger } from "@/lib/logger";
import { isStoryHook } from "@/lib/story/hooks";
import { isStoryTheme } from "@/lib/story/themes";
import type { GameSettings } from "./lobby";
import type { controlRound, castVote, saveSubmission } from "./rounds";
import { LocalModeError } from "./service";

const MAX_ROUNDS = 10;

/** Turns any error into the `{ error, code }` payload shared by all local routes. */
export function errorResponse(error: unknown): NextResponse {
  if (error instanceof LocalModeError) {
    return NextResponse.json({ error: error.message, code: error.code }, { status: error.status });
  }

  logger.error("Unexpected local mode error", {
    error: error instanceof Error ? error.stack : String(error),
  });

  return NextResponse.json(
    { error: "Une erreur est survenue. Réessaie.", code: "INTERNAL_ERROR" },
    { status: 500 },
  );
}

export function invalidBody(message: string): LocalModeError {
  return new LocalModeError(message, 400, "INVALID_BODY");
}

export async function readJsonObject(request: Request): Promise<Record<string, unknown>> {
  const body: unknown = await request.json().catch(() => null);

  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    throw invalidBody("Le corps de la requête doit être un objet JSON.");
  }

  return body as Record<string, unknown>;
}

/** Reads `username` from a JSON object body. Returns undefined when it is absent. */
export async function readUsername(request: Request): Promise<string | undefined> {
  const { username } = await readJsonObject(request);

  if (username !== undefined && typeof username !== "string") {
    throw new LocalModeError("Le nom de joueur doit être du texte.", 400, "INVALID_USERNAME");
  }

  return username;
}

export async function readReady(request: Request): Promise<boolean> {
  const { ready } = await readJsonObject(request);

  if (typeof ready !== "boolean") {
    throw invalidBody("`ready` doit valoir true ou false.");
  }

  return ready;
}

function isIntegerBetween(value: unknown, min: number, max: number): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= min && value <= max;
}

function readRoundNumber({ roundNumber }: Record<string, unknown>): number {
  if (!isIntegerBetween(roundNumber, 1, MAX_ROUNDS)) {
    throw invalidBody("`roundNumber` n’est pas valide.");
  }

  return roundNumber;
}

/** Every setting is optional, and so is the body itself. */
export async function readGameSettings(request: Request): Promise<GameSettings> {
  const isEmpty = (await request.clone().text()) === "";
  const body = isEmpty ? {} : await readJsonObject(request);

  const readSetting = (
    name: Exclude<keyof GameSettings, "storyTheme" | "storyHook">,
    min: number,
    max: number,
  ) => {
    const value = body[name];

    if (value !== undefined && !isIntegerBetween(value, min, max)) {
      throw invalidBody(`\`${name}\` doit être un entier entre ${min} et ${max}.`);
    }

    return value;
  };

  const { storyTheme = null, storyHook = null } = body;

  if (storyTheme !== null && !isStoryTheme(storyTheme)) {
    throw invalidBody("`storyTheme` n’est pas valide.");
  }

  // Only a hook of the theme sent with it: there is none without a theme.
  if (storyHook !== null && !isStoryHook(storyTheme, storyHook)) {
    throw invalidBody("`storyHook` n’est pas valide.");
  }

  return {
    roundCount: readSetting("roundCount", 1, MAX_ROUNDS),
    writingSeconds: readSetting("writingSeconds", 30, 600),
    votingSeconds: readSetting("votingSeconds", 15, 300),
    storyTheme,
    storyHook,
  };
}

export async function readSubmission(
  request: Request,
): Promise<Parameters<typeof saveSubmission>[1]> {
  const body = await readJsonObject(request);
  const { text, final } = body;

  if (typeof text !== "string" || typeof final !== "boolean") {
    throw invalidBody("`text` doit être du texte et `final` valoir true ou false.");
  }

  return { roundNumber: readRoundNumber(body), text, final };
}

export async function readVote(request: Request): Promise<Parameters<typeof castVote>[1]> {
  const body = await readJsonObject(request);
  const { submissionId } = body;

  if (typeof submissionId !== "string") {
    throw invalidBody("`submissionId` doit être du texte.");
  }

  return { roundNumber: readRoundNumber(body), submissionId };
}

export async function readControl(request: Request): Promise<Parameters<typeof controlRound>[1]> {
  const body = await readJsonObject(request);
  const { action, phase } = body;

  if (action !== "pause" && action !== "resume" && action !== "skip") {
    throw invalidBody("`action` doit valoir pause, resume ou skip.");
  }

  if (phase !== "WRITING" && phase !== "VOTING" && phase !== "RESULTS") {
    throw invalidBody("`phase` n’est pas valide.");
  }

  return { action, roundNumber: readRoundNumber(body), phase };
}
