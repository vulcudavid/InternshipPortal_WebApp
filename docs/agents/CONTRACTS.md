# Contracte de Date și Arhitectură (Data Models & Contracts)

Acest document descrie schema bazei de date, taxonomiile și contractele de securitate/date pentru **P14 - Portal de Practică**.

## 1. Tabele Principale

| Tabel Prisma | Tabel BD (PostgreSQL) | Rol / Descriere | Constrângeri cheie |
|---|---|---|---|
| `User` | `users` | Utilizatori autentificabili și roluri sistem | `email` UNIQUE, Enum `UserRole` (STUDENT, COMPANY_TUTOR, COORDINATOR, ADMIN), `emailVerified` (Boolean, default false), `verificationCodeHash` (String?), `verificationCodeExpiresAt` (DateTime?) |
| `StudentProfile` | `student_profiles` | Profil academic, social bio și profesional student | `userId` UNIQUE (1:1 cu User), `cvUrl`, `githubUrl`, `linkedinUrl` |
| `CompanyProfile` | `company_profiles` | Profil companie parteneră | `userId` UNIQUE (1:1 cu User), `cuiCif` UNIQUE |
| `Tag` | `tags` | Taxonomie competențe (predefinite pe domenii Inginerie + custom) | `name` UNIQUE, Enum `EngineeringDomain`, `isPredefined` |
| `StudentTag` | `student_tags` | Asociere N:M student - tag cu nivel de competență | UNIQUE(`studentId`, `tagId`), `proficiencyLevel` (BEGINNER, INTERMEDIATE, ADVANCED) |
| `OfferTag` | `offer_tags` | Asociere N:M ofertă - tag cu obligativitate | UNIQUE(`offerId`, `tagId`), `isRequired`, `weight` |
| `InternshipOffer` | `internship_offers` | Oferte de practică propuse de companii | FK `companyId`, `slotsTotal`, `slotsAvailable`, `status` |
| `StudentPreference` | `student_preferences` | Lista ordonată de preferințe ale studentului | UNIQUE(`studentId`, `offerId`), UNIQUE(`studentId`, `rank`) |
| `CompanyApplicantRank` | `company_applicant_ranks` | Clasamentul aplicanților stabilit de firmă | UNIQUE(`offerId`, `studentId`), UNIQUE(`offerId`, `rank`), `status` |
| `Placement` | `placements` | Rezultatul stabil al algoritmului de matching | `studentId` UNIQUE (max 1 loc/student), FK `offerId`, status |
| `InternshipConvention` | `internship_conventions` | Convenții de practică generate ca PDF | `placementId` UNIQUE, `conventionNumber` UNIQUE, `prefilledData` (JSONB) |
| `WorkLog` | `work_logs` | Jurnal / pontaj săptămânal ore de practică | FK `placementId`, `date`, `hoursWorked`, `status`, validare tutore |
| `InterviewSlot` | `interview_slots` | Programare sloturi de interviu companie-student | FK `offerId`, FK opțional `studentId`, `isBooked` |
| `FinalEvaluation` | `final_evaluations` | Fișa de evaluare finală a stagiului | `placementId` UNIQUE, `grade`, `feedback`, `competenciesAcquired` |

## 2. Diagrame de Relații (ERD)

```mermaid
erDiagram
    User ||--o| StudentProfile : "are profil student (1:1)"
    User ||--o| CompanyProfile : "are profil firmă (1:1)"
    CompanyProfile ||--o{ InternshipOffer : "publică oferte (1:N)"
    
    StudentProfile ||--o{ StudentTag : "deține competențe (1:N)"
    Tag ||--o{ StudentTag : "este asociat studentului (1:N)"
    
    InternshipOffer ||--o{ OfferTag : "cere competențe (1:N)"
    Tag ||--o{ OfferTag : "este cerut în ofertă (1:N)"

    StudentProfile ||--o{ StudentPreference : "exprimă preferințe (1:N)"
    InternshipOffer ||--o{ StudentPreference : "este preferată (1:N)"
    
    InternshipOffer ||--o{ CompanyApplicantRank : "evaluează aplicanți (1:N)"
    StudentProfile ||--o{ CompanyApplicantRank : "este evaluat (1:N)"
    
    StudentProfile ||--o| Placement : "obține plasament stabil (1:1)"
    InternshipOffer ||--o{ Placement : "alocă locuri (1:N)"
    
    Placement ||--o| InternshipConvention : "generează convenție (1:1)"
    Placement ||--o{ WorkLog : "înregistrează pontaj (1:N)"
    Placement ||--o| FinalEvaluation : "primește evaluare finală (1:1)"
    
    InternshipOffer ||--o{ InterviewSlot : "deschide sloturi interviu (1:N)"
    StudentProfile ||--o{ InterviewSlot : "rezervă interviu (0..1:N)"
```

