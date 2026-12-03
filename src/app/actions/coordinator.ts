"use server";

import prisma from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { UserRole, PlacementStatus, OfferStatus, ConventionStatus, WorkLogStatus, NotificationType, AuditActionType, MatchingStatus } from "@prisma/client";
import {
  runGaleShapley,
  handleMinimalReallocation,
  buildOfferStudentRanking,
  applyBulkPlacementConfirmation,
  OfferPreferences,
  StudentPreferences,
} from "@/lib/matching";
import { createNotification } from "@/lib/notifications";
import { logAuditEvent } from "@/lib/audit";
import { getSystemSettings } from "@/lib/settings";
import { revalidatePath } from "next/cache";

/**
 * Guard intern pentru verificarea accesului rolului COORDINATOR
 */
export async function requireCoordinatorProfile() {
  const user = await getCurrentUser();

  if (!user || user.role !== UserRole.COORDINATOR) {
    throw new Error("Acces neautorizat. Doar coordonatorii academici pot accesa aceste funcționalități.");
  }

  return { user };
}

export type CoordinatorDashboardData = Awaited<ReturnType<typeof getCoordinatorDashboardData>>;

/**
 * 1. Orchestrare Algoritm Gale-Shapley (Many-to-One)
 * Exclude studenții deja CONFIRMED (D-005) și creează plasamente în PENDING_CONFIRMATION
 */
