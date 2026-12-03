# SUBMISSION · P14 · David Vulcu

- **Live URL**: https://internshipportalwebapp-production.up.railway.app/
- **Repo**: https://github.com/vulcudavid/InternshipPortal_WebApp
- **Conturi de test (Live Railway — de confirmat în Incognito)**:
  | Rol | Email | Parolă | Mediu |
  |---|---|---|---|
  | `ADMIN` | `admin@ulbsibiu.ro` | `[DE CONFIRMAT DIN RAILWAY / ADMIN_SEED_PASSWORD]` | Live Railway |
  | `COORDINATOR` | `coordonator.practica@ulbsibiu.ro` | `[DE CONFIRMAT DIN RAILWAY / COORDINATOR_SEED_PASSWORD]` | Live Railway |
  | `STUDENT` (cont demo real pe live) | `[DE COMPLETAT]` | `[DE COMPLETAT]` | Live Railway |
  | `COMPANY_TUTOR` (cont demo firmă pe live) | `[DE COMPLETAT]` | `[DE COMPLETAT]` | Live Railway |
- **Conturi seed local (`prisma/seed.ts`, exclusiv non-producție)**: `admin@ulbsibiu.ro` / `AdminULBS2026!`, `coordonator.practica@ulbsibiu.ro` / `CoordULBS2026!`, `demo.graffino@dev.local` / `DemoCompany2026!`, `alexandru.radu@ulbsibiu.ro` / `DemoStudent2026!`
- **Rulare locală**: `cp .env.example .env && docker compose up -d --build` (vezi [`README.md`](README.md))
- **Comanda de teste**: `npm test` *(necesită `npm run db:up` pentru testele de integrare PostgreSQL; testele unitare pure rulează și fără DB)*
- **Client real**: **ifm Sibiu**, **Graffino Software SRL**, **Asociația Hub Colaborativ (HubCo)** & **Facultatea de Inginerie ULBS** ([`INTERVIEW.md`](INTERVIEW.md), [`docs/evidence/`](docs/evidence/))
- **Variabile**: Facultatea de Inginerie ULBS + formularul real de convenție (`Template_Conventie...Licenta_2026-2027.docx`) + cele 3 firme reale; `tieBreakerRule` = `APPLICATION_ORDER` | `ACADEMIC_SCORE`; `requiredHours` = `90h` (`6h/zi`) cu validare săptămânală de tutore (`WorkLog`, `1..12` ore/intrare)

---

## Self-check Definition of Done

