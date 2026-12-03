import { WorkLogStatus } from "@prisma/client";

export interface WorkLogGroupable {
  id: string;
  date: Date | string;
  hoursWorked: number;
  status: WorkLogStatus;
}

export type WeeklyAggregatedStatus = "APPROVED" | "PENDING" | "REJECTED" | "PARTIAL";

export interface WorkLogWeekGroup<T extends WorkLogGroupable> {
  weekKey: string; // YYYY-MM-DD (Monday UTC)
  weekStart: Date;
  weekEnd: Date;
  totalHours: number;
  validatedHours: number;
  pendingHours: number;
  rejectedHours: number;
  entryCount: number;
  pendingCount: number;
  aggregatedStatus: WeeklyAggregatedStatus;
  logs: T[];
}

/**
 * Calculează intervalul săptămânii calendaristice (Luni–Duminică, UTC) pentru o dată dată.
 */
export function getWeekBoundsFromDate(dateInput: Date | string): {
  weekKey: string;
  weekStart: Date;
  weekEnd: Date;
} {
  const d = new Date(dateInput);
  if (isNaN(d.getTime())) {
    throw new Error("Dată invalidă pentru calculul săptămânii.");
  }

  const utcMidnight = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
  const dayOfWeek = new Date(utcMidnight).getUTCDay(); // 0 = Duminică, 1 = Luni .. 6 = Sâmbătă
  const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;

  const mondayMs = utcMidnight + diffToMonday * 24 * 60 * 60 * 1000;
  const sundayEndMs = mondayMs + 6 * 24 * 60 * 60 * 1000 + (24 * 60 * 60 * 1000 - 1);

  const weekStart = new Date(mondayMs);
  const weekEnd = new Date(sundayEndMs);
  const weekKey = weekStart.toISOString().slice(0, 10);

  return { weekKey, weekStart, weekEnd };
}

/**
 * Parsează și validează o cheie săptămânală YYYY-MM-DD (Luni) în interval [start, end].
 */
export function parseWeekKeyRange(weekKey: string): { start: Date; end: Date } {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(weekKey)) {
    throw new Error("Format invalid pentru săptămâna selectată (așteptat YYYY-MM-DD).");
  }

  const parsed = new Date(`${weekKey}T00:00:00.000Z`);
  if (isNaN(parsed.getTime())) {
    throw new Error("Cheia săptămânii este invalidă.");
  }

  const bounds = getWeekBoundsFromDate(parsed);
  if (bounds.weekKey !== weekKey) {
    throw new Error("Cheia săptămânii trebuie să corespundă zilei de Luni.");
  }

  return { start: bounds.weekStart, end: bounds.weekEnd };
}

/**
 * Grupează pontajele pe săptămâni calendaristice (Luni–Duminică),
 * calculând totalul de ore, numărul de intrări și statusul agregat.
 */
export function groupWorkLogsByWeek<T extends WorkLogGroupable>(
  logs: T[]
): WorkLogWeekGroup<T>[] {
  const groupsMap = new Map<string, WorkLogWeekGroup<T>>();

  for (const log of logs) {
    const { weekKey, weekStart, weekEnd } = getWeekBoundsFromDate(log.date);
    let group = groupsMap.get(weekKey);
    if (!group) {
      group = {
        weekKey,
        weekStart,
        weekEnd,
        totalHours: 0,
        validatedHours: 0,
        pendingHours: 0,
        rejectedHours: 0,
        entryCount: 0,
        pendingCount: 0,
        aggregatedStatus: "PENDING",
        logs: [],
      };
      groupsMap.set(weekKey, group);
    }

    group.logs.push(log);
    group.entryCount += 1;
    group.totalHours += log.hoursWorked;

    if (log.status === WorkLogStatus.VALIDATED_TUTOR) {
      group.validatedHours += log.hoursWorked;
    } else if (log.status === WorkLogStatus.PENDING) {
      group.pendingHours += log.hoursWorked;
      group.pendingCount += 1;
    } else if (log.status === WorkLogStatus.REJECTED) {
      group.rejectedHours += log.hoursWorked;
    }
  }

  const result = Array.from(groupsMap.values());
  for (const group of result) {
    group.logs.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

    const validatedCount = group.logs.filter((l) => l.status === WorkLogStatus.VALIDATED_TUTOR).length;
    const rejectedCount = group.logs.filter((l) => l.status === WorkLogStatus.REJECTED).length;

    if (validatedCount === group.entryCount) {
      group.aggregatedStatus = "APPROVED";
    } else if (group.pendingCount === group.entryCount) {
      group.aggregatedStatus = "PENDING";
    } else if (rejectedCount === group.entryCount) {
      group.aggregatedStatus = "REJECTED";
    } else {
      group.aggregatedStatus = "PARTIAL";
    }
  }

  result.sort((a, b) => b.weekKey.localeCompare(a.weekKey));
  return result;
}