## 3. Domeniile Facultății de Inginerie (Taxonomie Tag-uri)

Enum `EngineeringDomain`:
- `COMPUTER_SCIENCE_IT`: Calculatoare și Tehnologia Informației (ex: React, Next.js, Node.js, Python, PostgreSQL, Docker, AI/ML, CyberSec)
- `ELECTRONICS_TELECOM`: Inginerie Electronică și Telecomunicații (ex: Embedded C, Arduino, ESP32, PCB Design, Telecom, IoT)
- `ROBOTICS_MECHATRONICS`: Mecatronică și Robotică (ex: CAD/SolidWorks, PLC Siemens, ROS, Automatizări, Pneumatică)
- `INDUSTRIAL_MANAGEMENT`: Inginerie Industrială / Tehnologică (ex: Lean Manufacturing, Six Sigma, ERP, Calitate, Logistică)
- `GENERAL_ENGINEERING`: Discipline inginerești generale (ex: Matematică aplicată, Fizică, Algoritmi, Management de proiect)

Tag-urile pot fi marcate ca:
- `isPredefined = true`: Tag-uri standard din nomenclatorul facultății.
- `isPredefined = false`: Custom tags adăugate de studenți sau firme.

## 4. Contractul de Confidențialitate (GDPR Privacy Gate)

**Regulă de securitate strictă**: *CV-ul detaliat (`cvUrl`) și datele de contact directe (telefon) ale unui student sunt accesibile reprezentanților companiei **EXCLUSIV DACĂ** studentul a adăugat cel puțin o ofertă a acelei companii în preferințele sale (`StudentPreference`). Dacă studentul nu a aplicat / nu a inclus oferta în preferințe, CV-ul și datele de contact sunt strict blocate și anonimizate.*

Interfață de verificare (în `src/lib/privacy.ts`):
```typescript
export async function canCompanyAccessStudentCv(
  companyProfileId: string,
  studentId: string,
  targetOfferId?: string
): Promise<boolean> {
  // 1. Verifică dacă există cel puțin o înregistrare în StudentPreference
  //    prin care studentul a selectat o ofertă deținută de această companie.
  // 2. Returnează true doar dacă există o preferință activă exprimată de student.
}

export function sanitizeStudentProfileForCompany<T>(
  studentProfile: T,
  canAccessDetails: boolean
): T {
  // Maschează cvUrl și phone cu null când canAccessDetails este false
}
```

Endpoint descărcare securizată: `GET /api/cv/[studentId]` (returnează HTTP 403 Forbidden dacă Privacy Gate nu este îndeplinit).

## 5. Motorul de Recomandare & Scor de Compatibilitate

Scorul de compatibilitate $Score \in [0, 100]\%$ este calculat bidirecțional:
- Pentru student: indică relevanța fiecărei oferte disponibile în feed.
- Pentru companie: sugerează candidați potriviți pentru pozițiile deschise.

Calcul:
$$Score = \left( \frac{\sum_{t \in T_{req} \cap T_{stud}} w(t)}{\sum_{t \in T_{req}} w(t)} \times 70\% \right) + \left( \frac{\sum_{t \in T_{opt} \cap T_{stud}} w(t)}{\sum_{t \in T_{opt}} w(t)} \times 20\% \right) + \left( DomainMatch \times 10\% \right)$$

