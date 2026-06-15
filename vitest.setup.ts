import { beforeEach, afterAll } from "vitest";
import { prisma } from "@/lib/db";

beforeEach(async () => {
  // Order matters: child rows before parents.
  await prisma.user.deleteMany();
  await prisma.organization.deleteMany();
});

afterAll(async () => {
  await prisma.$disconnect();
});
