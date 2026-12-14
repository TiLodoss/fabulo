import { afterEach, describe, expect, it, vi } from "vitest";

describe("secure cookies", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it.each([
    ["production", "", true],
    ["production", "false", false],
    ["development", "", false],
    ["development", "true", true],
  ])("in %s with LOCAL_MODE_SECURE_COOKIES=%j is %s", async (env, value, expected) => {
    vi.stubEnv("NODE_ENV", env);
    vi.stubEnv("LOCAL_MODE_SECURE_COOKIES", value);
    vi.resetModules();

    const { localModeConfig } = await import("./config");

    expect(localModeConfig.secureCookies).toBe(expected);
  });
});
