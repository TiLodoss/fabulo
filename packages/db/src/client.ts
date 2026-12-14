import { PrismaClient } from "@prisma/client";
import { databaseUrl } from "./env";

// SQLite allows a single writer. With Prisma's default pool, concurrent transactions block each other
// until they time out, so they are queued on one connection instead.
const datasourceUrl = `${databaseUrl}${databaseUrl.includes("?") ? "&" : "?"}connection_limit=1`;

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    datasourceUrl,
    log: process.env["NODE_ENV"] === "development" ? ["query", "error", "warn"] : ["error"],
  });

if (process.env["NODE_ENV"] !== "production") {
  globalForPrisma.prisma = prisma;
}
