import { describe, it, expect } from "vitest";
import { TieBreakerRule, WorkLogStatus } from "@prisma/client";
import { groupWorkLogsByWeek, parseWeekKeyRange } from "./work-log";
import { assertStudentGdprConsent } from "./gdpr";
import { assertSupportedTieBreakerRule } from "./settings";

describe("Compliance, Weekly WorkLog & TieBreaker Suite (Issue #45)", () => {
  describe("1. Grupare săptămânală WorkLog (Luni–Duminică)", () => {
    it("grupează corect pe mai multe săptămâni, respectă granița Duminică/Luni și calculează totaluri/status", () => {
      const logs = [
        // Săptămâna 2026-07-06 (Luni) – 2026-07-12 (Duminică)
        { id: "l1", date: "2026-07-06T10:00:00.000Z", hoursWorked: 6, status: WorkLogStatus.PENDING },
        { id: "l2", date: "2026-07-08T10:00:00.000Z", hoursWorked: 6, status: WorkLogStatus.VALIDATED_TUTOR },
        // Graniță Duminică (aparține săptămânii 2026-06-29)
        { id: "l3", date: "2026-07-05T18:00:00.000Z", hoursWorked: 4, status: WorkLogStatus.VALIDATED_TUTOR },
        // Luni din aceeași săptămână anterioară (2026-06-29)
        { id: "l4", date: "2026-06-29T09:00:00.000Z", hoursWorked: 8, status: WorkLogStatus.VALIDATED_TUTOR },
      ];

      const groups = groupWorkLogsByWeek(logs);
      expect(groups).toHaveLength(2);

      // Cea mai recentă săptămână prima: 2026-07-06
      expect(groups[0].weekKey).toBe("2026-07-06");
      expect(groups[0].totalHours).toBe(12);
      expect(groups[0].validatedHours).toBe(6);
      expect(groups[0].pendingHours).toBe(6);
      expect(groups[0].pendingCount).toBe(1);
      expect(groups[0].aggregatedStatus).toBe("PARTIAL");

      // Săptămâna anterioară: 2026-06-29 (include atât Luni 29 iun cât și Duminică 5 iul)
      expect(groups[1].weekKey).toBe("2026-06-29");
      expect(groups[1].totalHours).toBe(12);
      expect(groups[1].validatedHours).toBe(12);
      expect(groups[1].pendingCount).toBe(0);
      expect(groups[1].aggregatedStatus).toBe("APPROVED");
    });

    it("validează cheia săptămânală (Luni YYYY-MM-DD) în parseWeekKeyRange", () => {
      const range = parseWeekKeyRange("2026-06-29");
      expect(range.start.toISOString()).toBe("2026-06-29T00:00:00.000Z");
      expect(range.end.toISOString()).toBe("2026-07-05T23:59:59.999Z");

      // Marți 2026-06-30 nu e Luni -> respinge
      expect(() => parseWeekKeyRange("2026-06-30")).toThrow(/Luni/i);
      expect(() => parseWeekKeyRange("invalid")).toThrow();
    });
  });

  describe("2. Consimțământ GDPR obligatoriu", () => {
    it("respinge salvarea profilului / aplicarea fără consimțământ și acceptă când e true", () => {
      expect(() => assertStudentGdprConsent(false)).toThrow(/GDPR este obligatoriu/i);
      expect(() => assertStudentGdprConsent(null)).toThrow(/GDPR este obligatoriu/i);
      expect(() => assertStudentGdprConsent(undefined)).toThrow(/GDPR este obligatoriu/i);
      expect(() => assertStudentGdprConsent(true)).not.toThrow();
    });
  });

  describe("3. TieBreakerRule — respingere ACADEMIC_SCORE neimplementat", () => {
    it("acceptă APPLICATION_ORDER și respinge ACADEMIC_SCORE cu mesaj explicit", () => {
      expect(() => assertSupportedTieBreakerRule(TieBreakerRule.APPLICATION_ORDER)).not.toThrow();
      expect(() => assertSupportedTieBreakerRule(TieBreakerRule.ACADEMIC_SCORE)).toThrow(
        /ACADEMIC_SCORE este indisponibilă/i
      );
    });
  });
});
