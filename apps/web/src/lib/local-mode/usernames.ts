export function normalizeUsername(value: string): string {
  return sanitizeUsername(value).toLowerCase();
}

export function sanitizeUsername(value: string): string {
  return value.trim().replace(/\s+/g, " ");
}

export function isValidUsername(value: string): boolean {
  const name = sanitizeUsername(value);
  return name.length >= 2 && name.length <= 24;
}
