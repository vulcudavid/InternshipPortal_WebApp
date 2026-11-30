# SUBMISSION.md — Livrare Proiect P14

## 1. Identificare Proiect & Link-uri

- **Proiect**: P14 — Portal de Practică: Matching Studenți – Firme (Facultatea de Inginerie, ULBS)
- **Repository GitHub**: https://github.com/vulcudavid/InternshipPortal_WebApp
- **Branch livrare artefacte**: `docs/delivery-artifacts` (Issue #10)
- **URL Live Railway**: https://internshipportalwebapp-production.up.railway.app/

---

## 2. Pornire Locală & Rulare Teste

### Pornire completă cu Docker (aplicație + PostgreSQL 16)
```bash
cp .env.example .env
docker compose up -d --build
```
*(Serviciul `app` din [`docker-compose.yml`](docker-compose.yml#L20-L37) rulează automat `npx prisma migrate deploy && exec npx next start` pe portul `3000`, iar `postgres` pornește pe portul `5432` cu healthcheck.)*

### Populare date de test (opțional pe local, când `NEXT_PUBLIC_ENABLE_DEMO_LOGIN="true"`)
```bash
npm run db:seed
```

### Rulare suită de teste automate (Vitest)
```bash
npm run db:up   # necesar pentru testele de integrare cu PostgreSQL
npm test
```

> Notă: Testele unitare fără dependență de bază de date (ex. normalizarea diacriticelor românești și generarea buffer-ului PDF din `src/lib/conventions/convention.test.ts`) rulează și fără PostgreSQL activ, însă suita completă de integrare (`npm test`) necesită pornirea instanței locale PostgreSQL (`npm run db:up`).

### Validare registru decizii arhitecturale
```bash
python3 docs/agents/tools/ledger-lint.py
```

---

## 3. Conturi de Test Reale (din `prisma/seed.ts`)

> **Notă**: În mediul de producție (`NODE_ENV === "production"`), [`prisma/seed.ts`](prisma/seed.ts#L92-L98) creează exclusiv conturile administrative (`ADMIN`, `COORDINATOR`), setările globale și nomenclatorul de tag-uri, omițând companiile și studenții demonstrativi.

| Rol | Email | Parolă (implicită în `seed.ts`) | Sursă |
|---|---|---|---|
| `ADMIN` | `admin@ulbsibiu.ro` | `AdminULBS2026!` *(sau `ADMIN_SEED_PASSWORD`)* | [`prisma/seed.ts`](prisma/seed.ts#L72-L86) |
| `COORDINATOR` | `coordonator.practica@ulbsibiu.ro` | `CoordULBS2026!` *(sau `COORDINATOR_SEED_PASSWORD`)* | [`prisma/seed.ts`](prisma/seed.ts#L55-L69) |
| `COMPANY_TUTOR` | `recruitment@continental-sibiu.com` | `DemoCompany2026!` | [`prisma/seed.ts`](prisma/seed.ts#L105-L216) |
| `COMPANY_TUTOR` | `careers@siemens-sibiu.ro` | `DemoCompany2026!` | [`prisma/seed.ts`](prisma/seed.ts#L141-L216) |
| `COMPANY_TUTOR` | `hr.sibiu@nttdata.ro` | `DemoCompany2026!` | [`prisma/seed.ts`](prisma/seed.ts#L177-L216) |
| `STUDENT` (10 conturi) | `alexandru.radu@ulbsibiu.ro`, `elena.marinescu@ulbsibiu.ro`, `andrei.popa@ulbsibiu.ro`, `ioana.stanciu@ulbsibiu.ro`, `vlad.ionescu@ulbsibiu.ro`, `maria.dumitrescu@ulbsibiu.ro`, `cristian.vasilescu@ulbsibiu.ro`, `diana.gheorghe@ulbsibiu.ro`, `stefan.moldovan@ulbsibiu.ro`, `ana.constantinescu@ulbsibiu.ro` | `DemoStudent2026!` | [`prisma/seed.ts`](prisma/seed.ts#L298-L506) |

---

## 4. Clienți / Companii Partenere & Variabile Personale P14

### Companii partenere reale și context academic
- **Cele 3 organizații/companii partenere reale** (cu dovezi colectate și arhivate în [`docs/evidence/`](docs/evidence/) și documentate în [`INTERVIEW.md`](INTERVIEW.md)):
  1. **ifm (ifm Sibiu)** — contact Daniela Doca (~20 locuri/an, 1–3 studenți/departament; competențe C/C++, C#, Python, SQL, mecanică, electrică, electronică) — [`email-ifm-part1.png`](docs/evidence/email-ifm-part1.png), [`email-ifm-part2.png`](docs/evidence/email-ifm-part2.png)
  2. **Graffino (`Graffino Software SRL`)** — CUI `35753397`, tutore Zeno Popovici (`zeno@graffino.com`), ofertă `Web Developer (stagiu de practică)`, 2 locuri — [`email-graffino.png`](docs/evidence/email-graffino.png)
  3. **HubCo (`Asociația Hub Colaborativ`)** — CIF `52323357`, ofertă reală `Maker în 4 Pași` — [`conversatie-hubco.png`](docs/evidence/conversatie-hubco.png)
- **Companii demo pentru seed local (`prisma/seed.ts`)**: Continental Automotive Sibiu, Siemens Industry Software Sibiu, NTT DATA Romania - Sibiu Hub (folosite exclusiv când `NODE_ENV !== "production"`).
- **Instituție academică**: Universitatea „Lucian Blaga” din Sibiu (ULBS) — Facultatea de Inginerie (coordonator consultat: Alexandru Dorobanțiu — [`email-coordonator-ulbs.jpeg`](docs/evidence/email-coordonator-ulbs.jpeg)).

### Variabile personale P14 implementate
1. **Regula de departajare (`tieBreakerRule`)**: Enum `TieBreakerRule` (`APPLICATION_ORDER` | `ACADEMIC_SCORE`) în [`prisma/schema.prisma`](prisma/schema.prisma#L77-L80) și `SystemSettings` (`id: "global"`), configurabilă prin `PUT /api/admin/settings` ([`src/app/api/admin/settings/route.ts`](src/app/api/admin/settings/route.ts#L22-L73)) și [`src/lib/settings.ts`](src/lib/settings.ts#L36-L126).
2. **Pragul de ore & validarea pontajului (`requiredHours` + `WorkLog`)**: `SystemSettings.requiredHours` (implicit `90` în [`prisma/seed.ts`](prisma/seed.ts#L48) conform convenției Licență ULBS / `120` fallback în [`src/lib/settings.ts`](src/lib/settings.ts#L52)), editabil de Admin; pontajele zilnice/săptămânale sunt validate de tutore (`1..12` ore/intrare) în [`src/app/actions/work-log.ts`](src/app/actions/work-log.ts#L12-L150).
3. **Restricția de domeniu instituțional (`@ulbsibiu.ro`)**: Funcția `isUlbsEmail` din [`src/lib/auth.ts`](src/lib/auth.ts#L71-L76) acceptă exclusiv `@ulbsibiu.ro` (subdomeniul inexistent `@student.ulbsibiu.ro` a fost eliminat în commit-ul `8a53522`), cu verificare OTP 6 cifre prin email ([`src/lib/auth-domain.test.ts`](src/lib/auth-domain.test.ts), [`src/lib/email-verification.test.ts`](src/lib/email-verification.test.ts)).
4. **Generarea PDF nativă cu PDFKit**: [`src/lib/pdf/generate-convention-pdf.ts`](src/lib/pdf/generate-convention-pdf.ts) și [`src/lib/conventions/generator.ts`](src/lib/conventions/generator.ts) generează convenția oficială ULBS pe 5 pagini A4 cu fonturi `Roboto-Regular.ttf` / `Roboto-Bold.ttf` (diacritice UTF-8 complete) și sigla oficială ULBS, fără dependență externă de LibreOffice.
5. **Blocarea atomică și fereastra de timp pentru matching global**: `matchingStartAt`, `matchingEndAt`, `matchingStatus` (`IDLE` | `RUNNING` | `COMPLETED`), `executedById`, `executedAt` pe `SystemSettings` ([`prisma/schema.prisma`](prisma/schema.prisma#L380-L393)) și update condiționat atomic în `runMatchingAction` ([`src/app/actions/coordinator.ts`](src/app/actions/coordinator.ts#L31-L100)).

---

## 5. Self-check Definition of Done (DoD)

| # | Cerință Definition of Done | Status | Dovadă concretă din repository |
|---|---|---|---|
| 1 | Profiluri firmă cu oferte (competențe, perioadă, locuri, tutore) | `DONE` | [`prisma/schema.prisma`](prisma/schema.prisma#L189-L256), `upsertInternshipOffer` în [`src/app/actions/company.ts`](src/app/actions/company.ts#L78-L210) |
| 2 | Profiluri student (competențe, disponibilitate, CV privat, preferințe ordonate) | `DONE` | [`src/app/actions/student.ts`](src/app/actions/student.ts#L28-L339), [`src/app/api/cv/[studentId]/route.ts`](src/app/api/cv/%5BstudentId%5D/route.ts#L10-L99), [`src/lib/cv-auth.test.ts`](src/lib/cv-auth.test.ts) |
| 3 | Privacy Gate GDPR (CV/telefon ascunse până la aplicare + drept la ștergere Art. 17) | `DONE` | [`src/lib/privacy.ts`](src/lib/privacy.ts), [`src/app/api/admin/gdpr/anonymize/route.ts`](src/app/api/admin/gdpr/anonymize/route.ts#L10-L121), [`src/lib/privacy.test.ts`](src/lib/privacy.test.ts), [`src/lib/gdpr.test.ts`](src/lib/gdpr.test.ts) |
| 4 | Ordonare aplicanți de către firmă fără coliziuni de rang | `DONE` | `reorderCompanyApplicantRanks` în [`src/app/actions/company.ts`](src/app/actions/company.ts#L311-L352), `@@unique([offerId, rank])` în [`prisma/schema.prisma`](prisma/schema.prisma#L288) |
| 5 | Matching stabil Gale-Shapley cu capacități limitate + blocare atomică + fereastră | `DONE` | `runGaleShapley` în [`src/lib/matching.ts`](src/lib/matching.ts#L34-L157), `runMatchingAction` în [`src/app/actions/coordinator.ts`](src/app/actions/coordinator.ts#L31-L250), [`src/lib/matching.test.ts`](src/lib/matching.test.ts), [`src/lib/matching-lock.test.ts`](src/lib/matching-lock.test.ts), commit `920cccd` |
| 6 | Twist P14: Realocare minimală la excepții fără perturbarea `CONFIRMED` | `DONE` | `handleMinimalReallocation` în [`src/lib/matching.ts`](src/lib/matching.ts#L164-L262), `runMinimalReallocationAction` & `forceManualPlacement` în [`src/app/actions/coordinator.ts`](src/app/actions/coordinator.ts#L355-L613), `PATCH /api/admin/offers/[offerId]/status`, [`src/lib/twist-reallocation.test.ts`](src/lib/twist-reallocation.test.ts), commit `e77081c` |
| 7 | Programare interviuri (propunere firmă, rezervare student, notificări) | `DONE` | `createInterviewSlot` / `deleteInterviewSlot` în [`src/app/actions/company.ts`](src/app/actions/company.ts#L399-L488), `bookInterviewSlot` / `cancelInterviewBooking` în [`src/app/actions/student.ts`](src/app/actions/student.ts#L340-L451) |
| 8 | Generare Convenție de practică PDF precompletată + flux semnare/upload scan | `DONE` | [`src/lib/pdf/generate-convention-pdf.ts`](src/lib/pdf/generate-convention-pdf.ts), `GET /api/conventions/[conventionId]/download` & `/preview`, [`src/lib/conventions/convention.test.ts`](src/lib/conventions/convention.test.ts), commit `6dd7cf3` |
| 9 | Jurnal de ore validat de tutore & fișă de evaluare finală | `DONE` | [`src/app/actions/work-log.ts`](src/app/actions/work-log.ts), [`src/app/actions/evaluation.ts`](src/app/actions/evaluation.ts), [`src/lib/work-log.test.ts`](src/lib/work-log.test.ts) |
| 10 | Dashboard coordonator (plasați/neplasați, ore validate, convenții lipsă, export CSV) | `DONE` | `getCoordinatorDashboardData` & `exportPlacementsCsv` în [`src/app/actions/coordinator.ts`](src/app/actions/coordinator.ts#L615-L940), [`src/lib/dod-flow.test.ts`](src/lib/dod-flow.test.ts) |
| 11 | Securitate RBAC, verificare `@ulbsibiu.ro` OTP, dezactivare demo login în prod | `DONE` | [`src/lib/auth.ts`](src/lib/auth.ts#L71-L120), [`src/app/api/auth/demo/route.ts`](src/app/api/auth/demo/route.ts), [`src/lib/security-rbac.test.ts`](src/lib/security-rbac.test.ts), [`src/lib/auth-domain.test.ts`](src/lib/auth-domain.test.ts), commit `8a53522` |
| 12 | Containerizare Docker multi-stage, CI GitHub Actions & audit Lighthouse | `DONE` | [`Dockerfile`](Dockerfile), [`docker-compose.yml`](docker-compose.yml), [`.github/workflows/`](.github/workflows/), [`docs/lighthouse-report.report.json`](docs/lighthouse-report.report.json), commit `94df8f5`, `4d78050` |
| 13 | Deploy live pe Railway și evidență parteneri reali | `DONE` | URL producție activ: https://internshipportalwebapp-production.up.railway.app/ ; `prisma` mutat în `dependencies` (commit `17793c4`), `prisma migrate deploy` la pornire; dovezi reale colectate de la **ifm**, **Graffino**, **HubCo** și coordonatorul ULBS în [`docs/evidence/`](docs/evidence/). |

---

## 6. Cum verifici twist-ul în 2 minute

Scenariul de mai jos demonstrează **realocarea minimală** fără re-rularea completă a algoritmului Gale-Shapley și **fără afectarea plasamentelor deja `CONFIRMED`** (verificat automat și în [`src/lib/twist-reallocation.test.ts`](src/lib/twist-reallocation.test.ts)).

1. **Pregătire / starea inițială (~30s)**:
   - Autentifică-te ca **Coordonator** (`coordonator.practica@ulbsibiu.ro`).
   - Asigură-te că matching-ul global a fost rulat (din Admin Settings fereastra `matchingStartAt`–`matchingEndAt` este activă, apoi Coordonatorul apasă **Rulează Matching**) și confirmă cel puțin 1–2 plasamente (trec în status **`CONFIRMED`**). Notează numele studenților `CONFIRMED`.
2. **Declanșare excepție umană (~30s)** — oricare din variante:
   - *Varianta A (Retragere ofertă de către Admin)*: Autentificat ca **ADMIN** (`admin@ulbsibiu.ro`) în `/admin` → tab **Companii & Oferte**, retrage o ofertă activă (apelează `PATCH /api/admin/offers/[offerId]/status` cu `status: "CLOSED"`). Studenții de pe acea ofertă trec în **`NEPLASAT`**, iar coordonatorii primesc notificare.
   - *Varianta B (Anulare firmă / Refuz student)*: Tutorele firmei anulează un plasament (`cancelPlacementByCompany` → `CANCELLED_BY_COMPANY`) sau studentul refuză locul (`refusePlacement` → `REFUSED_BY_STUDENT`).
3. **Rulare realocare minimală / forțare manuală (~45s)**:
   - Revino în dashboard-ul **Coordonator** și apasă **Realocare Minimală** (`runMinimalReallocationAction`) — sau folosește **Forțare Manuală** (`forceManualPlacement`) pentru a atribui un student `NEPLASAT` pe o ofertă cu locuri disponibile.
4. **Verificare rezultat (~15s)**:
   - Studenții care erau deja **`CONFIRMED`** pe celelalte oferte au rămas **neatinși** pe aceleași oferte.
   - Studentul afectat / următorul candidat eligibil din clasament a fost realocat minimal pe locurile rămase libere, iar evenimentul apare în **Jurnal Audit** (`AuditLog`).
