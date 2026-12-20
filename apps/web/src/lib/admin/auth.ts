import { createHash, timingSafeEqual } from "node:crypto";
import { LocalModeError } from "@/lib/local-mode/service";

// Read on use rather than at import, like the other settings.
function getAdminPassword(): string | undefined {
  return process.env["FABULO_ADMIN_PASSWORD"] || undefined;
}

/** The admin pages only exist when a password is set: they spend the credits of the API key. */
export function isAdminEnabled(): boolean {
  return getAdminPassword() !== undefined;
}

const digest = (value: string) => createHash("sha256").update(value).digest();

/**
 * Checks the password, sent with each request as `Authorization: Bearer <base64 of its UTF-8>`.
 * There is no cookie, so no other site can send a request on behalf of the admin.
 */
export function requireAdmin(request: Request): void {
  const password = getAdminPassword();

  if (!password) {
    throw new LocalModeError("Cette page n’existe pas.", 404, "NOT_FOUND");
  }

  const [, encoded = ""] = /^Bearer (\S+)$/.exec(request.headers.get("authorization") ?? "") ?? [];
  const given = Buffer.from(encoded, "base64").toString("utf8");

  if (!timingSafeEqual(digest(given), digest(password))) {
    throw new LocalModeError("Le mot de passe n’est pas valide.", 401, "INVALID_PASSWORD");
  }
}
