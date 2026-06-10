import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { localModeConfig } from "./config";

export type LocalModeRole = "HOST" | "PLAYER";

type LocalModeTokenPayload = {
  sid: string;
  rid: string;
  pid: string;
  role: LocalModeRole;
  iat: number;
  exp: number;
};

function encodeBase64Url(value: string): string {
  return Buffer.from(value, "utf8").toString("base64url");
}

function decodeBase64Url(value: string): string {
  return Buffer.from(value, "base64url").toString("utf8");
}

function sign(input: string): string {
  return createHmac("sha256", localModeConfig.tokenSecret).update(input).digest("base64url");
}

function parsePayload(encodedPayload: string): LocalModeTokenPayload | null {
  try {
    const payload = JSON.parse(decodeBase64Url(encodedPayload)) as LocalModeTokenPayload;

    if (
      typeof payload.sid !== "string" ||
      typeof payload.rid !== "string" ||
      typeof payload.pid !== "string" ||
      (payload.role !== "HOST" && payload.role !== "PLAYER") ||
      typeof payload.iat !== "number" ||
      typeof payload.exp !== "number"
    ) {
      return null;
    }

    return payload;
  } catch {
    return null;
  }
}

export function issueLocalModeToken(input: {
  roomId: string;
  playerId: string;
  role: LocalModeRole;
  expiresAt: Date;
}): { tokenId: string; token: string } {
  const tokenId = randomUUID();
  const nowSeconds = Math.floor(Date.now() / 1000);

  const payload: LocalModeTokenPayload = {
    sid: tokenId,
    rid: input.roomId,
    pid: input.playerId,
    role: input.role,
    iat: nowSeconds,
    exp: Math.floor(input.expiresAt.getTime() / 1000),
  };

  const encodedHeader = encodeBase64Url(JSON.stringify({ alg: "HS256", typ: "LMT" }));
  const encodedPayload = encodeBase64Url(JSON.stringify(payload));
  const data = `${encodedHeader}.${encodedPayload}`;
  const signature = sign(data);

  return {
    tokenId,
    token: `${data}.${signature}`,
  };
}

export function verifyLocalModeToken(token: string): LocalModeTokenPayload | null {
  const parts = token.split(".");
  if (parts.length !== 3) {
    return null;
  }

  const [encodedHeader, encodedPayload, receivedSignature] = parts;
  if (!encodedHeader || !encodedPayload || !receivedSignature) {
    return null;
  }

  const data = `${encodedHeader}.${encodedPayload}`;
  const expectedSignature = sign(data);

  const receivedBuffer = Buffer.from(receivedSignature);
  const expectedBuffer = Buffer.from(expectedSignature);

  if (receivedBuffer.length !== expectedBuffer.length) {
    return null;
  }

  if (!timingSafeEqual(receivedBuffer, expectedBuffer)) {
    return null;
  }

  const payload = parsePayload(encodedPayload);
  if (!payload) {
    return null;
  }

  const nowSeconds = Math.floor(Date.now() / 1000);
  if (payload.exp <= nowSeconds) {
    return null;
  }

  return payload;
}
