import { prisma } from "@fabulo/db";
import { NextResponse } from "next/server";
import { logger } from "@/lib/logger";

// Checked on every call (Docker HEALTHCHECK, smoke tests), never prerendered at build time.
export const dynamic = "force-dynamic";

export async function GET() {
  const timestamp = new Date().toISOString();

  try {
    await prisma.$queryRaw`SELECT 1`;
    return NextResponse.json({ status: "ok", database: "ok", timestamp });
  } catch (error) {
    logger.error("Health check failed: database unreachable", {
      error: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json({ status: "error", database: "error", timestamp }, { status: 503 });
  }
}
