import { NextResponse } from "next/server";
import { logger } from "@/lib/logger";
import { LocalModeError } from "./service";

/** Turns any error into the `{ error, code }` payload shared by all local routes. */
export function errorResponse(error: unknown): NextResponse {
  if (error instanceof LocalModeError) {
    return NextResponse.json({ error: error.message, code: error.code }, { status: error.status });
  }

  logger.error("Unexpected local mode error", {
    error: error instanceof Error ? error.stack : String(error),
  });

  return NextResponse.json(
    { error: "Something went wrong. Try again.", code: "INTERNAL_ERROR" },
    { status: 500 },
  );
}

/** Reads `username` from a JSON object body. Returns undefined when it is absent. */
export async function readUsername(request: Request): Promise<string | undefined> {
  const body: unknown = await request.json().catch(() => null);

  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    throw new LocalModeError("Request body must be a JSON object.", 400, "INVALID_BODY");
  }

  const username = "username" in body ? body.username : undefined;

  if (username !== undefined && typeof username !== "string") {
    throw new LocalModeError("Username must be a string.", 400, "INVALID_USERNAME");
  }

  return username;
}
