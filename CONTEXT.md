# CONTEXT.md — Context Rapid al Proiectului P14

Acest fișier oferă o hartă rapidă a proiectului **P14 — Portal de Practică: Matching Studenți – Firme (ULBS)** pentru dezvoltatori și agenți AI.

---

## 1. Obiectiv & Domeniu
- **Instituție**: Universitatea „Lucian Blaga” din Sibiu (ULBS) — Facultatea de Inginerie.
- **Scop**: Gestionarea completă a stagiilor de practică: profiluri studenți + CV privat, oferte companii + competențe, matching stabil **Gale-Shapley** cu capacități limitate, **realocare minimală** la excepții fără afectarea plasamentelor `CONFIRMED`, interviuri, convenție PDF oficială ULBS (5 pagini A4) și jurnal de ore validat de tutore.

---

## 2. Structura Curentă a Repository-ului
- **`prisma/schema.prisma`**: 17 modele relaționale PostgreSQL (`User`, `StudentProfile`, `Tag`, `StudentTag`, `CompanyProfile`, `InternshipOffer`, `OfferTag`, `StudentPreference`, `CompanyApplicantRank`, `Placement`, `InternshipConvention`, `WorkLog`, `InterviewSlot`, `FinalEvaluation`, `SystemSettings`, `AuditLog`, `Notification`).
- **`prisma/seed.ts`**: Populează 41 tag-uri ULBS, `SystemSettings`, `admin@ulbsibiu.ro`, `coordonator.practica@ulbsibiu.ro`, și (în non-producție) 3 companii (Continental, Siemens, NTT DATA) + 10 studenți `@ulbsibiu.ro`.
- **`src/app/api/`**: 15 endpoint-uri REST (autentificare demo, descărcare CV cu Privacy Gate, download/preview convenții PDF/HTML, administrare companii/oferte/utilizatori/setări/GDPR/audit/notificări).
- **`src/app/actions/`**: Server Actions pentru `auth`, `student`, `company`, `coordinator`, `convention`, `work-log`, `evaluation`, `gdpr`, `notifications`, `admin`.
- **`src/lib/`**:
  - `matching.ts` (`runGaleShapley`, `handleMinimalReallocation`)
  - `auth.ts` (HMAC-SHA256, OTP, `isUlbsEmail` exclusiv `@ulbsibiu.ro`)
  - `settings.ts` (`getSystemSettings`, `updateSystemSettings`, fereastră & lock matching)
  - `privacy.ts` (`canCompanyAccessStudentCv`, `sanitizeStudentProfileForCompany`)
  - `pdf/generate-convention-pdf.ts` & `conventions/` (generator PDFKit nativ 5 pagini A4)
  - `notifications.ts`, `audit.ts`, `storage.ts`, `gdpr.ts`, `scoring.ts`, `mailer.ts`
- **Infrastructură & CI**: `Dockerfile` (multi-stage), `docker-compose.yml` (`postgres` + `app`), `.github/workflows/` (ESLint + Vitest + Build).

---

## 3. Documente de Referință
- [`SUBMISSION.md`](SUBMISSION.md) — Livrabile, conturi reale, self-check DoD, verificare twist în 2 minute
- [`README.md`](README.md) — Ghid pornire Docker, variabile `.env.example`, arhitectură, preview convenție PDF
- [`API.md`](API.md) — Specificația tuturor rutelor REST și Server Actions
- [`INTERVIEW.md`](INTERVIEW.md) — Cerințe stakeholderi și dovezi din repo
- [`AI_LOG.md`](AI_LOG.md) — Jurnal cronologic al sesiunilor AI
- [`docs/agents/DECISIONS.md`](docs/agents/DECISIONS.md) — Registru ADR (`ADR-001`..`ADR-011`)
- [`docs/agents/CONTRACTS.md`](docs/agents/CONTRACTS.md) — Contracte de date, ERD și contracte API `C-01`..`C-15`
- [`docs/agents/ARCHITECTURE.md`](docs/agents/ARCHITECTURE.md) — Arhitectură detaliată și suite de teste
