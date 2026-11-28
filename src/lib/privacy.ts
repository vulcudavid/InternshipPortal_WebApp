import { prisma } from "@/lib/prisma";
import { PlacementStatus } from "@prisma/client";

const ACTIVE_PLACEMENT_STATUSES: PlacementStatus[] = [
  PlacementStatus.PENDING_CONFIRMATION,
  PlacementStatus.CONFIRMED,
];

/**
 * Verifică dacă o companie are permisiunea legală (GDPR / Privacy Gate)
 * de a accesa CV-ul complet și datele de contact directe ale unui student.
 *
 * REGULĂ DE SECURITATE STRICTĂ (P14):
 * O firmă poate accesa CV-ul și datele de contact ale unui student EXCLUSIV
 * dacă studentul a adăugat cel puțin o ofertă a acelei companii în preferințele sale
 * (StudentPreference) SAU este plasat activ la o ofertă a acelei companii (Placement).
 */
export async function canCompanyAccessStudentCv(
  companyProfileId: string,
  studentId: string,
  targetOfferId?: string
): Promise<boolean> {
  const offerScope = targetOfferId ? { offerId: targetOfferId } : {};

  // 1. Verifică dacă studentul a inclus oferta/ofertele acestei companii în preferințele sale
  const preference = await prisma.studentPreference.findFirst({
    where: {
      ...offerScope,
      studentId,
      offer: {
        companyId: companyProfileId,
      },
    },
    select: { id: true },
  });

  if (preference) {
    return true;
  }

  // 2. Verifică dacă studentul este plasat activ la o ofertă a acestei companii
  const placement = await prisma.placement.findFirst({
    where: {
      ...offerScope,
      studentId,
      status: {
        in: ACTIVE_PLACEMENT_STATUSES,
      },
      offer: {
        companyId: companyProfileId,
      },
    },
    select: { id: true },
  });

  return !!placement;
}

/**
 * Filtrează / maschează datele private (CV, telefon) din profilul studentului
 * atunci când o firmă accesează lista generală de recomandări / feed-ul social.
 */
export function sanitizeStudentProfileForCompany<
  T extends {
    cvUrl?: string | null;
    phone?: string | null;
  }
>(studentProfile: T, canAccessDetails: boolean): T {
  if (canAccessDetails) {
    return studentProfile;
  }

  return {
    ...studentProfile,
    cvUrl: null,
    phone: null,
  };
}
