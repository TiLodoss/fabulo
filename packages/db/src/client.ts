import { PrismaClient } from "@prisma/client";
import { databaseUrl } from "./env";

// SQLite allows one writer at a time: with several connections, concurrent transactions lock each
// other out and time out. A single connection queues them instead.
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