export async function runMatchingAction(): Promise<{
  created: number;
  updated: number;
  unassigned: string[];
}> {
  const { user } = await requireCoordinatorProfile();
  const now = new Date();

  // 0. Asigurăm existența înregistrării globale și validăm fereastra de timp
  const settings = await getSystemSettings();

  if (!settings.matchingStartAt || !settings.matchingEndAt) {
    throw new Error(
      "Fereastra de timp pentru rularea globală a matching-ului nu este configurată. Setați intervalul în Setări Admin."
    );
  }

  if (now < settings.matchingStartAt) {
    throw new Error(
      `Rularea globală a matching-ului nu este încă permisă. Fereastra se deschide la ${settings.matchingStartAt.toLocaleString("ro-RO")}.`
    );
  }

  if (now > settings.matchingEndAt) {
    throw new Error(
      `Fereastra de timp pentru rularea globală a matching-ului s-a încheiat la ${settings.matchingEndAt.toLocaleString("ro-RO")}.`
    );
  }

  // 0.1 Blocare atomică în PostgreSQL (primul venit, primul servit)
  const lockResult = await prisma.systemSettings.updateMany({
    where: {
      id: "global",
      matchingStatus: MatchingStatus.IDLE,
    },
    data: {
      matchingStatus: MatchingStatus.RUNNING,
      executedById: user.id,
      executedAt: now,
    },
  });

  if (lockResult.count === 0) {
    const current = await prisma.systemSettings.findUnique({
      where: { id: "global" },
      include: {
        executedBy: {
          select: { firstName: true, lastName: true, email: true },
        },
      },
    });

    const executorName =
      `${current?.executedBy?.firstName ?? ""} ${current?.executedBy?.lastName ?? ""}`.trim() ||
      current?.executedBy?.email ||
      "un alt coordonator";
    const execTime = current?.executedAt
      ? current.executedAt.toLocaleString("ro-RO")
      : "necunoscută";

    if (current?.matchingStatus === MatchingStatus.RUNNING) {
      throw new Error(
        `Matching-ul global este deja în curs de execuție de către ${executorName} (pornit la ${execTime}).`
      );
    }

    throw new Error(
      `Matching-ul global a fost deja executat de către ${executorName} la ${execTime}. Pentru ajustări punctuale folosiți Realocare Minimală sau Forțare Manuală.`
    );
  }

  try {
    // a. Citește studenții cu preferințe ordonate
    const studentsWithPrefs = await prisma.studentProfile.findMany({
      where: {
        preferences: { some: {} },
      },
      include: {
        preferences: {
          orderBy: { rank: "asc" },
        },
      },
    });

    // b. Citește studenții deja confirmați (D-005: înghețați, nu sunt atinși de re-rulare)
    const confirmedPlacements = await prisma.placement.findMany({
      where: { status: PlacementStatus.CONFIRMED },
      select: { studentId: true, offerId: true },
    });

    const frozenStudentIds = new Set(confirmedPlacements.map((cp) => cp.studentId));

    // Capacități deja ocupate de studenții confirmați
    const confirmedCountPerOffer = new Map<string, number>();
    for (const cp of confirmedPlacements) {
      confirmedCountPerOffer.set(cp.offerId, (confirmedCountPerOffer.get(cp.offerId) || 0) + 1);
    }

    // c. Filtrează studenții eligibili pentru această rundă
    const eligibleStudents = studentsWithPrefs.filter((s) => !frozenStudentIds.has(s.id));
    const studentsInput: StudentPreferences[] = eligibleStudents.map((s) => ({
      studentId: s.id,
      preferences: s.preferences.map((p) => p.offerId),
    }));

    // d. Citește ofertele active și clasamentele lor (cu fallback pe tieBreakerRule dacă applicantRanks este gol)
    const activeOffers = await prisma.internshipOffer.findMany({
      where: { status: OfferStatus.ACTIVE },
      include: {
        applicantRanks: {
          orderBy: { rank: "asc" },
        },
        preferences: {
          orderBy: [{ createdAt: "asc" }, { studentId: "asc" }],
          select: { studentId: true, createdAt: true },
        },
      },
    });

    const offersInput: OfferPreferences[] = activeOffers.map((offer) => {
      const alreadyConfirmed = confirmedCountPerOffer.get(offer.id) || 0;
      const remainingCapacity = Math.max(0, offer.slotsTotal - alreadyConfirmed);
      const sortedPrefStudentIds = [...offer.preferences]
        .sort((a, b) => {
          // APPLICATION_ORDER (și fallback determinist pentru ACADEMIC_SCORE fără coloană dedicată):
          // crescător după createdAt al preferinței, apoi determinist după studentId
          const timeDiff = a.createdAt.getTime() - b.createdAt.getTime();
          if (timeDiff !== 0 && settings.tieBreakerRule) {
            return timeDiff;
          }
          return a.studentId.localeCompare(b.studentId);
        })
        .map((p) => p.studentId);
      const rawRanking = buildOfferStudentRanking(
        offer.applicantRanks.map((r) => r.studentId),
        sortedPrefStudentIds
      );

      const eligibleRanking = rawRanking.filter((sId) => !frozenStudentIds.has(sId));

      return {
        offerId: offer.id,
        capacity: remainingCapacity,
        studentRanking: eligibleRanking,
      };
    });

    // e. Rulare Gale-Shapley (Deferred Acceptance)
    const result = runGaleShapley(studentsInput, offersInput);

    // f. Persistență tranzacțională în DB
    let created = 0;
    let updated = 0;

    await prisma.$transaction(async (tx) => {
      for (const alloc of result.allocations) {
        const existing = await tx.placement.findUnique({
          where: { studentId: alloc.studentId },
        });

        if (existing) {
          // Dacă nu este CONFIRMED, îl actualizăm cu noul rezultat
          if (existing.status !== PlacementStatus.CONFIRMED) {
            await tx.placement.update({
              where: { studentId: alloc.studentId },
              data: {
                offerId: alloc.offerId,
                status: PlacementStatus.PENDING_CONFIRMATION,
                matchedAt: new Date(),
                cancelledAt: null,
                cancelReason: null,
              },
            });
            updated++;
          }
        } else {
          await tx.placement.create({
            data: {
              studentId: alloc.studentId,
              offerId: alloc.offerId,
              status: PlacementStatus.PENDING_CONFIRMATION,
              matchedAt: new Date(),
            },
          });
          created++;
        }
      }
    });

    // g. Finalizare atomică -> COMPLETED + AuditLog
    await prisma.systemSettings.update({
      where: { id: "global" },
      data: { matchingStatus: MatchingStatus.COMPLETED },
    });

    await logAuditEvent({
      actorId: user.id,
      actionType: AuditActionType.SETTINGS_UPDATE,
      targetEntity: "Matching:GlobalRun",
      details: {
        event: "GLOBAL_MATCHING_COMPLETED",
        before: { matchingStatus: MatchingStatus.IDLE },
        after: {
          matchingStatus: MatchingStatus.COMPLETED,
          created,
          updated,
          unassignedCount: result.unassignedStudents.length,
        },
        reason: "Execuție globală Gale-Shapley în fereastra activă",
      },
    });

    revalidatePath("/");
    return {
      created,
      updated,
      unassigned: result.unassignedStudents,
    };
  } catch (error) {
    // Revenire la IDLE în caz de eroare neașteptată pentru a nu bloca permanent sistemul
    await prisma.systemSettings.updateMany({
      where: {
        id: "global",
        matchingStatus: MatchingStatus.RUNNING,
        executedById: user.id,
      },
      data: {
        matchingStatus: MatchingStatus.IDLE,
        executedById: null,
        executedAt: null,
      },
    });
    throw error;
  }
}

