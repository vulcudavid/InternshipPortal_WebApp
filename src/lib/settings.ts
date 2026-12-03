import prisma from "@/lib/prisma";
import { MatchingStatus, TieBreakerRule } from "@prisma/client";

export interface SystemSettingsData {
  id: string;
  requiredHours: number;
  tieBreakerRule: TieBreakerRule;
  matchingStartAt: Date | null;
  matchingEndAt: Date | null;
  matchingStatus: MatchingStatus;
  executedById: string | null;
  executedAt: Date | null;
  executedBy?: {
    id: string;
    firstName: string;
    lastName: string;
    email: string;
  } | null;
  updatedAt: Date;
}

const SETTINGS_INCLUDE = {
  executedBy: {
    select: {
      id: true,
      firstName: true,
      lastName: true,
      email: true,
    },
  },
} as const;

/**
 * Obține setările globale de sistem. Dacă nu există, le inițializează cu valorile implicite (120 ore, APPLICATION_ORDER).
 */
export async function getSystemSettings(): Promise<SystemSettingsData> {
  const existing = await prisma.systemSettings.findUnique({
    where: { id: "global" },
    include: SETTINGS_INCLUDE,
  });

  if (existing) {
    return existing;
  }

  // Creare idempotentă cu valorile default
  return await prisma.systemSettings.upsert({
    where: { id: "global" },
    update: {},
    create: {
      id: "global",
      requiredHours: 120,
      tieBreakerRule: TieBreakerRule.APPLICATION_ORDER,
    },
    include: SETTINGS_INCLUDE,
  });
}

export function assertSupportedTieBreakerRule(rule: TieBreakerRule): void {
  if (rule === TieBreakerRule.ACADEMIC_SCORE) {
    throw new Error(
      "Regula ACADEMIC_SCORE este indisponibilă deoarece profilul studentului nu conține o medie academică; utilizați APPLICATION_ORDER."
    );
  }
  if (rule !== TieBreakerRule.APPLICATION_ORDER) {
    throw new Error("Regula de departajare este invalidă. Valoare permisă: APPLICATION_ORDER.");
  }
}

/**
 * Actualizează setările globale de practică și fereastra/lock-ul de matching
 */
export async function updateSystemSettings(params: {
  requiredHours?: number;
  tieBreakerRule?: TieBreakerRule;
  matchingStartAt?: Date | string | null;
  matchingEndAt?: Date | string | null;
  resetMatchingLock?: boolean;
}): Promise<SystemSettingsData> {
  const dataToUpdate: {
    requiredHours?: number;
    tieBreakerRule?: TieBreakerRule;
    matchingStartAt?: Date | null;
    matchingEndAt?: Date | null;
    matchingStatus?: MatchingStatus;
    executedById?: string | null;
    executedAt?: Date | null;
  } = {};

  if (params.requiredHours !== undefined) {
    if (params.requiredHours <= 0 || !Number.isInteger(params.requiredHours)) {
      throw new Error("Numărul de ore obligatorii trebuie să fie un întreg pozitiv.");
    }
    dataToUpdate.requiredHours = params.requiredHours;
  }

  if (params.tieBreakerRule !== undefined) {
    assertSupportedTieBreakerRule(params.tieBreakerRule);
    dataToUpdate.tieBreakerRule = params.tieBreakerRule;
  }

  if (params.matchingStartAt !== undefined) {
    dataToUpdate.matchingStartAt = params.matchingStartAt ? new Date(params.matchingStartAt) : null;
  }

  if (params.matchingEndAt !== undefined) {
    dataToUpdate.matchingEndAt = params.matchingEndAt ? new Date(params.matchingEndAt) : null;
  }

  const effectiveStart = dataToUpdate.matchingStartAt;
  const effectiveEnd = dataToUpdate.matchingEndAt;
  if (effectiveStart && effectiveEnd && effectiveStart >= effectiveEnd) {
    throw new Error("Data de început a ferestrei de matching trebuie să fie anterioară datei de sfârșit.");
  }

  if (params.resetMatchingLock) {
    dataToUpdate.matchingStatus = MatchingStatus.IDLE;
    dataToUpdate.executedById = null;
    dataToUpdate.executedAt = null;
  }

  return await prisma.systemSettings.upsert({
    where: { id: "global" },
    update: dataToUpdate,
    create: {
      id: "global",
      requiredHours: params.requiredHours ?? 120,
      tieBreakerRule: params.tieBreakerRule ?? TieBreakerRule.APPLICATION_ORDER,
      matchingStartAt: dataToUpdate.matchingStartAt ?? null,
      matchingEndAt: dataToUpdate.matchingEndAt ?? null,
      matchingStatus: MatchingStatus.IDLE,
    },
    include: SETTINGS_INCLUDE,
  });
}