Unde:
- $T_{req}$ sunt tag-urile obligatorii ale ofertei (`isRequired: true`).
- $T_{opt}$ sunt tag-urile opționale (`isRequired: false`).
- $T_{stud}$ sunt tag-urile din profilul studentului (ponderate opțional după nivelul de competență).
- $DomainMatch$ este $1.0$ dacă domeniul de studiu corespunde categoriei ofertei, altfel $0.0$.

## 6. Contracte Server Actions - Modul Firmă & Interviuri (Partea 1B)

### 6.1 Gestiune Profil Companie (`src/app/actions/company.ts`)
- `updateCompanyProfile(data)`: validare câmpuri obligatorii, unicitate CUI/CIF, salvare date juridice și date contact tutore.

### 6.2 Gestiune Oferte de Practică & Competențe
- `upsertInternshipOffer(data)`: creare sau editare ofertă, sincronizare atomică N:M `OfferTag` (tagId, isRequired, weight).
- `toggleOfferStatus(offerId)`: comutare status între `ACTIVE` și `CLOSED`.
- `deleteOffer(offerId)`: ștergere ofertă nealocată.

### 6.3 Clasament Aplicanți Gale-Shapley (`CompanyApplicantRank`)
- Constrângere DB: `@@unique([offerId, rank])` și `@@unique([offerId, studentId])`.
- `rankApplicant(offerId, studentId)`: adăugare candidat la finalul clasamentului (`rank = max + 1`).
- `reorderCompanyApplicantRanks(offerId, orderedRankIds)`: reordonare tranzacțională în 2 pași cu ranguri negative temporare pentru prevenirea coliziunilor de cheie unică.
- `removeCompanyApplicantRank(rankId)`: ștergere și compactare 1..N.

### 6.4 Programare & Rezervare Interviuri (`InterviewSlot`)
- `createInterviewSlot(offerId, startTime, endTime, meetingLink)`: creare interval orar de interviu de către tutore.
- `deleteInterviewSlot(slotId)`: ștergere slot.
- `bookInterviewSlot(slotId)` (`src/app/actions/student.ts`): rezervare slot de către un student care are oferta în preferințe.
- `cancelInterviewBooking(slotId)`: eliberare slot.

## 7. Contracte Server Actions - Modul Student (`src/app/actions/student.ts`)

### 7.1 Profil Academic & Social
- `updateStudentProfile(data)`: Salvare headline, bio, telefon, link-uri GitHub, LinkedIn, portofoliu, selecție specializare ULBS și consimțământ GDPR obligatoriu (`assertStudentGdprConsent(gdprConsent)`).
- `updateStudentTags(tags)`: Sincronizare N:M în `student_tags` cu nivel de competență (BEGINNER, INTERMEDIATE, ADVANCED).

### 7.2 Gestiune CV
- `uploadCvFile(formData)`: Încărcare fișier PDF (max 10MB), stocare securizată pe disc și înregistrare `cvUrl`.

### 7.3 Preferințe Ordonate Gale-Shapley (`StudentPreference`)
- Constrângere DB: `@@unique([studentId, offerId])` și `@@unique([studentId, rank])`.
- `addStudentPreference(offerId)`: Adăugare ofertă în preferințe la rangul `max + 1` (necesită `profile.gdprConsent === true`).
- `reorderStudentPreferences(orderedPreferenceIds)`: Reordonare tranzacțională în 2 pași cu ranguri negative temporare pentru prevenirea coliziunilor de cheie unică.
- `removeStudentPreference(preferenceId)`: Ștergere și compactare 1..N a rangurilor rămase.

### 7.4 Rezervare Interviuri
- `bookInterviewSlot(slotId)`: Rezervare slot liber de către un student care a inclus oferta în preferințe.
- `cancelInterviewBooking(slotId)`: Anulare rezervare proprie.

