const DEFAULT_SESSION_TTL_MINUTES = 180;
const DEFAULT_ROOM_TTL_MINUTES = 240;

function readPositiveInt(name: string, fallback: number): number {
  const raw = process.env[name];
  if (!raw) {
    return fallback;
  }

  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return fallback;
  }

  return parsed;
}

const env = process.env["NODE_ENV"] ?? "development";

export const localModeConfig = {
  sessionTtlMinutes: readPositiveInt("LOCAL_MODE_SESSION_TTL_MINUTES", DEFAULT_SESSION_TTL_MINUTES),
  roomTtlMinutes: readPositiveInt("LOCAL_MODE_ROOM_TTL_MINUTES", DEFAULT_ROOM_TTL_MINUTES),
  tokenSecret:
    process.env["LOCAL_MODE_TOKEN_SECRET"] ??
    (env === "production" ? "" : "fabulo-local-mode-dev-secret-change-me"),
  secureCookies: env === "production",
};

if (!localModeConfig.tokenSecret) {
  throw new Error("LOCAL_MODE_TOKEN_SECRET must be set in production.");
}
