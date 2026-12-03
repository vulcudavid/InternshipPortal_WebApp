import fs from "fs/promises";
import path from "path";
import { execSync } from "child_process";
import { buildConventionPdfBuffer } from "../src/lib/conventions/pdf-builder";
import { ConventionData } from "../src/lib/conventions/types";

async function generateSamplePreview() {
  const imagesDir = path.join(process.cwd(), "docs", "images");
  await fs.mkdir(imagesDir, { recursive: true });

  const sampleData: ConventionData = {
    conventionNumber: "ULBS-ING-2026-GRAFF01",
    dateStr: "04.12.2026",
    facultyName: "Facultatea de Inginerie",
    universityName: "Universitatea „Lucian Blaga” din Sibiu",
    universityAddress: "str. Emil Cioran nr. 4, Sibiu",
    decanName: "Prof.univ.dr.ing. Maria Vințan",
    supervisorName: "Conf.univ.dr.ing. Mihai Ionescu",
    supervisorPhone: "0269/217928",
    supervisorEmail: "coordonator.practica@ulbsibiu.ro",
    companyName: "Graffino Software SRL",
    companyAddress: "Calea Dumbrăvii nr. 71, et. 1, birou 4",
    companyCity: "Sibiu",
    cuiCif: "35753397",
    bankAccount: "—",
    bankName: "—",
    legalRepresentative: "Popovici Zeno (Managing Partner)",
    contactPhone: "+40 744 684 804",
    tutorName: "Zeno Popovici (COO)",
    tutorRole: "Tutore de practică",
    tutorPhone: "+40 744 684 804",
    tutorEmail: "zeno@graffino.com",
    studentName: "Alexandru Radu",
    specialization: "Calculatoare și Tehnologia Informației",
    studyYear: 3,
    group: "331 CTI",
    studentPhone: "+40 740 111 222",
    studentEmail: "alexandru.radu@ulbsibiu.ro",
    periodStart: "01.07.2026",
    periodEnd: "30.09.2026",
    totalHours: 90,
    dailyHours: 6,
    workSchedule: "luni–vineri, interval 09:00 – 15:00",
    locationAddress: "Sibiu, Calea Dumbrăvii nr. 71 (La sediu / Hibrid)",
    offerTitle: "Web Developer (stagiu de practică — șabloane, aplicații, tehnologii web)",
    creditsCount: 4,
  };

  console.log("📄 Generare buffer PDF convenție...");
  const pdfBuffer = await buildConventionPdfBuffer(sampleData);

  const samplePdfPath = path.join(imagesDir, "sample-conventie.pdf");
  await fs.writeFile(samplePdfPath, pdfBuffer);
  console.log(`✅ Fișier PDF salvat la: ${samplePdfPath}`);

  const targetPngPath = path.join(imagesDir, "conventie-pdf-preview.png");

  try {
    console.log("🖼️ Generare previzualizare PNG cu qlmanage...");
    execSync(`qlmanage -t -s 1400 -o "${imagesDir}" "${samplePdfPath}"`, {
      stdio: "inherit",
    });

    const generatedPngPath = path.join(imagesDir, "sample-conventie.pdf.png");
    await fs.rename(generatedPngPath, targetPngPath);
    console.log(`🎉 Previzualizare PNG generată cu succes: ${targetPngPath}`);
  } catch (err) {
    console.error("Eroare qlmanage:", err);
  }
}

generateSamplePreview().catch(console.error);