## 8. Guvernanță & Skill-uri de Lucru (`.agents/skills/`)
- `/plan` ([.agents/skills/plan/SKILL.md](../../.agents/skills/plan/SKILL.md)): Ghid de cercetare și elaborare a planului tehnic de implementare înaintea modificării de cod, cu respectarea strictă a regulilor din `AGENTS.md`.
- `/build` ([.agents/skills/build/SKILL.md](../../.agents/skills/build/SKILL.md)): Ghid de execuție a planurilor aprobate, dezvoltare modulară, rulare teste automate (`privacy.test.ts`, `matching.test.ts`), linting registru (`ledger-lint.py`) și verificare build Next.js.

## 9. Contracte Server Actions - Modul Convenții PDF (`src/app/actions/convention.ts`)

### 9.1 Generare și Descărcare Convenție PDF
- `generateConventionForPlacement(placementId)`: Accesibil coordonatorului sau tutorelui firmei (pentru plasamentul propriu). Compilează datele din `Placement` → `StudentProfile` / `User` → `InternshipOffer` → `CompanyProfile`, generează PDF prin `generateConventionPdf()` și îl stochează în `storage/conventions/`. Creează înregistrarea `InternshipConvention` cu status `GENERATED`.
- `getConventionDetails(conventionId)`: Returnează detalii complete ale convenției. RBAC strict: STUDENT → doar dacă `placement.studentId === user.studentProfile.id`; COMPANY_TUTOR → doar dacă `placement.offer.companyId === user.companyProfile.id`; COORDINATOR/ADMIN → acces global.
- `GET /api/conventions/[conventionId]/download`: Descărcare PDF. Autorizare per rol identică cu `getConventionDetails`. Returnează `401` dacă neautentificat, `403` dacă ownership check eșuează, `404` dacă PDF-ul nu există pe disc (re-generare automată din `prefilledData`).
- `GET /api/conventions/[conventionId]/preview`: Preview PDF în browser (Content-Type `application/pdf`, inline).

### 9.2 Flux de Semnare Convenție
- `markConventionSignedByStudent(conventionId)`: Marchează digital convenția ca `SIGNED_BY_STUDENT`. Acces restricționat exclusiv studentului titular al plasamentului.
- `uploadSignedConventionScan(conventionId, formData)`: Încarcă scanul semnat fizic (PDF, PNG, JPG, max 10MB) în `storage/conventions/signed/`. Accesibil studentului titular sau coordonatorului.
- `approveConventionByCoordinator(conventionId)`: Marchează convenția ca `APPROVED_BY_COORDINATOR`. Accesibil exclusiv coordonatorului sau adminului.

## 10. Contracte Server Actions - Jurnal Ore & Evaluare Finală

### 10.1 Jurnal de Pontaj Săptămânal (`src/app/actions/work-log.ts`)
- `createWorkLog({ placementId, date, hoursWorked, activitySummary })`: Adaugă o înregistrare de ore în jurnal. Accesibil exclusiv studentului al cărui plasament este `placementId` (ownership check pe `placement.studentId`). Validare: `hoursWorked` ∈ [0.5, 12], `date` ≤ azi.
- `validateWorkLog(workLogId, feedback?)`: Tutorele firmei aprobă un pontaj (`status: VALIDATED_TUTOR`), opțional cu feedback. Verificare: plasamentul asociat trebuie să aparțină companiei tutorelui autentificat.
- `validateWeeklyWorkLogsAction(placementId, weekKey, feedback?)`: Tutorele firmei aprobă atomic toate pontajele `PENDING` dintr-o săptămână calendaristică Luni–Duminică (`groupWorkLogsByWeek` / `parseWeekKeyRange` în `src/lib/work-log.ts`).
- `rejectWorkLog(workLogId, feedback)`: Tutorele respinge un pontaj (`status: REJECTED`) cu feedback obligatoriu. Aceleași constrângeri de ownership ca `validateWorkLog`.

### 10.2 Fișă de Evaluare Finală (`src/app/actions/evaluation.ts`)
- `submitFinalEvaluation({ placementId, grade, feedback, competenciesAcquired, evaluatorName })`: Creează sau actualizează fișa de evaluare finală. Accesibil exclusiv tutorelui firmei al cărui cont este asociat companiei din plasament. `grade` ∈ [1, 10].