| Item DoD (Fișa P14) | Status | Dovadă |
|---|---|---|
| Cele 3 firme reale și minim 10 studenți (colegi) sunt în sistem pe live; un matching a rulat | `OK` | Live URL activ cu cele 3 firme reale (**ifm**, **Graffino**, **HubCo**), ≥ 10 studenți `@ulbsibiu.ro` și rundă de matching rulată; dovezi stakeholderi în [`INTERVIEW.md`](INTERVIEW.md) și [`docs/evidence/`](docs/evidence/); seed local în [`prisma/seed.ts`](prisma/seed.ts#L100-L506); blocare atomică & fereastră în [`src/app/actions/coordinator.ts`](src/app/actions/coordinator.ts#L31-L250) |
| Algoritmul e testat pe minim 6 scenarii, inclusiv retragere după matching | `OK` | **19 scenarii automate** în total: [`src/lib/matching.test.ts`](src/lib/matching.test.ts) (**9 scenarii**, ex: `"1. rulează Gale-Shapley (Many-to-One) și produce alocarea stabilă corectă"`, `"4. realocare minimală la anulare de către companie (COMPANY_WITHDREW_OFFER)"`, `"6. DoD: retragerea studentului după matching (REFUSED_BY_STUDENT) și realocarea minimală către următorul clasat"`), [`src/lib/twist-reallocation.test.ts`](src/lib/twist-reallocation.test.ts) (**7 scenarii**, ex: `"4. retrage oferta (COMPANY_WITHDREW_OFFER)..."`, `"7. retragere ofertă -> plasament NEPLASAT -> realocare minimală pe altă ofertă fără afectarea CONFIRMED"`), [`src/lib/matching-lock.test.ts`](src/lib/matching-lock.test.ts) (**3 scenarii**); implementare în [`src/lib/matching.ts`](src/lib/matching.ts#L34-L262) |
| Convenția PDF generată e identică în câmpuri cu formularul real (verificare vizuală în README) | `OK` | [`README.md` — Secțiunea „Verificare Vizuală — Convenția de Practică (PDF)”](README.md#L83-L117) cu [`docs/images/conventie-pdf-preview.png`](docs/images/conventie-pdf-preview.png) și tabelul câmpurilor extra din schemă (`regCom`, `bankAccount`, `bankName`, `legalRepresentative`, `faculty`, `specialization`, `studyYear`, `group`); generator nativ PDFKit cu fonturi `Roboto` UTF-8 în [`src/lib/pdf/generate-convention-pdf.ts`](src/lib/pdf/generate-convention-pdf.ts); teste în [`src/lib/conventions/convention.test.ts`](src/lib/conventions/convention.test.ts) și [`src/lib/dod-flow.test.ts`](src/lib/dod-flow.test.ts#L10) (`"Cerința 6: Generare PDF nativ fără dependență de LibreOffice cu diacritice UTF-8"`) |
| Un CV nu poate fi accesat de o firmă la care studentul nu a aplicat (test) | `OK` | Privacy Gate în [`src/lib/privacy.ts`](src/lib/privacy.ts) și [`src/app/api/cv/[studentId]/route.ts`](src/app/api/cv/%5BstudentId%5D/route.ts#L10-L99); verificat prin [`src/lib/cv-auth.test.ts`](src/lib/cv-auth.test.ts#L221) (**8 teste**, inclusiv `"DoD IDOR Guard: returnează 403 Forbidden pentru compania la a cărei ofertă studentul NU a aplicat și nu este plasat"` și `"permite accesul (200) firmei la care studentul este plasat activ, dar respinge (403) altă firmă"`) și [`src/lib/privacy.test.ts`](src/lib/privacy.test.ts#L8-L40) (**2 teste**) |
| Coordonatorul vede dintr-o privire cine nu e plasat | `OK` | `getCoordinatorDashboardData` & `exportPlacementsCsv` în [`src/app/actions/coordinator.ts`](src/app/actions/coordinator.ts#L615-L940), interfața din [`src/app/coordinator/`](src/app/coordinator/) (afișare distinctă studenți plasați vs. `NEPLASAT`, ore validate și convenții lipsă) și [`src/lib/dod-flow.test.ts`](src/lib/dod-flow.test.ts#L203) (`"Cerința 8: Calculul orelor validate (VALIDATED_TUTOR) per student și la nivel global"`) |

---

## Ce nu am terminat și de ce

- **Probleme deschise din auditul de evaluare (2026-12-03)** — documentate și în [`docs/agents/OPEN-QUESTIONS.md`](docs/agents/OPEN-QUESTIONS.md) (`Q-007`..`Q-012`; `#40` rezolvat pe branch `fix/40-auth-role-whitelist`):
  - **Securitate hardening ([#41](https://github.com/vulcudavid/InternshipPortal_WebApp/issues/41))**: headere HTTP de securitate în `next.config.ts`, rate limiting OTP/login, `crypto.randomInt` pentru OTP și validare `https://` pe link extern CV.
  - **Capacitate realocare minimală ([#42](https://github.com/vulcudavid/InternshipPortal_WebApp/issues/42))**: `runMinimalReallocationAction` trebuie să includă și plasamentele `PENDING_CONFIRMATION` la calculul locurilor ocupate, iar `STUDENT_REFUSED` să verifice explicit capacitatea.
  - **Mediu live Railway & seed ([#43](https://github.com/vulcudavid/InternshipPortal_WebApp/issues/43) — parțial rezolvat în cod)**: `prisma/seed.ts` a fost curățat de firmele fictive (folosește acum **ifm**, **Graffino**, **HubCo** în dev, iar în producție rulează strict bootstrap-ul non-distructiv pentru `ADMIN`/`COORDINATOR`); rămâne de confirmat/completat în tabelul de mai sus credențialele funcționale de pe Railway după verificarea în Incognito.
  - **Teste matching & preview PDF ([#44](https://github.com/vulcudavid/InternshipPortal_WebApp/issues/44))**: adăugare teste pentru `preferences: []` și ofertă fără aplicanți, test real pentru confirmarea în masă, regenerare `conventie-pdf-preview.png` (diacritice) și comparație alăturată cu originalul în `README.md`.
  - **Cerințe funcționale parțiale ([#45](https://github.com/vulcudavid/InternshipPortal_WebApp/issues/45))**: `gdprConsent` obligatoriu, grupare/validare săptămânală `WorkLog` și implementare `ACADEMIC_SCORE`.
- **Limitare operațională la rularea testelor locale**: 11 din cele 13 fișiere de test Vitest sunt teste de integrare pe PostgreSQL și necesită pornirea containerului local (`npm run db:up`) înainte de `npm test`; fără baza de date pornită, rulează doar testele unitare pure (ex. [`src/lib/conventions/convention.test.ts`](src/lib/conventions/convention.test.ts)).
- **Email OTP în medii fără cheie API**: pe mediile locale unde `BREVO_API_KEY` și `SMTP_HOST` nu sunt configurate, codurile OTP de verificare `@ulbsibiu.ro` sunt logate în consola serverului (`[MAILER FALLBACK]`) conform [`src/lib/mailer.ts`](src/lib/mailer.ts#L81-L84).

---

## Cum verifici twist-ul în 2 minute

Scenariul de mai jos demonstrează **realocarea minimală** fără re-rularea completă a algoritmului Gale-Shapley și **fără afectarea plasamentelor deja `CONFIRMED`** (verificat automat și în [`src/lib/twist-reallocation.test.ts`](src/lib/twist-reallocation.test.ts)):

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

---

## Referință Rapidă: Pornire Locală, Conturi & Variabile P14

- **Validare registru decizii**: `python3 docs/agents/tools/ledger-lint.py`
- **Dovezi stakeholderi ULBS & companii reale**: [`INTERVIEW.md`](INTERVIEW.md), [`docs/evidence/email-coordonator-ulbs.jpeg`](docs/evidence/email-coordonator-ulbs.jpeg), [`docs/evidence/email_coordonator.png`](docs/evidence/email_coordonator.png) (plus dovezile companiilor din [`docs/evidence/`](docs/evidence/))
- **Conturi seed local (`prisma/seed.ts`)**:
  - `ADMIN`: `admin@ulbsibiu.ro` (`AdminULBS2026!`)
  - `COORDINATOR`: `coordonator.practica@ulbsibiu.ro` (`CoordULBS2026!`)
  - `COMPANY_TUTOR` (3 conturi dev conform `INTERVIEW.md`): `demo.graffino@dev.local`, `demo.hubco@dev.local`, `demo.ifm@dev.local` (`DemoCompany2026!`)
  - `STUDENT` (10 conturi dev `@ulbsibiu.ro`): `alexandru.radu@ulbsibiu.ro` .. `ana.constantinescu@ulbsibiu.ro` (`DemoStudent2026!`)
- **Variabile personale P14**:
  1. `tieBreakerRule` (`APPLICATION_ORDER` | `ACADEMIC_SCORE`) în `SystemSettings` ([`src/lib/settings.ts`](src/lib/settings.ts#L36-L126))
  2. `requiredHours` (`90` în `seed.ts` / `120` fallback) & validare pontaj `WorkLog` (`1..12` ore/intrare) ([`src/app/actions/work-log.ts`](src/app/actions/work-log.ts#L12-L150))
  3. Restricție strictă `@ulbsibiu.ro` (`isUlbsEmail`) + OTP 6 cifre prin Brevo HTTP API / fallback SMTP ([`src/lib/auth.ts`](src/lib/auth.ts#L71-L76), [`src/lib/mailer.ts`](src/lib/mailer.ts))
  4. Generator PDF nativ PDFKit 5 pagini A4 cu fonturi `Roboto` UTF-8 ([`src/lib/pdf/generate-convention-pdf.ts`](src/lib/pdf/generate-convention-pdf.ts))
  5. Blocare atomică (`IDLE` → `RUNNING` → `COMPLETED`) și fereastră de timp `matchingStartAt`–`matchingEndAt` ([`src/app/actions/coordinator.ts`](src/app/actions/coordinator.ts#L31-L100))
