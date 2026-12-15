import { prisma } from "@fabulo/db";
import { NextResponse } from "next/server";
import { logger } from "@/lib/logger";

// Checked on every call (Docker HEALTHCHECK, smoke tests), never prerendered at build time.
export const dynamic = "force-dynamic";

export async function GET() {
  const timestamp = new Date().toISOString();
  // Set in the release image, so that a deployment can be checked to run the promoted version.
  const version = process.env["APP_VERSION"] ?? "dev";

  try {
    await prisma.$queryRaw`SELECT 1`;
    return NextResponse.json({ status: "ok", database: "ok", version, timestamp });
  } catch (error) {
    logger.error("Health check failed: database unreachable", {
      error: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json(
      { status: "error", database: "error", version, timestamp },
      { status: 503 },
    );
  }
}