## 11. Contracte Server Actions - Notificări & Utilitare (`src/app/actions/notifications.ts`, `src/app/actions/gdpr.ts`)

### 11.1 Notificări (`src/app/actions/notifications.ts`)
- `getUserNotifications()`: Returnează ultimele 20 de notificări ale utilizatorului autentificat și numărul celor necitite.
- `markNotificationAsRead(notificationId)`: Marchează o notificare individuală ca citită (ownership check: notificarea trebuie să aparțină utilizatorului curent).
- `markAllNotificationsAsRead()`: Marchează toate notificările utilizatorului curent ca citite.

### 11.2 Cerere GDPR de Ștergere Date Proprii (`src/app/actions/gdpr.ts`)
- `requestDataErasure()`: Acțiunea de self-service prin care un student autentificat declanșează anonimizarea ireversibilă a propriilor date, apelând `anonymizeStudentProfile` din `src/lib/gdpr.ts`. Termină sesiunea curentă după execuție.

## 12. Contracte Modul Admin, Setări Globale & API Administrare

### 12.1 Server Actions Admin (`src/app/actions/admin.ts`)
- `adminCreateUser(data)`: Creare utilizator de către Admin cu rolul specificat; setează automat `emailVerified: true`.

### 12.2 API Routes Admin (`src/app/api/admin/*`)
- `GET /api/admin/companies` + `PATCH /api/admin/companies/[companyId]/status`: Listare și aprobare/respingere companii, cu audit log și notificări.
- `GET /api/admin/offers` + `PATCH /api/admin/offers/[offerId]/status`: Listare oferte și retragere (Twist P14: plasamentele asociate trec în `NEPLASAT`, se emit notificări).
- `GET /api/admin/users` + `PATCH /api/admin/users/[userId]/role` + `PATCH /api/admin/users/[userId]/status`: Management utilizatori (protecție auto-demotare/dezactivare cont propriu).
- `GET /api/admin/settings` + `PUT /api/admin/settings`: Setări globale (`requiredHours`, `tieBreakerRule`).
- `POST /api/admin/gdpr/anonymize`: Anonimizare GDPR Art. 17 la cerere (admin) pentru un student specificat.
- `GET /api/admin/audit-logs` + `GET /api/admin/notifications`: Read-only logs și notificări sistem.

### 12.3 Modul Setări Globale (`src/lib/settings.ts`)
- `getSystemSettings()`: Obține setările globale de sistem (`SystemSettings`). Dacă înregistrarea `id: "global"` nu există, o inițializează cu valorile implicite: `requiredHours: 120`, `tieBreakerRule: APPLICATION_ORDER`.
- `assertSupportedTieBreakerRule(rule)`: Acceptă `APPLICATION_ORDER` și respinge explicit `ACADEMIC_SCORE` (indisponibil fără câmp de medie pe `StudentProfile`).

## 13. Contracte Utilitare de Infrastructură (`src/lib/storage.ts`, `src/lib/audit.ts`, `src/lib/notifications.ts`)

### 13.1 Stocare pe Disc (`src/lib/storage.ts`)
- `getStorageRoot()`: Returnează directorul rădăcină de stocare; valoare: `process.env.STORAGE_PATH ?? cwd()/storage`. Configurabil pentru volume persistente Railway.
- `getCvsDir()`: `<storageRoot>/cvs/` — CV-uri private.
- `getConventionsDir()`: `<storageRoot>/conventions/` — Convenții PDF generate.
- `getSignedConventionsDir()`: `<storageRoot>/conventions/signed/` — Scanuri convenții semnate.
- `ensureStorageDirs()`: Creează asincron toate directoarele de stocare dacă nu există.

### 13.2 Audit Log (`src/lib/audit.ts`)
- `createAuditLog({ action, userId?, targetId?, targetType?, details? })`: Înregistrează evenimentele critice de sistem în tabelul `audit_logs` (acțiuni admin, retrageri oferte, anonimizări GDPR, schimbări de rol).