/**
 * 2. Confirmare Individuală Plasament (PENDING_CONFIRMATION -> CONFIRMED)
 */
export async function confirmPlacement(placementId: string): Promise<{ success: boolean }> {
  await requireCoordinatorProfile();

  const placement = await prisma.placement.findUnique({
    where: { id: placementId },
  });

  if (!placement) {
    throw new Error("Plasamentul specificat nu a fost găsit.");
  }

  if (placement.status !== PlacementStatus.PENDING_CONFIRMATION) {
    throw new Error("Doar plasamentele în așteptare de confirmare (PENDING_CONFIRMATION) pot fi confirmate.");
  }

  await prisma.placement.update({
    where: { id: placementId },
    data: {
      status: PlacementStatus.CONFIRMED,
      confirmedAt: new Date(),
    },
  });

  revalidatePath("/");
  return { success: true };
}

/**
 * 3. Confirmare în Masă (Bulk Confirm) a tuturor plasamentelor PENDING
 */
export async function confirmAllPlacements(): Promise<{ confirmed: number }> {
  await requireCoordinatorProfile();

  const placements = await prisma.placement.findMany({
    select: { id: true, status: true },
  });
  const { confirmedIds, confirmedCount } = applyBulkPlacementConfirmation(placements);

  if (confirmedIds.length > 0) {
    await prisma.placement.updateMany({
      where: {
        id: { in: confirmedIds },
        status: PlacementStatus.PENDING_CONFIRMATION,
      },
      data: {
        status: PlacementStatus.CONFIRMED,
        confirmedAt: new Date(),
      },
    });
  }

  revalidatePath("/");
  return { confirmed: confirmedCount };
}

/**
 * 4. Anulare Plasament de către Coordonator (D-005)
 */
export async function cancelPlacementByCoordinator(
  placementId: string,
  reason?: string
): Promise<{ success: boolean }> {
  const { user } = await requireCoordinatorProfile();

  const placement = await prisma.placement.findUnique({
    where: { id: placementId },
  });

  if (!placement) {
    throw new Error("Plasamentul specificat nu a fost găsit.");
  }

  const trimmedReason = reason?.trim() || "Anulat de coordonator";

  await prisma.placement.update({
    where: { id: placementId },
    data: {
      status: PlacementStatus.CANCELLED_BY_COORDINATOR,
      cancelledAt: new Date(),
      cancelReason: reason?.trim() || null,
    },
  });

  await logAuditEvent({
    actorId: user.id,
    actionType: AuditActionType.SETTINGS_UPDATE,
    targetEntity: `Placement:${placementId}`,
    details: {
      event: "PLACEMENT_CANCELLED_BY_COORDINATOR",
      before: {
        status: placement.status,
        studentId: placement.studentId,
        offerId: placement.offerId,
      },
      after: {
        status: PlacementStatus.CANCELLED_BY_COORDINATOR,
        studentId: placement.studentId,
        offerId: placement.offerId,
      },
      reason: trimmedReason,
    },
  });

  revalidatePath("/");
  return { success: true };
}

