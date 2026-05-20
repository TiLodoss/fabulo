import { prisma } from "../src/client";

async function seed(): Promise<void> {
  console.log("Seeding database...");
  // Seed data is added alongside each sprint's models.
  console.log("Done.");
}

seed()
  .catch((err: unknown) => {
    console.error(err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
