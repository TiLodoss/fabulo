import { randomInt } from "node:crypto";

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export function generateRoomCode(length = 6): string {
  let value = "";

  for (let i = 0; i < length; i += 1) {
    value += ALPHABET[randomInt(0, ALPHABET.length)];
  }

  return value;
}