/**
 * 4.1 Realocare Minimală pentru studenți nealocați sau care au refuzat locul (Cerința 9)
 * Apelează handleMinimalReallocation fără a modifica sau afecta studenții cu status CONFIRMED.
 */
export async function runMinimalReallocationAction(): Promise<{
  newlyAssignedCount: number;
  message: string;
}> {
  const { user } = await requireCoordinatorProfile();

  // a. Plasamentele CONFIRMED sunt înghețate; atât CONFIRMED, cât și PENDING_CONFIRMATION ocupă capacitate
  const occupiedPlacements = await prisma.placement.findMany({
    where: {
      status: {
        in: [PlacementStatus.CONFIRMED, PlacementStatus.PENDING_CONFIRMATION],
      },
    },
    select: { studentId: true, offerId: true, status: true },
  });
  const frozenStudentIds = new Set(
    occupiedPlacements
      .filter((p) => p.status === PlacementStatus.CONFIRMED)
      .map((cp) => cp.studentId)
  );

  // b. Identificăm plasamentele refuzate, anulate sau NEPLASAT (retragere ofertă)
  const exceptionPlacements = await prisma.placement.findMany({
    where: {
      status: {
        in: [
          PlacementStatus.REFUSED_BY_STUDENT,
          PlacementStatus.CANCELLED_BY_COORDINATOR,
          PlacementStatus.NEPLASAT,
        ],
      },
    },
    select: { id: true, studentId: true, offerId: true, status: true },
  });

  const refusedPlacements = exceptionPlacements.filter(
    (p) =>
      p.status === PlacementStatus.REFUSED_BY_STUDENT ||
      p.status === PlacementStatus.CANCELLED_BY_COORDINATOR
  );
  const neplasatPlacements = exceptionPlacements.filter(
    (p) => p.status === PlacementStatus.NEPLASAT
  );
  const affectedOfferIds = [...new Set(neplasatPlacements.map((p) => p.offerId))];

  // c. Oferte active și preferințe candidați
  const activeOffers = await prisma.internshipOffer.findMany({
    where: { status: OfferStatus.ACTIVE },
    include: {
      applicantRanks: { orderBy: { rank: "asc" } },
      preferences: {
        orderBy: [{ createdAt: "asc" }, { studentId: "asc" }],
        select: { studentId: true },
      },
    },
  });

  const offersInput: OfferPreferences[] = activeOffers.map((o) => ({
    offerId: o.id,
    capacity: o.slotsTotal,
    studentRanking: buildOfferStudentRanking(
      o.applicantRanks.map((r) => r.studentId),
      o.preferences.map((p) => p.studentId)
    ),
  }));

  const studentsWithPrefs = await prisma.studentProfile.findMany({
    where: { preferences: { some: {} } },
    include: {
      preferences: { orderBy: { rank: "asc" } },
    },
  });

  const studentsInput: StudentPreferences[] = studentsWithPrefs.map((s) => ({
    studentId: s.id,
    preferences: s.preferences.map((p) => p.offerId),
  }));

  const currentPlacements = occupiedPlacements.map((p) => ({
    studentId: p.studentId,
    offerId: p.offerId,
  }));
  const allNewlyAssigned: { studentId: string; offerId: string }[] = [];

  // d.1. Pentru ofertele retrase (studenți în NEPLASAT), rulăm realocarea minimală per ofertă afectată
  for (const affectedOfferId of affectedOfferIds) {
    const affectedForOffer = neplasatPlacements
      .filter((p) => p.offerId === affectedOfferId)
      .map((p) => ({ studentId: p.studentId, offerId: p.offerId }));

    const result = handleMinimalReallocation(
      [...currentPlacements, ...affectedForOffer],
      {
        type: "COMPANY_WITHDREW_OFFER",
        offerId: affectedOfferId,
      },
      offersInput,
      studentsInput
    );

    for (const newMatch of result.newlyAssigned) {
      if (!frozenStudentIds.has(newMatch.studentId)) {
        allNewlyAssigned.push(newMatch);
        currentPlacements.push(newMatch);
      }
    }
  }

  // d.2. Pentru fiecare plasament refuzat sau anulat, rulăm realocarea minimală
  for (const refused of refusedPlacements) {
    const result = handleMinimalReallocation(
      currentPlacements,
      {
        type: "STUDENT_REFUSED",
        studentId: refused.studentId,
        offerId: refused.offerId,
      },
      offersInput,
      studentsInput
    );

    for (const newMatch of result.newlyAssigned) {
      if (!frozenStudentIds.has(newMatch.studentId)) {
        allNewlyAssigned.push(newMatch);
        currentPlacements.push(newMatch);
      }
    }
  }

  // e. Persistăm noile alocări fără a afecta studenții confirmați
  if (allNewlyAssigned.length > 0) {
    await prisma.$transaction(async (tx) => {
      for (const match of allNewlyAssigned) {
        await tx.placement.upsert({
          where: { studentId: match.studentId },
          create: {
            studentId: match.studentId,
            offerId: match.offerId,
            status: PlacementStatus.PENDING_CONFIRMATION,
            matchedAt: new Date(),
          },
          update: {
            offerId: match.offerId,
            status: PlacementStatus.PENDING_CONFIRMATION,
            matchedAt: new Date(),
            cancelledAt: null,
            cancelReason: null,
          },
        });

        const stud = await tx.studentProfile.findUnique({
          where: { id: match.studentId },
          include: { user: true },
        });
        const off = await tx.internshipOffer.findUnique({
          where: { id: match.offerId },
          include: { company: true },
        });

        if (stud && off) {
          await tx.notification.create({
            data: {
              userId: stud.user.id,
              title: "Loc nou repartizat provizoriu",
              message: `Ați primit o nouă repartizare pentru oferta "${off.title}" (${off.company.companyName}) în urma realocării minimale.`,
              type: NotificationType.SYSTEM_ALERT,
            },
          });
        }
      }
    });
  }

  await logAuditEvent({
    actorId: user.id,
    actionType: AuditActionType.SETTINGS_UPDATE,
    targetEntity: "Matching:MinimalReallocation",
    details: {
      event: "MINIMAL_REALLOCATION",
      before: {
        frozenConfirmedCount: frozenStudentIds.size,
        refusedOrCancelledCount: refusedPlacements.length,
        neplasatCount: neplasatPlacements.length,
      },
      after: {
        newlyAssignedCount: allNewlyAssigned.length,
        newlyAssigned: allNewlyAssigned,
      },
      reason: "Realocare minimală pentru excepții umane fără afectarea studenților CONFIRMED",
    },
  });

  revalidatePath("/");
  return {
    newlyAssignedCount: allNewlyAssigned.length,
    message:
      allNewlyAssigned.length > 0
        ? `Realocarea minimală a asociat ${allNewlyAssigned.length} studenți pe locurile eliberate.`
        : "Nu au fost găsite noi potriviri compatibile pentru studenții nealocați.",
  };
}

