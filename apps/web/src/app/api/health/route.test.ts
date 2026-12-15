import { prisma } from "@fabulo/db";
import { afterEach, describe, expect, it, vi } from "vitest";
import { logger } from "@/lib/logger";
import { GET } from "./route";

describe("GET /api/health", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("answers 200 when the database answers", async () => {
    const response = await GET();

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ status: "ok", database: "ok" });
  });

  it("answers 503 when the database fails", async () => {
    vi.spyOn(prisma, "$queryRaw").mockRejectedValue(new Error("unable to open database file"));
    const error = vi.spyOn(logger, "error").mockImplementation(() => {});

    const response = await GET();

    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({ status: "error", database: "error" });
    expect(error).toHaveBeenCalledOnce();
  });
});
