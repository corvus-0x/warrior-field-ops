import { describe, it, expect } from "vitest";
import { prisma } from "@/lib/db";

describe("organizations + users persistence", () => {
  it("creates an org and a user scoped to it, with correct defaults", async () => {
    const org = await prisma.organization.create({ data: { name: "Warrior" } });
    const user = await prisma.user.create({
      data: { orgId: org.id, name: "Tess", email: "tess@example.com" },
    });

    const found = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    expect(found.orgId).toBe(org.id);
    expect(found.role).toBe("user");      // default
    expect(found.active).toBe(false);     // default — inactive until invite accepted
    expect(org.timezone).toBe("America/New_York"); // default
  });

  it("enforces unique email within an org", async () => {
    const org = await prisma.organization.create({ data: { name: "Warrior" } });
    await prisma.user.create({ data: { orgId: org.id, name: "A", email: "dup@example.com" } });
    await expect(
      prisma.user.create({ data: { orgId: org.id, name: "B", email: "dup@example.com" } }),
    ).rejects.toThrow();
  });
});
