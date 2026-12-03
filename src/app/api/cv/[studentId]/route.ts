import { NextRequest, NextResponse } from "next/server";
import fs from "fs/promises";
import path from "path";
import prisma from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { canCompanyAccessStudentCv } from "@/lib/privacy";
import { getPrivateCvPath } from "@/lib/storage";
import { validateExternalCvUrl } from "@/lib/cv-url";
import { UserRole } from "@prisma/client";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ studentId: string }> }
) {
  const { studentId } = await context.params;

  const currentUser = await getCurrentUser();
  if (!currentUser) {
    return NextResponse.json(
      { error: "Autentificare necesară pentru a accesa acest CV." },
      { status: 401 }
    );
  }

  // 1. Verificare permisiuni conform contractului Privacy Gate
  let isAllowed = false;

  if (currentUser.role === UserRole.COORDINATOR || currentUser.role === UserRole.ADMIN) {
    isAllowed = true;
  } else if (currentUser.role === UserRole.STUDENT) {
    // Studentul are acces garantat doar la propriul CV
    isAllowed = Boolean(currentUser.studentProfile?.id && currentUser.studentProfile.id === studentId);
  } else if (currentUser.role === UserRole.COMPANY_TUTOR) {
    if (currentUser.companyProfile) {
      isAllowed = await canCompanyAccessStudentCv(currentUser.companyProfile.id, studentId);
    }
  }

  if (!isAllowed) {
    return NextResponse.json(
      {
        error:
          "Acces restricționat (Privacy Gate): Compania nu are dreptul de a vizualiza CV-ul acestui student deoarece acesta nu a aplicat și nu a exprimat nicio preferință pentru ofertele acesteia.",
      },
      { status: 403 }
    );
  }

  // 2. Extragere profil student și cvUrl
  const studentProfile = await prisma.studentProfile.findUnique({
    where: { id: studentId },
    select: { cvUrl: true, user: { select: { firstName: true, lastName: true } } },
  });

  if (!studentProfile || !studentProfile.cvUrl) {
    return NextResponse.json(
      { error: "Studentul specificat nu are un CV încărcat sau profilul nu există." },
      { status: 404 }
    );
  }

  const cvUrl = studentProfile.cvUrl;

  // Dacă este un link extern (ex. Google Drive, LinkedIn, cloud etc.) — validare strictă https:// (anti-open-redirect)
  if (cvUrl.startsWith("http://") || cvUrl.startsWith("https://") || cvUrl.startsWith("//")) {
    try {
      const safeExternalUrl = validateExternalCvUrl(cvUrl);
      return NextResponse.redirect(safeExternalUrl);
    } catch {
      return NextResponse.json(
        { error: "Link-ul extern al CV-ului este invalid sau nesecurizat." },
        { status: 400 }
      );
    }
  }

  const filename = path.basename(cvUrl);
  const publicRoot = path.resolve(process.cwd(), "public");
  const publicRelPath = path.resolve(publicRoot, cvUrl.replace(/^\/+/, ""));
  const candidatePaths = [
    getPrivateCvPath(filename),
    path.join(publicRoot, "uploads", "cvs", filename),
    ...(publicRelPath.startsWith(publicRoot + path.sep) ? [publicRelPath] : []),
  ];

  const sanitizeFilenamePart = (val: string) => val.replace(/[^a-zA-Z0-9._-]/g, "_");
  const downloadFilename = `CV_${sanitizeFilenamePart(studentProfile.user.lastName)}_${sanitizeFilenamePart(studentProfile.user.firstName)}.pdf`;

  for (const filePath of candidatePaths) {
    try {
      const fileBuffer = await fs.readFile(filePath);
      return new Response(fileBuffer, {
        status: 200,
        headers: {
          "Content-Type": "application/pdf",
          "Content-Disposition": `inline; filename="${downloadFilename}"`,
        },
      });
    } catch {
      // Încercăm următoarea cale candidată
    }
  }

  return NextResponse.json(
    { error: "Fișierul CV nu a fost găsit pe server." },
    { status: 404 }
  );
}
