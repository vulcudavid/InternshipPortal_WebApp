import assert from "assert";
import { afterAll, describe, it, vi } from "vitest";
import { OfferStatus, PlacementStatus, UserRole } from "@prisma/client";
import prisma from "./prisma";
import {
  handleMinimalReallocation,
  runGaleShapley,
  type OfferPreferences,
  type StudentPreferences,
} from "./matching";

vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
}));

const mockGetCurrentUser = vi.fn();
vi.mock("@/lib/auth", () => ({
  getCurrentUser: () => mockGetCurrentUser(),
}));

import { forceManualPlacement, runMinimalReallocationAction } from "@/app/actions/coordinator";

describe("Twist P14 & DoD 2: Stabilitate, Realocare Minimală și Forțare Manuală", () => {
  const createdUserIds: string[] = [];

  afterAll(async () => {
    if (createdUserIds.length > 0) {
      await prisma.user.deleteMany({
        where: { id: { in: createdUserIds } },
      });
    }
  });

  // Scenariul 1: Stabilitate (absența oricărei perechi blocante / no blocking pair)
  it("1. garantează stabilitatea alocării Gale-Shapley (zero perechi blocante)", () => {
    const students: StudentPreferences[] = [
      { studentId: "s1", preferences: ["o1", "o2", "o3"] },
      { studentId: "s2", preferences: ["o2", "o1", "o3"] },
      { studentId: "s3", preferences: ["o1", "o3", "o2"] },
      { studentId: "s4", preferences: ["o3", "o2", "o1"] },
    ];

    const offers: OfferPreferences[] = [
      { offerId: "o1", capacity: 1, studentRanking: ["s2", "s1", "s3", "s4"] },
      { offerId: "o2", capacity: 1, studentRanking: ["s1", "s2", "s4", "s3"] },
      { offerId: "o3", capacity: 2, studentRanking: ["s3", "s4", "s1", "s2"] },
    ];

    const result = runGaleShapley(students, offers);
    const studentToOffer = new Map(result.allocations.map((a) => [a.studentId, a.offerId]));
    const offerToStudents = new Map<string, string[]>();
    for (const o of offers) offerToStudents.set(o.offerId, []);
    for (const a of result.allocations) {
      offerToStudents.get(a.offerId)!.push(a.studentId);
    }

    // Verificare formală: nu există nicio pereche (s, o) care se preferă reciproc peste alocarea curentă
    for (const s of students) {
      const currentOffer = studentToOffer.get(s.studentId);
      const currentOfferIdx = currentOffer ? s.preferences.indexOf(currentOffer) : Infinity;

      for (let i = 0; i < Math.min(currentOfferIdx, s.preferences.length); i++) {
        const preferredOfferId = s.preferences[i];
        const offer = offers.find((o) => o.offerId === preferredOfferId)!;
        const sRankInOffer = offer.studentRanking.indexOf(s.studentId);
        if (sRankInOffer === -1) continue;

        const assignedToOffer = offerToStudents.get(preferredOfferId)!;
        if (assignedToOffer.length < offer.capacity) {
          assert.fail(`Pereche blocantă găsită: (${s.studentId}, ${preferredOfferId}) - loc liber`);
        }

        const worstAssignedRank = Math.max(
          ...assignedToOffer.map((id) => offer.studentRanking.indexOf(id))
        );
        assert.ok(
          worstAssignedRank < sRankInOffer,
          `Pereche blocantă găsită: (${s.studentId}, ${preferredOfferId})`
        );
      }
    }
  });

  // Scenariul 2: Capacități > 1 per ofertă
  it("2. gestionează corect capacități > 1 per ofertă (Many-to-One)", () => {
    const students: StudentPreferences[] = [
      { studentId: "s1", preferences: ["o-multi", "o-sec"] },
      { studentId: "s2", preferences: ["o-multi", "o-sec"] },
      { studentId: "s3", preferences: ["o-multi", "o-sec"] },
      { studentId: "s4", preferences: ["o-multi", "o-sec"] },
    ];

    const offers: OfferPreferences[] = [
      { offerId: "o-multi", capacity: 3, studentRanking: ["s4", "s2", "s1", "s3"] },
      { offerId: "o-sec", capacity: 2, studentRanking: ["s3", "s1", "s2", "s4"] },
    ];

    const result = runGaleShapley(students, offers);
    const multiAssigned = result.allocations
      .filter((a) => a.offerId === "o-multi")
      .map((a) => a.studentId)
      .sort();
    const secAssigned = result.allocations
      .filter((a) => a.offerId === "o-sec")
      .map((a) => a.studentId);

    assert.deepStrictEqual(multiAssigned, ["s1", "s2", "s4"]);
    assert.deepStrictEqual(secAssigned, ["s3"]);
    assert.strictEqual(result.unassignedStudents.length, 0);

    const unfilledMap = new Map(result.unfilledOffers.map((u) => [u.offerId, u.remainingSlots]));
    assert.strictEqual(unfilledMap.get("o-multi"), 0);
    assert.strictEqual(unfilledMap.get("o-sec"), 1);
  });

  // Scenariul 3: Departajare firmă fără ordine explicită (tie-breaking determinist)
  it("3. aplică departajare deterministă când firma nu are ordine explicită completă", () => {
    const students: StudentPreferences[] = [
      { studentId: "s-a", preferences: ["o-1"] },
      { studentId: "s-b", preferences: ["o-1"] },
      { studentId: "s-c", preferences: ["o-1"] },
    ];

    // Firma nu a inclus s-c în clasament, iar s-a și s-b au ordine deterministă
    const offers: OfferPreferences[] = [
      { offerId: "o-1", capacity: 1, studentRanking: ["s-a", "s-b"] },
    ];

    const run1 = runGaleShapley(students, offers);
    const run2 = runGaleShapley(students, offers);

    assert.deepStrictEqual(run1, run2);
    assert.deepStrictEqual(run1.allocations, [{ studentId: "s-a", offerId: "o-1" }]);
    assert.deepStrictEqual(run1.unassignedStudents.sort(), ["s-b", "s-c"]);
  });

  // Scenariul 4: Retragere ofertă de către firmă și realocarea minimală a studenților afectați
  it("4. retrage oferta (COMPANY_WITHDREW_OFFER) și realocă minimal studenții afectați fără a muta confirmații", () => {
    const confirmedPlacements = [
      { studentId: "s-1", offerId: "o-withdrawn" },
      { studentId: "s-confirmed-other", offerId: "o-stable" },
    ];

    const students: StudentPreferences[] = [
      { studentId: "s-1", preferences: ["o-withdrawn", "o-backup"] },
      { studentId: "s-confirmed-other", preferences: ["o-stable"] },
    ];

    const offers: OfferPreferences[] = [
      { offerId: "o-withdrawn", capacity: 1, studentRanking: ["s-1"] },
      { offerId: "o-stable", capacity: 1, studentRanking: ["s-confirmed-other"] },
      { offerId: "o-backup", capacity: 1, studentRanking: ["s-1"] },
    ];

    const realloc = handleMinimalReallocation(
      confirmedPlacements,
      { type: "COMPANY_WITHDREW_OFFER", offerId: "o-withdrawn" },
      offers,
      students
    );

    assert.deepStrictEqual(realloc.affectedStudents, ["s-1"]);
    assert.deepStrictEqual(realloc.newlyAssigned, [{ studentId: "s-1", offerId: "o-backup" }]);

    const placementMap = new Map(realloc.updatedPlacements.map((p) => [p.studentId, p.offerId]));
    assert.strictEqual(placementMap.get("s-confirmed-other"), "o-stable");
    assert.strictEqual(placementMap.get("s-1"), "o-backup");
  });

  // Scenariul 5: Refuz loc de către student și realocarea minimală
  it("5. procesează refuzul studentului (STUDENT_REFUSED) și realocă minimal următorul candidat eligibil", () => {
    const confirmedPlacements = [
      { studentId: "s-refuser", offerId: "o-1" },
      { studentId: "s-frozen", offerId: "o-2" },
    ];

    const students: StudentPreferences[] = [
      { studentId: "s-refuser", preferences: ["o-1"] },
      { studentId: "s-frozen", preferences: ["o-2"] },
      { studentId: "s-waiting", preferences: ["o-1", "o-2"] },
    ];

    const offers: OfferPreferences[] = [
      { offerId: "o-1", capacity: 1, studentRanking: ["s-refuser", "s-waiting"] },
      { offerId: "o-2", capacity: 1, studentRanking: ["s-frozen", "s-waiting"] },
    ];

    const realloc = handleMinimalReallocation(
      confirmedPlacements,
      { type: "STUDENT_REFUSED", studentId: "s-refuser", offerId: "o-1" },
      offers,
      students
    );

    assert.deepStrictEqual(realloc.affectedStudents, ["s-refuser"]);
    assert.deepStrictEqual(realloc.newlyAssigned, [{ studentId: "s-waiting", offerId: "o-1" }]);

    const placementMap = new Map(realloc.updatedPlacements.map((p) => [p.studentId, p.offerId]));
    assert.strictEqual(placementMap.get("s-frozen"), "o-2");
    assert.strictEqual(placementMap.get("s-waiting"), "o-1");
    assert.strictEqual(placementMap.has("s-refuser"), false);
  });

  // Scenariul 6: Forțare manuală pereche cu păstrarea studenților deja confirmați (+ audit log & notificări)
  it("6. forțează manual o pereche păstrând studenții CONFIRMED, cu audit log și notificări", async () => {
    const uniquePrefix = `twist-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

    const coordUser = await prisma.user.create({
      data: {
        email: `${uniquePrefix}-coord@ulbsibiu.ro`,
        passwordHash: "hash",
        firstName: "Prof",
        lastName: "Coordonator",
        role: UserRole.COORDINATOR,
      },
    });
    createdUserIds.push(coordUser.id);

    const companyUser = await prisma.user.create({
      data: {
        email: `${uniquePrefix}-comp@test.ro`,
        passwordHash: "hash",
        firstName: "Tutore",
        lastName: "Companie",
        role: UserRole.COMPANY_TUTOR,
        companyProfile: {
          create: {
            companyName: "Twist Tech SRL",
            cuiCif: `RO-${uniquePrefix}`,
            address: "Str. Twist 1",
            city: "Sibiu",
            offers: {
              create: {
                title: "Twist Dev Intern",
                description: "Oferta cu 2 locuri",
                location: "Sibiu",
                slotsTotal: 2,
                slotsAvailable: 1,
                status: OfferStatus.ACTIVE,
                startDate: new Date("2027-07-05"),
                endDate: new Date("2027-07-25"),
                tutorName: "Ing. Twist",
                tutorEmail: "twist@test.ro",
              },
            },
          },
        },
      },
      include: { companyProfile: { include: { offers: true } } },
    });
    createdUserIds.push(companyUser.id);

    const confirmedStudentUser = await prisma.user.create({
      data: {
        email: `${uniquePrefix}-stud1@test.ulbsibiu.ro`,
        passwordHash: "hash",
        firstName: "Student",
        lastName: "Confirmat",
        role: UserRole.STUDENT,
        studentProfile: {
          create: {
            specialization: "Calculatoare",
            studyYear: 3,
            group: "CTI-1",
          },
        },
      },
      include: { studentProfile: true },
    });
    createdUserIds.push(confirmedStudentUser.id);

    const targetStudentUser = await prisma.user.create({
      data: {
        email: `${uniquePrefix}-stud2@test.ulbsibiu.ro`,
        passwordHash: "hash",
        firstName: "Student",
        lastName: "Manual",
        role: UserRole.STUDENT,
        studentProfile: {
          create: {
            specialization: "Calculatoare",
            studyYear: 3,
            group: "CTI-2",
          },
        },
      },
      include: { studentProfile: true },
    });
    createdUserIds.push(targetStudentUser.id);

    const offerId = companyUser.companyProfile!.offers[0].id;
    const confirmedStudentId = confirmedStudentUser.studentProfile!.id;
    const targetStudentId = targetStudentUser.studentProfile!.id;

    // Studentul 1 este deja CONFIRMED la ofertă
    const existingConfirmed = await prisma.placement.create({
      data: {
        studentId: confirmedStudentId,
        offerId,
        status: PlacementStatus.CONFIRMED,
        confirmedAt: new Date(),
      },
    });

    mockGetCurrentUser.mockResolvedValue({
      id: coordUser.id,
      role: UserRole.COORDINATOR,
    });

    const reason = "Excepție medicală aprobată de comisie";
    const res = await forceManualPlacement(targetStudentId, offerId, reason);

    assert.strictEqual(res.success, true);

    // 1. Studentul deja CONFIRMED a rămas neatins
    const checkConfirmed = await prisma.placement.findUnique({
      where: { id: existingConfirmed.id },
    });
    assert.strictEqual(checkConfirmed?.status, PlacementStatus.CONFIRMED);
    assert.strictEqual(checkConfirmed?.offerId, offerId);

    // 2. Studentul țintă a fost plasat cu status CONFIRMED
    const checkTarget = await prisma.placement.findUnique({
      where: { studentId: targetStudentId },
    });
    assert.strictEqual(checkTarget?.status, PlacementStatus.CONFIRMED);
    assert.strictEqual(checkTarget?.offerId, offerId);

    // 3. Încercarea de a muta un student deja CONFIRMED eșuează
    await assert.rejects(
      () => forceManualPlacement(confirmedStudentId, offerId, "Nu ar trebui permis"),
      /CONFIRMED/
    );

    // 4. Verificare AuditLog (actor, timestamp, before -> after, reason)
    const auditEntry = await prisma.auditLog.findFirst({
      where: {
        actorId: coordUser.id,
        targetEntity: `Placement:${res.placementId}`,
      },
      orderBy: { timestamp: "desc" },
    });
    assert.ok(auditEntry, "AuditLog trebuie să conțină intrarea pentru forțarea manuală");
    assert.ok(auditEntry.timestamp instanceof Date);
    const details = auditEntry.details as Record<string, unknown>;
    assert.strictEqual(details.event, "MANUAL_PLACEMENT_OVERRIDE");
    assert.strictEqual(details.reason, reason);
    assert.strictEqual(details.before, null);
    assert.deepStrictEqual(details.after, {
      offerId,
      status: PlacementStatus.CONFIRMED,
    });

    // 5. Verificare Notificări către student și companie
    const studentNotif = await prisma.notification.findFirst({
      where: { userId: targetStudentUser.id },
    });
    const companyNotif = await prisma.notification.findFirst({
      where: { userId: companyUser.id },
    });
    assert.ok(studentNotif, "Studentul trebuie notificat");
    assert.ok(companyNotif, "Compania trebuie notificată");
  });

  // Scenariul 7: Retragere ofertă -> NEPLASAT -> runMinimalReallocationAction() fără afectarea CONFIRMED
  it("7. retragere ofertă -> plasament NEPLASAT -> realocare minimală pe altă ofertă fără afectarea CONFIRMED", async () => {
    const uniquePrefix = `twist-neplasat-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

    const coordUser = await prisma.user.create({
      data: {
        email: `${uniquePrefix}-coord@ulbsibiu.ro`,
        passwordHash: "hash",
        firstName: "Prof",
        lastName: "Coordonator",
        role: UserRole.COORDINATOR,
      },
    });
    createdUserIds.push(coordUser.id);

    const company1User = await prisma.user.create({
      data: {
        email: `${uniquePrefix}-comp1@test.ro`,
        passwordHash: "hash",
        firstName: "Tutore",
        lastName: "Retras",
        role: UserRole.COMPANY_TUTOR,
        companyProfile: {
          create: {
            companyName: "Withdrawn Corp",
            cuiCif: `RO1-${uniquePrefix}`,
            address: "Str. Unu 1",
            city: "Sibiu",
            offers: {
              create: {
                title: "Oferta Retrasa",
                description: "Oferta care va fi retrasă",
                location: "Sibiu",
                slotsTotal: 1,
                slotsAvailable: 0,
                status: OfferStatus.CLOSED,
                startDate: new Date("2027-07-05"),
                endDate: new Date("2027-07-25"),
                tutorName: "Ing. Unu",
                tutorEmail: "unu@test.ro",
              },
            },
          },
        },
      },
      include: { companyProfile: { include: { offers: true } } },
    });
    createdUserIds.push(company1User.id);

    const company2User = await prisma.user.create({
      data: {
        email: `${uniquePrefix}-comp2@test.ro`,
        passwordHash: "hash",
        firstName: "Tutore",
        lastName: "Activ",
        role: UserRole.COMPANY_TUTOR,
        companyProfile: {
          create: {
            companyName: "Active Corp",
            cuiCif: `RO2-${uniquePrefix}`,
            address: "Str. Doi 2",
            city: "Sibiu",
            offers: {
              create: {
                title: "Oferta Disponibila",
                description: "Oferta activă cu 2 locuri",
                location: "Sibiu",
                slotsTotal: 2,
                slotsAvailable: 1,
                status: OfferStatus.ACTIVE,
                startDate: new Date("2027-07-05"),
                endDate: new Date("2027-07-25"),
                tutorName: "Ing. Doi",
                tutorEmail: "doi@test.ro",
              },
            },
          },
        },
      },
      include: { companyProfile: { include: { offers: true } } },
    });
    createdUserIds.push(company2User.id);

    const confirmedStudentUser = await prisma.user.create({
      data: {
        email: `${uniquePrefix}-stud-conf@test.ulbsibiu.ro`,
        passwordHash: "hash",
        firstName: "Student",
        lastName: "Confirmat",
        role: UserRole.STUDENT,
        studentProfile: {
          create: {
            specialization: "Calculatoare",
            studyYear: 3,
            group: "CTI-1",
          },
        },
      },
      include: { studentProfile: true },
    });
    createdUserIds.push(confirmedStudentUser.id);

    const affectedStudentUser = await prisma.user.create({
      data: {
        email: `${uniquePrefix}-stud-nepl@test.ulbsibiu.ro`,
        passwordHash: "hash",
        firstName: "Student",
        lastName: "Neplasat",
        role: UserRole.STUDENT,
        studentProfile: {
          create: {
            specialization: "Calculatoare",
            studyYear: 3,
            group: "CTI-2",
          },
        },
      },
      include: { studentProfile: true },
    });
    createdUserIds.push(affectedStudentUser.id);

    const withdrawnOfferId = company1User.companyProfile!.offers[0].id;
    const activeOfferId = company2User.companyProfile!.offers[0].id;
    const confirmedStudentId = confirmedStudentUser.studentProfile!.id;
    const affectedStudentId = affectedStudentUser.studentProfile!.id;

    // Studentul afectat are preferințe: rank 1 oferta retrasă, rank 2 oferta activă
    await prisma.studentPreference.createMany({
      data: [
        { studentId: affectedStudentId, offerId: withdrawnOfferId, rank: 1 },
        { studentId: affectedStudentId, offerId: activeOfferId, rank: 2 },
      ],
    });

    await prisma.companyApplicantRank.create({
      data: {
        offerId: activeOfferId,
        studentId: affectedStudentId,
        rank: 1,
      },
    });

    // Plasament deja CONFIRMED pe oferta activă (nu trebuie atins)
    const confirmedPlacement = await prisma.placement.create({
      data: {
        studentId: confirmedStudentId,
        offerId: activeOfferId,
        status: PlacementStatus.CONFIRMED,
        confirmedAt: new Date(),
      },
    });

    // Plasament trecut în NEPLASAT în urma retragerii ofertei 1
    await prisma.placement.create({
      data: {
        studentId: affectedStudentId,
        offerId: withdrawnOfferId,
        status: PlacementStatus.NEPLASAT,
        cancelledAt: new Date(),
        cancelReason: "Ofertă retrasă de Admin: necesită realocare minimală.",
      },
    });

    mockGetCurrentUser.mockResolvedValue({
      id: coordUser.id,
      role: UserRole.COORDINATOR,
    });

    const result = await runMinimalReallocationAction();

    assert.ok(result.newlyAssignedCount >= 1, "Cel puțin studentul NEPLASAT trebuie realocat");

    // 1. Studentul deja CONFIRMED a rămas neatins
    const checkConfirmed = await prisma.placement.findUnique({
      where: { id: confirmedPlacement.id },
    });
    assert.strictEqual(checkConfirmed?.status, PlacementStatus.CONFIRMED);
    assert.strictEqual(checkConfirmed?.offerId, activeOfferId);

    // 2. Studentul NEPLASAT a fost realocat pe oferta activă disponibilă
    const checkReallocated = await prisma.placement.findUnique({
      where: { studentId: affectedStudentId },
    });
    assert.strictEqual(checkReallocated?.offerId, activeOfferId);
    assert.strictEqual(checkReallocated?.status, PlacementStatus.PENDING_CONFIRMATION);

    // 3. Notificare primită de studentul realocat
    const notif = await prisma.notification.findFirst({
      where: { userId: affectedStudentUser.id },
    });
    assert.ok(notif, "Studentul realocat trebuie notificat");
  });

  it("8. runMinimalReallocationAction nu depășește capacitatea când oferta este ocupată de un plasament PENDING_CONFIRMATION (Issue #42)", async () => {
    const uniquePrefix = `twist-cap-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

    const coordUser = await prisma.user.create({
      data: {
        email: `${uniquePrefix}-coord@ulbsibiu.ro`,
        passwordHash: "hash",
        firstName: "Coord",
        lastName: "Cap",
        role: UserRole.COORDINATOR,
      },
    });
    createdUserIds.push(coordUser.id);

    const compUser = await prisma.user.create({
      data: {
        email: `${uniquePrefix}-comp@corp.ro`,
        passwordHash: "hash",
        firstName: "Comp",
        lastName: "Cap",
        role: UserRole.COMPANY_TUTOR,
        companyProfile: {
          create: {
            companyName: `Comp Cap ${uniquePrefix}`,
            cuiCif: `RO-CAP-${uniquePrefix}`,
            address: "Sibiu",
            city: "Sibiu",
            offers: {
              create: [
                {
                  title: "Ofertă Capacitate 1",
                  description: "1 loc",
                  slotsTotal: 1,
                  slotsAvailable: 0,
                  location: "Sibiu",
                  startDate: new Date("2026-07-01"),
                  endDate: new Date("2026-09-30"),
                  tutorName: "Tutore",
                  tutorEmail: `${uniquePrefix}-tut@corp.ro`,
                  status: OfferStatus.ACTIVE,
                },
                {
                  title: "Ofertă Retrasă",
                  description: "Retrasă",
                  slotsTotal: 1,
                  slotsAvailable: 0,
                  location: "Sibiu",
                  startDate: new Date("2026-07-01"),
                  endDate: new Date("2026-09-30"),
                  tutorName: "Tutore",
                  tutorEmail: `${uniquePrefix}-tut@corp.ro`,
                  status: OfferStatus.CLOSED,
                },
              ],
            },
          },
        },
      },
      include: { companyProfile: { include: { offers: true } } },
    });
    createdUserIds.push(compUser.id);

    const activeOffer = compUser.companyProfile!.offers.find((o) => o.status === OfferStatus.ACTIVE)!;
    const closedOffer = compUser.companyProfile!.offers.find((o) => o.status === OfferStatus.CLOSED)!;

    const pendingStud = await prisma.user.create({
      data: {
        email: `${uniquePrefix}-pend@ulbsibiu.ro`,
        passwordHash: "hash",
        firstName: "Pending",
        lastName: "Student",
        role: UserRole.STUDENT,
        studentProfile: {
          create: { specialization: "Calculatoare", studyYear: 3, group: "331" },
        },
      },
      include: { studentProfile: true },
    });
    createdUserIds.push(pendingStud.id);

    const neplasatStud = await prisma.user.create({
      data: {
        email: `${uniquePrefix}-nepl@ulbsibiu.ro`,
        passwordHash: "hash",
        firstName: "Neplasat",
        lastName: "Student",
        role: UserRole.STUDENT,
        studentProfile: {
          create: { specialization: "Calculatoare", studyYear: 3, group: "332" },
        },
      },
      include: { studentProfile: true },
    });
    createdUserIds.push(neplasatStud.id);

    await prisma.studentPreference.createMany({
      data: [
        { studentId: pendingStud.studentProfile!.id, offerId: activeOffer.id, rank: 1 },
        { studentId: neplasatStud.studentProfile!.id, offerId: activeOffer.id, rank: 1 },
      ],
    });

    await prisma.placement.create({
      data: {
        studentId: pendingStud.studentProfile!.id,
        offerId: activeOffer.id,
        status: PlacementStatus.PENDING_CONFIRMATION,
      },
    });

    await prisma.placement.create({
      data: {
        studentId: neplasatStud.studentProfile!.id,
        offerId: closedOffer.id,
        status: PlacementStatus.NEPLASAT,
      },
    });

    mockGetCurrentUser.mockResolvedValue({
      id: coordUser.id,
      role: UserRole.COORDINATOR,
    });

    await runMinimalReallocationAction();

    const activePlacements = await prisma.placement.findMany({
      where: {
        offerId: activeOffer.id,
        status: { in: [PlacementStatus.CONFIRMED, PlacementStatus.PENDING_CONFIRMATION] },
      },
    });
    assert.strictEqual(activePlacements.length, 1, "Nu trebuie să depășească slotsTotal = 1");
  });
});
