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
  secureCookies: env === "production",
};

// Read on use rather than at import: `next build` imports every route without runtime secrets.
export function getTokenSecret(): string {
  const secret = process.env["LOCAL_MODE_TOKEN_SECRET"];

  if (secret) {
    return secret;
  }

  if (process.env["NODE_ENV"] === "production") {
    throw new Error("LOCAL_MODE_TOKEN_SECRET must be set in production.");
  }

  return "fabulo-local-mode-dev-secret-change-me";
}