/**
 * 4.2 Forțare manuală pereche (Student <-> Ofertă) de către Coordonator
 * Păstrează neatinși ceilalți studenți cu plasament CONFIRMED și salvează audit + notificări.
 */
export async function forceManualPlacement(
  studentId: string,
  offerId: string,
  reason: string
): Promise<{ success: boolean; placementId: string }> {
  const { user } = await requireCoordinatorProfile();
  const trimmedReason = reason?.trim();
  if (!trimmedReason) {
    throw new Error("Motivul forțării manuale a perechii este obligatoriu.");
  }

  const { placement, previousState, studentUserId, companyUserId, offerTitle, companyName, studentName } =
    await prisma.$transaction(async (tx) => {
      const student = await tx.studentProfile.findUnique({
        where: { id: studentId },
        include: { user: true, placement: true },
      });
      if (!student) {
        throw new Error("Studentul specificat nu a fost găsit.");
      }
      if (student.placement?.status === PlacementStatus.CONFIRMED) {
        throw new Error("Studentul are deja un plasament CONFIRMED și nu poate fi mutat.");
      }

      const offer = await tx.internshipOffer.findUnique({
        where: { id: offerId },
        include: {
          company: true,
          placements: {
            where: { status: PlacementStatus.CONFIRMED },
            select: { id: true, studentId: true },
          },
        },
      });
      if (!offer) {
        throw new Error("Oferta specificată nu a fost găsită.");
      }
      if (offer.placements.length >= offer.slotsTotal) {
        throw new Error("Oferta are deja toate locurile ocupate de studenți CONFIRMED.");
      }

      const prevState = student.placement
        ? { offerId: student.placement.offerId, status: student.placement.status }
        : null;

      const now = new Date();
      const upserted = await tx.placement.upsert({
        where: { studentId },
        create: {
          studentId,
          offerId,
          status: PlacementStatus.CONFIRMED,
          matchedAt: now,
          confirmedAt: now,
        },
        update: {
          offerId,
          status: PlacementStatus.CONFIRMED,
          matchedAt: now,
          confirmedAt: now,
          cancelledAt: null,
          cancelReason: null,
        },
      });

      return {
        placement: upserted,
        previousState: prevState,
        studentUserId: student.userId,
        companyUserId: offer.company.userId,
        offerTitle: offer.title,
        companyName: offer.company.companyName,
        studentName: `${student.user.firstName} ${student.user.lastName}`,
      };
    });

  await createNotification({
    userId: studentUserId,
    title: "Plasament atribuit manual de coordonator",
    message: `Coordonatorul academic v-a repartizat manual la oferta "${offerTitle}" (${companyName}). Motiv: ${trimmedReason}`,
    type: NotificationType.SYSTEM_ALERT,
  });

  await createNotification({
    userId: companyUserId,
    title: "Student repartizat manual la ofertă",
    message: `Studentul ${studentName} a fost repartizat manual de coordonator la oferta "${offerTitle}". Motiv: ${trimmedReason}`,
    type: NotificationType.SYSTEM_ALERT,
  });

  await logAuditEvent({
    actorId: user.id,
    actionType: AuditActionType.SETTINGS_UPDATE,
    targetEntity: `Placement:${placement.id}`,
    details: {
      event: "MANUAL_PLACEMENT_OVERRIDE",
      before: previousState,
      after: { offerId, status: PlacementStatus.CONFIRMED },
      studentId,
      offerId,
      reason: trimmedReason,
    },
  });

  revalidatePath("/");
  return { success: true, placementId: placement.id };
}

