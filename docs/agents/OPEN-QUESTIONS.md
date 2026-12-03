# Întrebări Deschise (Q-)

Registrul întrebărilor deschise pentru proiectul **P14 Portal de Practică ULBS**.
Fiecare întrebare primește un ID `Q-NNN`, data înregistrării și statusul.

> **Status-uri**: `open` | `answered` | `deferred`

---

## Q-001 | 2026-11-06 | open
**Modul**: Matching Gale-Shapley
**Întrebare**: Algoritmul Gale-Shapley rulează o singură dată (batch) sau poate fi re-rulat incremental pe noi studenți/oferte adăugate după prima rulare?
**Context**: Afectează dacă plasamentele existente rămân stabile sau pot fi perturbate la re-rulare.
**Legat de**: D-005 (protecție plasamente `CONFIRMED`)

---

## Q-002 | 2026-11-06 | open
**Modul**: Coordonator Academic
**Întrebare**: Coordonatorul poate anula manual un plasament `CONFIRMED` (ex: situație excepțională) sau doar firma poate folosi `cancelPlacementByCompany`?
**Context**: Necesită clarificarea rolului adminului vs. coordonatorului în fluxul de excepții.
**Legat de**: D-005

---

## Q-003 | 2026-11-06 | open
**Modul**: Convenție de Practică (PDF)
**Întrebare**: Convenția PDF este generată automat la plasamentul confirmat sau la o acțiune explicită a coordonatorului?
**Context**: Influențează UI-ul Dashboard-ului Coordonator (buton „Generează Convenții" vs. generare automată în background).

---

## Q-004 | 2026-11-06 | open
**Modul**: Notificări
**Întrebare**: Sistemul include notificări prin email (SMTP) sau exclusiv notificări in-app (badge, toast)?
**Context**: Email-ul necesită configurare SMTP suplimentară și posibil un serviciu extern (Resend, SendGrid).

---

## Q-005 | 2026-11-17 | open
**Modul**: Dashboard Coordonator
**Întrebare**: Export CSV/Excel al plasamentelor — include și datele de contact ale studenților (email, telefon) sau doar informații academice anonimizate?
**Context**: Implicații GDPR — coordonatorul are acces diferit față de firmă.

---

## Q-006 | 2026-11-17 | open
**Modul**: Design / UI
**Întrebare**: Se folosește un singur design system (tokens din `DESIGN.md`) pentru toate rolurile (Student, Firmă, Coordonator, Admin) sau fiecare rol are o temă de culoare diferită?
**Context**: Ghidul de laborator menționează mock-uri per ecran; e nevoie de confirmare pentru registry.yaml.

---

## Probleme & Audit Evaluare (2026-12-03)

### Q-007 | 2026-12-03 | answered
**Modul**: Autentificare & RBAC (`src/app/actions/auth.ts`, `src/lib/auth.ts`, `src/components/auth-card.tsx`) — [GitHub Issue #40](https://github.com/vulcudavid/InternshipPortal_WebApp/issues/40)
**Problemă**: `registerAction` citea `role` direct din `FormData`, iar `registerUser` nu aplica un whitelist de roluri pe server — permițând crearea de conturi `ADMIN` sau `COORDINATOR` fără verificare OTP.
**Rezolvare**: Impunere whitelist strict pe server (`isAllowedPublicRegistrationRole` / `ALLOWED_PUBLIC_REGISTRATION_ROLES` = `{STUDENT, COMPANY_TUTOR}`) atât în `registerAction`, cât și în `registerUser` (respingere explicită `403 Forbidden` pentru `ADMIN` și `COORDINATOR`), eliminare buton `COORDINATOR` și `<input type="hidden" name="role">` din `AuthCard`, plus teste automate în `src/lib/auth-domain.test.ts` și `src/lib/security-rbac.test.ts`.

---

### Q-008 | 2026-12-03 | answered
**Modul**: Securitate & Hardening (`next.config.ts`, `src/lib/auth.ts`, `src/lib/rate-limit.ts`, `src/lib/cv-url.ts`, `src/app/api/cv/[studentId]/route.ts`) — [GitHub Issue #41](https://github.com/vulcudavid/InternshipPortal_WebApp/issues/41)
**Problemă**: Lipseau headerele HTTP de securitate (`X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`), lipsea rate limiting pe login/OTP, `Math.random()` era folosit la generarea OTP, expirarea sesiunii era verificată doar în cookie și exista open redirect minor pe `cvUrl` extern.
**Rezolvare**: Configurate `headers()` în `next.config.ts` (`X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`), înlocuit `Math.random()` cu `crypto.randomInt` (`generateOtpCode`), adăugat `src/lib/rate-limit.ts` (max 5 eșecuri / 15 min pe login și OTP), inclus `exp` semnat în token-ul HMAC de sesiune, și adăugat `validateExternalCvUrl` (`https://` strict, fără host-uri locale/credențiale) în `saveCvLink` și `GET /api/cv/[studentId]`, cu teste în `src/lib/security-hardening.test.ts`.

---

### Q-009 | 2026-12-03 | answered
**Modul**: Matching & Realocare Minimală (`src/app/actions/coordinator.ts`, `src/app/actions/company.ts`, `src/lib/matching.ts`) — [GitHub Issue #42](https://github.com/vulcudavid/InternshipPortal_WebApp/issues/42)
**Problemă**: `runMinimalReallocationAction` și `cancelPlacementByCompany` numărau doar plasamentele `CONFIRMED` (ignorând `PENDING_CONFIRMATION`), ramura `STUDENT_REFUSED` din `handleMinimalReallocation` nu verifica explicit capacitatea, iar aplicanții neordonați de firmă într-un clasament parțial erau respinși complet.
**Rezolvare**: Numărare `CONFIRMED` + `PENDING_CONFIRMATION` la calculul locurilor ocupate în `runMinimalReallocationAction` și `cancelPlacementByCompany`, gardă explicită `currentFilled < offer.capacity` pe ramura `STUDENT_REFUSED`, helper `buildOfferStudentRanking` pentru păstrarea eligibilității aplicanților neordonați după cei ordonați explicit, plus teste de regresie în `src/lib/matching.test.ts` și `src/lib/twist-reallocation.test.ts`.

---

### Q-010 | 2026-12-03 | answered
**Modul**: Mediu Live Railway & Seed (`SUBMISSION.md`, `prisma/seed.ts`) — [GitHub Issue #43](https://github.com/vulcudavid/InternshipPortal_WebApp/issues/43)
**Problemă**: Parolele din `SUBMISSION.md` nu funcționează pe mediul live Railway, `seed.ts` nu populează în producție cele 3 firme reale (**ifm**, **Graffino**, **HubCo**) și ≥ 10 studenți, iar seed-ul local conținea firme fictive marcate drept „reale”.
**Rezolvare**: `prisma/seed.ts` folosește **Graffino**, **HubCo** și **ifm** din `INTERVIEW.md` în dev, iar în producție rulează strict bootstrap-ul non-distructiv (`ADMIN`/`COORDINATOR` din env vars, fără `deleteMany` și fără auto-seeding demo). Toate cele 4 roluri (`ADMIN`, `COORDINATOR`, `COMPANY_TUTOR`, `STUDENT`) au fost verificate personal în Incognito pe aplicația live de pe Railway, iar credențialele funcționale au fost actualizate în `SUBMISSION.md`.

---

### Q-011 | 2026-12-03 | answered
**Modul**: Teste Matching & Preview PDF (`src/lib/matching.test.ts`, `README.md`) — [GitHub Issue #44](https://github.com/vulcudavid/InternshipPortal_WebApp/issues/44)
**Problemă**: Lipseau teste pentru student fără preferințe (`preferences: []`) și ofertă fără aplicanți (`studentRanking: []`), testul de confirmare în masă (`matching.test.ts:105`) testa un `Map` inline, iar `docs/images/conventie-pdf-preview.png` era anterior fix-ului de diacritice și fără comparație alăturată cu originalul `.docx` în `README.md`.
**Rezolvare**: Extras helper-ul pur `applyBulkPlacementConfirmation` din `confirmAllPlacements` (`src/lib/matching.ts`) și testat direct în `src/lib/matching.test.ts` (scenariul 5), adăugate scenariile `13` (`preferences: []`) și `14` (`studentRanking: []`), regenerat `docs/images/conventie-pdf-preview.png` cu diacritice `ș/ț` corecte și adăugat `docs/images/conventie-original-preview.png` în comparația alăturată din `README.md`.

---

### Q-012 | 2026-12-03 | answered
**Modul**: GDPR, Pontaj Săptămânal & Tie-Breaker (`student.ts`, `work-log.ts`, `settings.ts`, `work-log-validator.tsx`, `settings-tab.tsx`) — [GitHub Issue #45](https://github.com/vulcudavid/InternshipPortal_WebApp/issues/45)
**Problemă**: `gdprConsent` era opțional în UI/backend, `WorkLog` nu avea grupare/validare săptămânală, iar `ACADEMIC_SCORE` din `TieBreakerRule` făcea fallback silențios la `APPLICATION_ORDER`.
**Rezolvare**: Impunere `gdprConsent === true` (`assertStudentGdprConsent`) în `updateStudentProfile`, `addStudentPreference` și `ProfileEditor`; adăugare `groupWorkLogsByWeek` (`src/lib/work-log.ts`), `validateWeeklyWorkLogsAction` (`src/app/actions/work-log.ts`) și grupare + buton „Validează săptămâna” în `WorkLogValidator`; dezactivare `ACADEMIC_SCORE` în `SettingsTab` și respingere explicită prin `assertSupportedTieBreakerRule` în `src/lib/settings.ts` (fără migrare riscantă pe DB live, `StudentProfile` neavând coloană de medie), cu teste dedicate în `src/lib/compliance-weekly.test.ts`.
