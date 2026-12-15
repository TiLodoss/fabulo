import { prisma } from "@fabulo/db";
import { afterEach, describe, expect, it, vi } from "vitest";
import { logger } from "@/lib/logger";
import { GET } from "./route";

describe("GET /api/health", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
  });

  it("answers 200 when the database answers", async () => {
    const response = await GET();

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ status: "ok", database: "ok", version: "dev" });
  });

  it("reports the version of the release image", async () => {
    vi.stubEnv("APP_VERSION", "1.2.3");

    expect(await (await GET()).json()).toMatchObject({ version: "1.2.3" });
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