/**
 * 5. Colectare Date Dashboard Coordonator (Statistici KPI & Istoric Plasamente)
 */
export async function getCoordinatorDashboardData() {
  await requireCoordinatorProfile();

  const [
    totalEligibleStudents,
    placementsGrouped,
    activePlacedCount,
    conventionsMissing,
    validatedHoursAgg,
    recentPlacements,
  ] = await Promise.all([
    // Studenți cu cel puțin o preferință de practică
    prisma.studentProfile.count({
      where: { preferences: { some: {} } },
    }),
    // Grup per status pe Placement
    prisma.placement.groupBy({
      by: ["status"],
      _count: { id: true },
    }),
    // Studenți cu plasament activ (CONFIRMED sau PENDING_CONFIRMATION)
    prisma.placement.count({
      where: {
        status: { in: [PlacementStatus.CONFIRMED, PlacementStatus.PENDING_CONFIRMATION] },
      },
    }),
    // Plasamente CONFIRMED care nu au convenție sau sunt încă nesemnate/neaprobate
    prisma.placement.count({
      where: {
        status: PlacementStatus.CONFIRMED,
        OR: [
          { convention: null },
          {
            convention: {
              status: {
                in: [ConventionStatus.DRAFT, ConventionStatus.GENERATED],
              },
            },
          },
        ],
      },
    }),
    // Suma reală a orelor validate de către tutore (Cerința 8)
    prisma.workLog.aggregate({
      where: {
        status: WorkLogStatus.VALIDATED_TUTOR,
      },
      _sum: {
        hoursWorked: true,
      },
    }),
    // Ultimele plasamente cu calculul orelor validate per student
    prisma.placement.findMany({
      take: 50,
      orderBy: { updatedAt: "desc" },
      include: {
        student: {
          select: {
            id: true,
            specialization: true,
            studyYear: true,
            group: true,
            user: {
              select: {
                firstName: true,
                lastName: true,
              },
            },
          },
        },
        offer: {
          select: {
            id: true,
            title: true,
            company: {
              select: {
                companyName: true,
              },
            },
          },
        },
        convention: {
          select: {
            id: true,
            status: true,
            conventionNumber: true,
            generatedPdfUrl: true,
            signedPdfUrl: true,
            signedAt: true,
            approvedAt: true,
          },
        },
        workLogs: {
          where: {
            status: WorkLogStatus.VALIDATED_TUTOR,
          },
          select: {
            hoursWorked: true,
          },
        },
      },
    }),
  ]);

  let totalConfirmed = 0;
  let totalPending = 0;
  let totalCancelled = 0;

  for (const item of placementsGrouped) {
    if (item.status === PlacementStatus.CONFIRMED) {
      totalConfirmed += item._count.id;
    } else if (item.status === PlacementStatus.PENDING_CONFIRMATION) {
      totalPending += item._count.id;
    } else if (
      item.status === PlacementStatus.CANCELLED_BY_COMPANY ||
      item.status === PlacementStatus.CANCELLED_BY_COORDINATOR ||
      item.status === PlacementStatus.REFUSED_BY_STUDENT
    ) {
      totalCancelled += item._count.id;
    }
  }

  const totalUnplaced = Math.max(0, totalEligibleStudents - activePlacedCount);
  const totalValidatedHours = validatedHoursAgg._sum.hoursWorked || 0;

  // 7. Lista detaliată a studenților neplasați (pentru vizibilitate imediată a Coordonatorului - DoD #5)
  const placedStudentIds = new Set(
    recentPlacements
      .filter((p) => p.status === PlacementStatus.CONFIRMED || p.status === PlacementStatus.PENDING_CONFIRMATION)
      .map((p) => p.student.id)
  );

  const allEligibleStudents = await prisma.studentProfile.findMany({
    where: {
      preferences: { some: {} },
    },
    include: {
      user: {
        select: {
          firstName: true,
          lastName: true,
          email: true,
        },
      },
      preferences: {
        include: {
          offer: {
            include: {
              company: {
                select: { companyName: true },
              },
            },
          },
        },
        orderBy: { rank: "asc" },
      },
      placement: true,
    },
  });

  const unplacedStudents = allEligibleStudents
    .filter((s) => !placedStudentIds.has(s.id))
    .map((s) => ({
      id: s.id,
      firstName: s.user.firstName,
      lastName: s.user.lastName,
      email: s.user.email,
      specialization: s.specialization,
      studyYear: s.studyYear,
      group: s.group,
      phone: s.phone,
      preferencesCount: s.preferences.length,
      topPreference: s.preferences[0]
        ? `${s.preferences[0].offer.title} (${s.preferences[0].offer.company.companyName})`
        : "Nicio preferință",
      placementStatus: s.placement?.status || PlacementStatus.NEPLASAT,
      cancelReason: s.placement?.cancelReason || null,
    }));

  const systemSettings = await getSystemSettings();

  return {
    matchingSettings: {
      matchingStartAt: systemSettings.matchingStartAt ? systemSettings.matchingStartAt.toISOString() : null,
      matchingEndAt: systemSettings.matchingEndAt ? systemSettings.matchingEndAt.toISOString() : null,
      matchingStatus: systemSettings.matchingStatus,
      executedAt: systemSettings.executedAt ? systemSettings.executedAt.toISOString() : null,
      executedBy: systemSettings.executedBy
        ? {
            firstName: systemSettings.executedBy.firstName,
            lastName: systemSettings.executedBy.lastName,
            email: systemSettings.executedBy.email,
          }
        : null,
    },
    stats: {
      totalEligibleStudents,
      totalConfirmed,
      totalPending,
      totalUnplaced: unplacedStudents.length > 0 ? unplacedStudents.length : totalUnplaced,
      totalCancelled,
      conventionsMissing,
      totalValidatedHours,
    },
    unplacedStudents,
    recentPlacements: recentPlacements.map((p) => ({
      id: p.id,
      status: p.status,
      matchedAt: p.matchedAt,
      confirmedAt: p.confirmedAt,
      cancelledAt: p.cancelledAt,
      cancelReason: p.cancelReason,
      validatedHours: p.workLogs.reduce((sum, w) => sum + w.hoursWorked, 0),
      student: {
        id: p.student.id,
        specialization: p.student.specialization,
        studyYear: p.student.studyYear,
        group: p.student.group,
        user: {
          firstName: p.student.user.firstName,
          lastName: p.student.user.lastName,
        },
      },
      offer: {
        id: p.offer.id,
        title: p.offer.title,
        company: {
          companyName: p.offer.company.companyName,
        },
      },
      convention: p.convention,
    })),
  };
}