### 13.3 Notificări de Sistem (`src/lib/notifications.ts`)
- `createNotification({ userId, type, title, message, link? })`: Creează o notificare internă asincronă pentru un utilizator. Tipuri suportate: `PLACEMENT_CONFIRMED`, `PLACEMENT_CANCELLED`, `OFFER_WITHDRAWN`, `WORK_LOG_VALIDATED`, `WORK_LOG_REJECTED`, `COMPANY_STATUS_CHANGED`, `GENERAL`.

## 14. Contracte Server Actions - Modul Coordonator & Matching Gale-Shapley (Partea 2A)

### 14.1 Alocare Stabilă & Gestiune Plasamente (`src/app/actions/coordinator.ts`)
- `runMatchingAction()`: Rulează Gale-Shapley (Many-to-One / Hospital-Residents) pentru toți studenții cu preferințe exprimate și ofertele active. Exclude studenții deja `CONFIRMED` (protecție D-005). Salvează noile alocări cu status `PENDING_CONFIRMATION`.
- `confirmPlacement(placementId)`: Trecere din `PENDING_CONFIRMATION` în `CONFIRMED` (blochează plasamentul la re-rulări viitoare).
- `confirmAllPlacements()`: Aprobare în masă a tuturor plasamentelor aflate în așteptare.
- `cancelPlacementByCoordinator(placementId, reason)`: Trecere în `CANCELLED_BY_COORDINATOR` cu înregistrare dată și motiv opțional.
- `getCoordinatorDashboardData()`: Agregare indicatori KPI (studenți eligibili, confirmate, în așteptare, nealocați, convenții lipsă, jurnale pe săptămâna curentă) și ultimele 50 de plasamente cu date relaționate.
- `exportPlacementsCsv()`: Generare raport CSV cu toate plasamentele (fără date personale de contact GDPR: fără telefon/email).

### 14.2 Anulare Plasament Firmă & Realocare Minimală (`src/app/actions/company.ts`, `src/app/actions/coordinator.ts`, `src/lib/matching.ts`)
- `cancelPlacementByCompany(placementId, reason)`: Firma anulează un plasament asociat ofertei sale (`CANCELLED_BY_COMPANY`) și declanșează `handleMinimalReallocation` luând în calcul atât plasamentele `CONFIRMED`, cât și `PENDING_CONFIRMATION` pentru capacitatea ocupată, fără perturbarea studenților deja confirmați.
- `runMinimalReallocationAction()`: Coordonatorul execută realocarea minimală pentru studenții `NEPLASAT` / `REFUSED_BY_STUDENT` / `CANCELLED_BY_COORDINATOR` luând în calcul capacitatea ocupată de `CONFIRMED` + `PENDING_CONFIRMATION` (păstrând `CONFIRMED` înghețate) și garda `currentFilled < offer.capacity` pe ramura `STUDENT_REFUSED`.
- `buildOfferStudentRanking(explicitRanking, unrankedApplicantIds)`: Aplicanții ordonați explicit de firmă au prioritate, iar aplicanții neordonați (cu preferință exprimată) rămân eligibili determinist după aceștia.
- `forceManualPlacement(studentId, offerId)`: Coordonatorul atribuie manual un student pe o ofertă cu locuri disponibile (păstrând studenții `CONFIRMED`), cu `AuditLog` și notificări.

## 15. Contracte Endpoint-uri REST (`C-01` .. `C-15`, sincronizate cu `API.md`)

