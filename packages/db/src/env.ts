// Environment-aware DATABASE_URL resolution.
// Priority: DATABASE_URL env var > NODE_ENV default > development fallback.
// Set DATABASE_URL explicitly in .env (packages/db/.env) for Prisma CLI usage,
// and in apps/web/.env.local for the Next.js runtime.

function resolveDatabaseUrl(): string {
  if (process.env["DATABASE_URL"]) {
    return process.env["DATABASE_URL"];
  }

  const env = process.env["NODE_ENV"] ?? "development";

  switch (env) {
    case "production":
      return "file:/data/fabulo.db";
    case "test":
      return "file:/tmp/fabulo-test.db";
    default:
      return "file:./data/fabulo-dev.db";
  }
}

export const databaseUrl = resolveDatabaseUrl();