/**
 * 6. Export Date Plasamente în format CSV (fără date personale de contact GDPR, cu ore validate - Cerința 8)
 */
export async function exportPlacementsCsv(): Promise<{
  csv: string;
  filename: string;
}> {
  await requireCoordinatorProfile();

  const placements = await prisma.placement.findMany({
    orderBy: { matchedAt: "desc" },
    include: {
      student: {
        select: {
          specialization: true,
          studyYear: true,
          group: true,
          user: {
            select: {
              firstName: true,
              lastName: true,
            },
          },
        },
      },
      offer: {
        select: {
          title: true,
          company: {
            select: {
              companyName: true,
            },
          },
        },
      },
      workLogs: {
        where: {
          status: WorkLogStatus.VALIDATED_TUTOR,
        },
        select: {
          hoursWorked: true,
        },
      },
    },
  });

  const escapeCsv = (val: string | number | null | undefined): string => {
    if (val === null || val === undefined) return "";
    const str = String(val);
    if (str.includes(",") || str.includes('"') || str.includes("\n")) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const headers = [
    "placement_id",
    "student_name",
    "specialization",
    "study_year",
    "group",
    "company_name",
    "offer_title",
    "status",
    "validated_hours",
    "matched_at",
    "confirmed_at",
  ];

  const rows = placements.map((p) => {
    const validatedHours = p.workLogs.reduce((sum, w) => sum + w.hoursWorked, 0);
    return [
      escapeCsv(p.id),
      escapeCsv(`${p.student.user.firstName} ${p.student.user.lastName}`),
      escapeCsv(p.student.specialization),
      escapeCsv(p.student.studyYear),
      escapeCsv(p.student.group),
      escapeCsv(p.offer.company.companyName),
      escapeCsv(p.offer.title),
      escapeCsv(p.status),
      escapeCsv(validatedHours),
      escapeCsv(p.matchedAt.toISOString()),
      escapeCsv(p.confirmedAt ? p.confirmedAt.toISOString() : ""),
    ];
  });

  const csv = [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
  const filename = `plasamente-${new Date().toISOString().slice(0, 10)}.csv`;

  return { csv, filename };
}
