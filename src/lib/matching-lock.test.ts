import assert from "assert";
import { afterAll, describe, it, vi } from "vitest";
import { MatchingStatus, OfferStatus, PlacementStatus, UserRole } from "@prisma/client";
import prisma from "./prisma";

vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
}));

const mockGetCurrentUser = vi.fn();
vi.mock("@/lib/auth", () => ({
  getCurrentUser: () => mockGetCurrentUser(),
}));

import {
  runMatchingAction,
  runMinimalReallocationAction,
  forceManualPlacement,
} from "@/app/actions/coordinator";
import { updateSystemSettings } from "@/lib/settings";

describe("Matching Global Lock & Time Window (Issue #7)", () => {
  const createdUserIds: string[] = [];

  afterAll(async () => {
    await prisma.systemSettings.updateMany({
      where: { id: "global" },
      data: {
        matchingStartAt: null,
        matchingEndAt: null,
        matchingStatus: MatchingStatus.IDLE,
        executedById: null,
        executedAt: null,
      },
    });
    if (createdUserIds.length > 0) {
      await prisma.notification.deleteMany({
        where: { userId: { in: createdUserIds } },
      });
      await prisma.auditLog.deleteMany({
        where: { actorId: { in: createdUserIds } },
      });
      await prisma.placement.deleteMany({
        where: {
          OR: [
            { student: { userId: { in: createdUserIds } } },
            { offer: { company: { userId: { in: createdUserIds } } } },
          ],
        },
      });
      await prisma.internshipOffer.deleteMany({
        where: { company: { userId: { in: createdUserIds } } },
      });
      await prisma.user.deleteMany({
        where: { id: { in: createdUserIds } },
      });
    }
  });

  it("a) respinge rularea când fereastra nu este setată, înainte de matchingStartAt și după matchingEndAt", async () => {
    const uniquePrefix = `lock-win-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const coord = await prisma.user.create({
      data: {
        email: `${uniquePrefix}-coord@ulbsibiu.ro`,
        passwordHash: "hash",
        firstName: "Ion",
        lastName: "Coordonator",
        role: UserRole.COORDINATOR,
      },
    });
    createdUserIds.push(coord.id);
    mockGetCurrentUser.mockResolvedValue({ id: coord.id, role: UserRole.COORDINATOR });

    // 1. Fereastră neconfigurată
    await updateSystemSettings({
      matchingStartAt: null,
      matchingEndAt: null,
      resetMatchingLock: true,
    });
    await assert.rejects(() => runMatchingAction(), /nu este configurată/);

    // 2. Înainte de matchingStartAt
    const futureStart = new Date(Date.now() + 60 * 60 * 1000);
    const futureEnd = new Date(Date.now() + 2 * 60 * 60 * 1000);
    await updateSystemSettings({
      matchingStartAt: futureStart,
      matchingEndAt: futureEnd,
      resetMatchingLock: true,
    });
    await assert.rejects(() => runMatchingAction(), /nu este încă permisă/);

    // 3. După matchingEndAt
    const pastStart = new Date(Date.now() - 2 * 60 * 60 * 1000);
    const pastEnd = new Date(Date.now() - 60 * 60 * 1000);
    await updateSystemSettings({
      matchingStartAt: pastStart,
      matchingEndAt: pastEnd,
      resetMatchingLock: true,
    });
    await assert.rejects(() => runMatchingAction(), /s-a încheiat/);
  });

  it("b) blocare atomică la concurență (Promise.all cu 2 coordonatori): exact unul reușește, al doilea este respins cu numele primului", async () => {
    const uniquePrefix = `lock-conc-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const coord1 = await prisma.user.create({
      data: {
        email: `${uniquePrefix}-c1@ulbsibiu.ro`,
        passwordHash: "hash",
        firstName: "Maria",
        lastName: "Popescu",
        role: UserRole.COORDINATOR,
      },
    });
    const coord2 = await prisma.user.create({
      data: {
        email: `${uniquePrefix}-c2@ulbsibiu.ro`,
        passwordHash: "hash",
        firstName: "Andrei",
        lastName: "Ionescu",
        role: UserRole.COORDINATOR,
      },
    });
    createdUserIds.push(coord1.id, coord2.id);

    await updateSystemSettings({
      matchingStartAt: new Date(Date.now() - 60 * 1000),
      matchingEndAt: new Date(Date.now() + 60 * 60 * 1000),
      resetMatchingLock: true,
    });

    let callCount = 0;
    mockGetCurrentUser.mockImplementation(async () => {
      callCount++;
      return callCount === 1
        ? { id: coord1.id, role: UserRole.COORDINATOR }
        : { id: coord2.id, role: UserRole.COORDINATOR };
    });

    const results = await Promise.allSettled([runMatchingAction(), runMatchingAction()]);
    const fulfilled = results.filter((r) => r.status === "fulfilled");
    const rejected = results.filter((r) => r.status === "rejected") as PromiseRejectedResult[];

    assert.strictEqual(fulfilled.length, 1, "Exact un coordonator trebuie să reușească");
    assert.strictEqual(rejected.length, 1, "Al doilea coordonator trebuie respins");
    assert.match(rejected[0].reason.message, /Maria Popescu|Andrei Ionescu/);
  });

  it("c) respinge o a doua rulare globală după COMPLETED, păstrând funcționale realocarea minimală și forțarea manuală", async () => {
    const uniquePrefix = `lock-post-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const coord = await prisma.user.create({
      data: {
        email: `${uniquePrefix}-coord@ulbsibiu.ro`,
        passwordHash: "hash",
        firstName: "Elena",
        lastName: "Georgescu",
        role: UserRole.COORDINATOR,
      },
    });
    const comp = await prisma.user.create({
      data: {
        email: `${uniquePrefix}-comp@test.ro`,
        passwordHash: "hash",
        firstName: "Rep",
        lastName: "Comp",
        role: UserRole.COMPANY_TUTOR,
        companyProfile: {
          create: {
            companyName: "Lock Test SRL",
            cuiCif: `RO-${uniquePrefix}`,
            address: "Str. Lock 1",
            city: "Sibiu",
            offers: {
              create: {
                title: "Lock Intern",
                description: "Desc",
                location: "Sibiu",
                slotsTotal: 2,
                slotsAvailable: 2,
                status: OfferStatus.ACTIVE,
                startDate: new Date("2027-07-05"),
                endDate: new Date("2027-07-25"),
                tutorName: "Tutore",
                tutorEmail: "t@test.ro",
              },
            },
          },
        },
      },
      include: { companyProfile: { include: { offers: true } } },
    });
    const stud = await prisma.user.create({
      data: {
        email: `${uniquePrefix}-stud@ulbsibiu.ro`,
        passwordHash: "hash",
        firstName: "Stud",
        lastName: "Post",
        role: UserRole.STUDENT,
        studentProfile: {
          create: {
            specialization: "CTI",
            studyYear: 3,
            group: "331",
          },
        },
      },
      include: { studentProfile: true },
    });
    createdUserIds.push(coord.id, comp.id, stud.id);

    mockGetCurrentUser.mockResolvedValue({ id: coord.id, role: UserRole.COORDINATOR });

    await updateSystemSettings({
      matchingStartAt: new Date(Date.now() - 60 * 1000),
      matchingEndAt: new Date(Date.now() + 60 * 60 * 1000),
      resetMatchingLock: true,
    });

    // Prima rulare reușește și trece în COMPLETED
    await runMatchingAction();

    // A doua rulare globală este respinsă
    await assert.rejects(() => runMatchingAction(), /deja executat.*Elena Georgescu/);

    // Excepțiile punctuale rămân funcționale după COMPLETED
    const reallocRes = await runMinimalReallocationAction();
    assert.ok(typeof reallocRes.newlyAssignedCount === "number");

    const manualRes = await forceManualPlacement(
      stud.studentProfile!.id,
      comp.companyProfile!.offers[0].id,
      "Excepție post-matching"
    );
    assert.strictEqual(manualRes.success, true);

    const checkPlacement = await prisma.placement.findUnique({
      where: { id: manualRes.placementId },
    });
    assert.strictEqual(checkPlacement?.status, PlacementStatus.CONFIRMED);
  });
});