| ID Contract | Metodă & Rută | Rol Necesar | Răspunsuri Principale |
|---|---|---|---|
| `C-01` | `GET / POST /api/auth/demo` | Public (doar dacă `NEXT_PUBLIC_ENABLE_DEMO_LOGIN="true"`) | `200`, `400`, `403` (`DEMO_LOGIN_DISABLED`) |
| `C-02` | `GET /api/cv/[studentId]` | `STUDENT` (propriu), `COMPANY_TUTOR` (Privacy Gate), `COORDINATOR`, `ADMIN` | `200` (`application/pdf`), `307` (`https://` validat), `400`, `401`, `403`, `404` |
| `C-03` | `GET /api/conventions/[conventionId]/download` | `STUDENT` (titular), `COMPANY_TUTOR` (ofertă), `COORDINATOR`, `ADMIN` | `200` (`application/pdf` / imagine), `401`, `403`, `404` |
| `C-04` | `GET /api/conventions/[conventionId]/preview` | `STUDENT` (titular), `COMPANY_TUTOR` (ofertă), `COORDINATOR`, `ADMIN` | `200` (`text/html`), `401`, `403`, `404` |
| `C-05` | `GET /api/admin/companies` | `ADMIN` | `200`, `403`, `500` |
| `C-06` | `PATCH /api/admin/companies/[companyId]/status` | `ADMIN` | `200`, `400`, `403`, `404`, `500` |
| `C-07` | `GET /api/admin/offers` | `ADMIN` | `200`, `403`, `500` |
| `C-08` | `PATCH /api/admin/offers/[offerId]/status` | `ADMIN` (Twist P14 → `NEPLASAT` + notificări) | `200`, `400`, `403`, `404`, `500` |
| `C-09` | `GET /api/admin/users` | `ADMIN` | `200`, `403`, `500` |
| `C-10` | `PATCH /api/admin/users/[userId]/role` | `ADMIN` (protecție auto-demotare / ultimul admin) | `200`, `400`, `403`, `404`, `500` |
| `C-11` | `PATCH /api/admin/users/[userId]/status` | `ADMIN` (protecție auto-dezactivare) | `200`, `400`, `403`, `404`, `500` |
| `C-12` | `GET / PUT /api/admin/settings` | `ADMIN` (`requiredHours`, `tieBreakerRule`, `matchingStartAt`, `matchingEndAt`, `resetMatchingLock`) | `200`, `400`, `403`, `500` |
| `C-13` | `POST /api/admin/gdpr/anonymize` | `ADMIN` (anonimizare GDPR Art. 17) | `200`, `400`, `403`, `404`, `500` |
| `C-14` | `GET /api/admin/audit-logs` | `ADMIN` | `200`, `403`, `500` |
| `C-15` | `GET /api/admin/notifications` | `ADMIN` | `200`, `403`, `500` |

## 16. Contracte Blocare Matching, Autentificare & Hardening (`src/lib/auth.ts`, `src/lib/rate-limit.ts`, `src/lib/cv-url.ts`, `src/lib/settings.ts`)
- **`isUlbsEmail(email)`** (`src/lib/auth.ts`): Acceptă exclusiv `domain === "ulbsibiu.ro"` (validat în `src/lib/auth-domain.test.ts`).
- **`isAllowedPublicRegistrationRole(role)` / `registerUser` / `registerAction`** (`src/lib/auth.ts`, `src/app/actions/auth.ts`): Auto-înregistrarea publică este restricționată prin whitelist strict exclusiv la `STUDENT` (cu verificare OTP `@ulbsibiu.ro`) și `COMPANY_TUTOR`. Orice tentativă cu `ADMIN` sau `COORDINATOR` este respinsă cu `403 Forbidden` (Issue `#40`).
- **Sesiune HMAC, OTP CSPRNG & Rate Limiting** (`src/lib/auth.ts`, `src/lib/rate-limit.ts`): Token-ul de sesiune semnat HMAC-SHA256 include timestamp-ul `exp` verificat pe server (`verifySessionCookie`), codurile OTP sunt generate cu `crypto.randomInt` (`generateOtpCode`), iar `loginUser` și `verifyEmailCode` aplică rate limiting (max 5 eșecuri / 15 min) (Issue `#41`).
- **`validateExternalCvUrl(rawUrl)`** (`src/lib/cv-url.ts`): Impune strict `https://` și blochează URL-uri protocol-relative, credențiale și adrese locale în `saveCvLink` și `GET /api/cv/[studentId]`.
- **`MatchingLock` (`SystemSettings`)**: `matchingStatus` (`IDLE` → `RUNNING` → `COMPLETED`) verificat atomic prin `updateMany({ where: { id: "global", matchingStatus: "IDLE" } })` în `runMatchingAction`, cu validare prealabilă a ferestrei `matchingStartAt`..`matchingEndAt` (testat în `src/lib/matching-lock.test.ts`).



