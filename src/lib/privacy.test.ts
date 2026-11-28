import assert from "assert";
import { describe, it, afterAll } from "vitest";
import { PlacementStatus, UserRole } from "@prisma/client";
import { sanitizeStudentProfileForCompany, canCompanyAccessStudentCv } from "./privacy";
import prisma from "./prisma";

describe("Privacy Gate (GDPR P14)", () => {
  it("sanitizează profilul studentului dacă nu a aplicat", () => {
    const rawStudent = {
      id: "stud-test-1",
      firstName: "Ion",
      lastName: "Popescu",
      phone: "+40 712 345 678",
      cvUrl: "/uploads/cvs/cv-test.pdf",
      headline: "Student pasionat de CTI",
    };

    // Cazul A: Studentul NU a aplicat la firmă -> datele de contact sunt mascate
    const sanitizedBlocked = sanitizeStudentProfileForCompany(rawStudent, false);
    assert.strictEqual(sanitizedBlocked.phone, null, "Telefonul trebuie să fie null dacă studentul nu a aplicat");
    assert.strictEqual(sanitizedBlocked.cvUrl, null, "CV-ul trebuie să fie null dacă studentul nu a aplicat");
    assert.strictEqual(sanitizedBlocked.headline, "Student pasionat de CTI", "Headline-ul public trebuie păstrat");

    // Cazul B: Studentul a aplicat la firmă -> datele sunt vizibile
    const sanitizedAllowed = sanitizeStudentProfileForCompany(rawStudent, true);
    assert.strictEqual(sanitizedAllowed.phone, "+40 712 345 678", "Telefonul trebuie să fie vizibil dacă a aplicat");
    assert.strictEqual(sanitizedAllowed.cvUrl, "/uploads/cvs/cv-test.pdf", "CV-ul trebuie să fie vizibil dacă a aplicat");
  });

  const createdUserIds: string[] = [];

  afterAll(async () => {
    if (createdUserIds.length > 0) {
      await prisma.user.deleteMany({
        where: { id: { in: createdUserIds } },
      });
    }
  });

  it("verifică regula canCompanyAccessStudentCv în raport cu preferințele și plasamentele din DB", async () => {
    const uniquePrefix = `privacy-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

    const studentUser = await prisma.user.create({
      data: {
        email: `${uniquePrefix}-student@test.ulbsibiu.ro`,
        passwordHash: "hash",
        firstName: "Student",
        lastName: "Privacy",
        role: UserRole.STUDENT,
        studentProfile: {
          create: {
            specialization: "Calculatoare",
            studyYear: 3,
            group: "CTI-1",
            phone: "0712345678",
            cvUrl: "cv-privacy-test.pdf",
          },
        },
      },
      include: { studentProfile: true },
    });
    createdUserIds.push(studentUser.id);

    const company1User = await prisma.user.create({
      data: {
        email: `${uniquePrefix}-comp1@test.ro`,
        passwordHash: "hash",
        firstName: "Rep",
        lastName: "Comp1",
        role: UserRole.COMPANY_TUTOR,
        companyProfile: {
          create: {
            companyName: "Privacy Test Firm 1",
            cuiCif: `RO-${uniquePrefix}-1`,
            address: "Str. Test 1",
            city: "Sibiu",
            offers: {
              create: {
                title: "Intern Test 1",
                description: "Descriere test",
                location: "Sibiu",
                startDate: new Date("2027-07-05"),
                endDate: new Date("2027-07-25"),
                tutorName: "Tutore Test",
                tutorEmail: "tutore1@test.ro",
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
        firstName: "Rep",
        lastName: "Comp2",
        role: UserRole.COMPANY_TUTOR,
        companyProfile: {
          create: {
            companyName: "Privacy Test Firm 2",
            cuiCif: `RO-${uniquePrefix}-2`,
            address: "Str. Test 2",
            city: "Sibiu",
          },
        },
      },
      include: { companyProfile: true },
    });
    createdUserIds.push(company2User.id);

    const student = studentUser.studentProfile!;
    const company1 = company1User.companyProfile!;
    const company2 = company2User.companyProfile!;
    const offerId = company1.offers[0].id;

    // 2.A: Fără aplicație sau plasament -> Accesul este strict FALSE
    const accessWithoutApp = await canCompanyAccessStudentCv(company1.id, student.id, offerId);
    assert.strictEqual(accessWithoutApp, false);

    // 2.B: Doar clasat de firmă fără aplicare de la student -> Rămâne FALSE
    await prisma.companyApplicantRank.create({
      data: {
        offerId,
        studentId: student.id,
        rank: 1,
      },
    });
    const accessWithOnlyRank = await canCompanyAccessStudentCv(company1.id, student.id, offerId);
    assert.strictEqual(accessWithOnlyRank, false);

    // 2.C: Studentul adaugă oferta în preferințe -> TRUE pentru company1, FALSE pentru company2
    await prisma.studentPreference.create({
      data: {
        studentId: student.id,
        offerId,
        rank: 1,
      },
    });
    const accessWithPref = await canCompanyAccessStudentCv(company1.id, student.id, offerId);
    assert.strictEqual(accessWithPref, true);

    const accessOtherCompany = await canCompanyAccessStudentCv(company2.id, student.id);
    assert.strictEqual(accessOtherCompany, false);

    // 2.D: Fără preferință, dar cu plasament activ la company1 -> TRUE pentru company1, FALSE pentru company2
    await prisma.studentPreference.deleteMany({
      where: { studentId: student.id, offerId },
    });
    await prisma.placement.create({
      data: {
        studentId: student.id,
        offerId,
        status: PlacementStatus.CONFIRMED,
      },
    });

    const accessWithPlacement = await canCompanyAccessStudentCv(company1.id, student.id, offerId);
    assert.strictEqual(accessWithPlacement, true);

    const accessOtherCompanyWithPlacement = await canCompanyAccessStudentCv(company2.id, student.id);
    assert.strictEqual(accessOtherCompanyWithPlacement, false);
  });
});
