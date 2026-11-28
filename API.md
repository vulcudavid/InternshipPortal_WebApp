# API.md — Documentație Endpoint-uri REST & Server Actions

Toate rutele API se află în `src/app/api/**`. Autentificarea se bazează pe cookie-ul HTTP-only `web2_session_user_id` semnat cu HMAC-SHA256 (`AUTH_SECRET`) în [`src/lib/auth.ts`](src/lib/auth.ts).

---

## 1. Autentificare & Fișiere Securizate

### `GET /api/auth/demo` & `POST /api/auth/demo`
- **Fișier**: [`src/app/api/auth/demo/route.ts`](src/app/api/auth/demo/route.ts)
- **Rol necesar**: Public (doar când `NEXT_PUBLIC_ENABLE_DEMO_LOGIN="true"`)
- **Payload `POST`**:
  ```json
  { "role": "STUDENT | COMPANY_TUTOR | COORDINATOR | ADMIN" }
  ```
- **Răspunsuri**:
  - `200 OK`: `{ "success": true, "message": "...", "user": { "id", "email", "role" } }` (sau pentru `GET`: `{ "status": "DEMO_LOGIN_ENABLED", "roles": [...] }`)
  - `400 Bad Request`: Rol demo invalid sau eroare de autentificare
  - `403 Forbidden`: `{ "error": "403 Forbidden: Autentificarea demo este dezactivată în producție.", "code": "DEMO_LOGIN_DISABLED" }`

### `GET /api/cv/[studentId]`
- **Fișier**: [`src/app/api/cv/[studentId]/route.ts`](src/app/api/cv/%5BstudentId%5D/route.ts)
- **Rol necesar**: `STUDENT` (doar propriul `studentId`), `COMPANY_TUTOR` (doar dacă există `StudentPreference` sau `Placement` către compania sa — Privacy Gate), `COORDINATOR`, `ADMIN`.
- **Răspunsuri**:
  - `200 OK`: Stream `application/pdf` (`Content-Disposition: inline; filename="CV_<LastName>_<FirstName>.pdf"`) sau redirect către URL extern dacă `cvUrl` începe cu `http(s)://`
  - `401 Unauthorized`: Utilizator neautentificat
  - `403 Forbidden`: Acces blocat de Privacy Gate sau alt student
  - `404 Not Found`: Profilul/CV-ul nu există sau fișierul lipsește de pe disc

### `GET /api/conventions/[conventionId]/download`
- **Fișier**: [`src/app/api/conventions/[conventionId]/download/route.ts`](src/app/api/conventions/%5BconventionId%5D/download/route.ts)
- **Query opțional**: `?signed=true` (preferă scanul semnat încărcat de student/coordonator)
- **Rol necesar**: `STUDENT` (titular), `COMPANY_TUTOR` (compania ofertei), `COORDINATOR`, `ADMIN`
- **Răspunsuri**:
  - `200 OK`: `application/pdf` (sau `image/png` / `image/jpeg` pentru scan semnat). Dacă PDF-ul generat lipsește de pe disc, se regenerează automat prin `generateConventionPdf`.
  - `401 Unauthorized`: Utilizator neautentificat
  - `403 Forbidden`: Ownership check eșuat
  - `404 Not Found`: Convenția nu există sau fișierul nu a putut fi găsit/generat

### `GET /api/conventions/[conventionId]/preview`
- **Fișier**: [`src/app/api/conventions/[conventionId]/preview/route.ts`](src/app/api/conventions/%5BconventionId%5D/preview/route.ts)
- **Rol necesar**: `STUDENT` (titular), `COMPANY_TUTOR` (compania ofertei), `COORDINATOR`, `ADMIN`
- **Răspunsuri**:
  - `200 OK`: `text/html; charset=utf-8` (randare HTML a convenției din `prefilledData` sau `buildConventionData`)
  - `401 Unauthorized`: Utilizator neautentificat
  - `403 Forbidden`: Ownership check eșuat
  - `404 Not Found`: Convenția nu există

---

## 2. Endpoint-uri Administrative (`/api/admin/*`)

Toate rutele de mai jos folosesc `checkAdminApiAuth()` ([`src/lib/admin-guard.ts`](src/lib/admin-guard.ts#L23-L43)) și sunt protejate suplimentar de [`src/middleware.ts`](src/middleware.ts). Orice cerere neautentificată sau cu rol diferit de `ADMIN` (ori cont inactiv) primește **`403 Forbidden`** (`{ "error": "Acces interzis. Rolul ADMIN este obligatoriu.", "code": "FORBIDDEN" }`).

### `GET /api/admin/companies`
- **Fișier**: [`src/app/api/admin/companies/route.ts`](src/app/api/admin/companies/route.ts)
- **Query opțional**: `?status=PENDING|APPROVED|REJECTED`
- **Răspunsuri**: `200 OK` (`{ companies }`), `403 Forbidden`, `500 Internal Server Error`

### `PATCH /api/admin/companies/[companyId]/status`
- **Fișier**: [`src/app/api/admin/companies/[companyId]/status/route.ts`](src/app/api/admin/companies/%5BcompanyId%5D/status/route.ts)
- **Payload**: `{ "status": "PENDING | APPROVED | REJECTED" }`
- **Efecte**: Actualizează statusul companiei, scrie `AuditLog` (`COMPANY_APPROVE` / `COMPANY_REJECT`) și trimite notificare utilizatorului companiei.
- **Răspunsuri**: `200 OK` (`{ message, company }`), `400 Bad Request` (status invalid), `403 Forbidden`, `404 Not Found`, `500 Internal Server Error`

### `GET /api/admin/offers`
- **Fișier**: [`src/app/api/admin/offers/route.ts`](src/app/api/admin/offers/route.ts)
- **Query opțional**: `?status=DRAFT|ACTIVE|CLOSED`
- **Răspunsuri**: `200 OK` (`{ offers }`), `403 Forbidden`, `500 Internal Server Error`

### `PATCH /api/admin/offers/[offerId]/status`
- **Fișier**: [`src/app/api/admin/offers/[offerId]/status/route.ts`](src/app/api/admin/offers/%5BofferId%5D/status/route.ts)
- **Payload**: `{ "status": "DRAFT | ACTIVE | CLOSED", "reason"?: string }`
- **Efecte (Twist P14)**: Dacă oferta trece din `ACTIVE` în `DRAFT`/`CLOSED`, toate plasamentele `PENDING_CONFIRMATION`/`CONFIRMED` de pe acea ofertă trec atomic în `NEPLASAT`, se notifică studenții afectați și toți coordonatorii (`notifyCoordinators`), și se înregistrează `OFFER_WITHDRAW` în `AuditLog`.
- **Răspunsuri**: `200 OK` (`{ message, offer, affectedPlacementsCount }`), `400 Bad Request`, `403 Forbidden`, `404 Not Found`, `500 Internal Server Error`

### `GET /api/admin/users`
- **Fișier**: [`src/app/api/admin/users/route.ts`](src/app/api/admin/users/route.ts)
- **Query opțional**: `?role=STUDENT|COMPANY_TUTOR|COORDINATOR|ADMIN&isActive=true|false&search=...`
- **Răspunsuri**: `200 OK` (`{ users }`), `403 Forbidden`, `500 Internal Server Error`

### `PATCH /api/admin/users/[userId]/role`
- **Fișier**: [`src/app/api/admin/users/[userId]/role/route.ts`](src/app/api/admin/users/%5BuserId%5D/role/route.ts)
- **Payload**: `{ "role": "STUDENT | COMPANY_TUTOR | COORDINATOR | ADMIN" }`
- **Protecții**: Interzice auto-demotarea adminului curent și demotarea ultimului admin activ; creează profil implicit `StudentProfile` / `CompanyProfile` dacă lipsește; scrie `AuditLog` (`USER_ROLE_CHANGE`).
- **Răspunsuri**: `200 OK` (`{ message, user }`), `400 Bad Request`, `403 Forbidden`, `404 Not Found`, `500 Internal Server Error`

### `PATCH /api/admin/users/[userId]/status`
- **Fișier**: [`src/app/api/admin/users/[userId]/status/route.ts`](src/app/api/admin/users/%5BuserId%5D/status/route.ts)
- **Payload**: `{ "isActive": boolean }`
- **Protecții**: Interzice auto-dezactivarea contului admin autentificat; scrie `AuditLog` (`USER_STATUS_CHANGE`).
- **Răspunsuri**: `200 OK` (`{ message, user }`), `400 Bad Request`, `403 Forbidden`, `404 Not Found`, `500 Internal Server Error`

### `GET /api/admin/settings` & `PUT /api/admin/settings`
- **Fișier**: [`src/app/api/admin/settings/route.ts`](src/app/api/admin/settings/route.ts)
- **Payload `PUT`**:
  ```json
  {
    "requiredHours": 90,
    "tieBreakerRule": "APPLICATION_ORDER | ACADEMIC_SCORE",
    "matchingStartAt": "2026-11-29T00:00:00.000Z",
    "matchingEndAt": "2026-12-05T23:59:59.000Z",
    "resetMatchingLock": false
  }
  ```
- **Răspunsuri**: `200 OK` (`{ settings }` la `GET`; `{ message, settings }` la `PUT`), `400 Bad Request` (validare `PUT`), `403 Forbidden`, `500 Internal Server Error` (`GET`)

### `POST /api/admin/gdpr/anonymize`
- **Fișier**: [`src/app/api/admin/gdpr/anonymize/route.ts`](src/app/api/admin/gdpr/anonymize/route.ts)
- **Payload**: `{ "studentId"?: string, "userId"?: string }` (cel puțin unul obligatoriu)
- **Efecte**: Șterge fișierul CV fizic, anonimizează `User` (`Student_Anonim_<id>`, `anonim_<id>@deleted.local`, `isActive: false`) și `StudentProfile`, păstrează plasamentele și statisticile, scrie `AuditLog` (`GDPR_ANONYMIZE`).
- **Răspunsuri**: `200 OK` (`{ message, studentId, anonymizedName, anonymizedEmail }`), `400 Bad Request`, `403 Forbidden`, `404 Not Found`, `500 Internal Server Error`

### `GET /api/admin/audit-logs`
- **Fișier**: [`src/app/api/admin/audit-logs/route.ts`](src/app/api/admin/audit-logs/route.ts)
- **Query opțional**: `?actionType=...&limit=50` (maxim `100`)
- **Răspunsuri**: `200 OK` (`{ auditLogs }`), `403 Forbidden`, `500 Internal Server Error`

### `GET /api/admin/notifications`
- **Fișier**: [`src/app/api/admin/notifications/route.ts`](src/app/api/admin/notifications/route.ts)
- **Query opțional**: `?userId=...&limit=50` (maxim `100`)
- **Răspunsuri**: `200 OK` (`{ notifications }`), `403 Forbidden`, `500 Internal Server Error`

---

## 3. Server Actions Principale (`src/app/actions/*`)

- **Autentificare** ([`src/app/actions/auth.ts`](src/app/actions/auth.ts)): `registerStudent`, `verifyEmailCode`, `resendVerificationCode`, `loginUser`, `logoutUser`, `switchDemoUserAction`.
- **Student** ([`src/app/actions/student.ts`](src/app/actions/student.ts)): `updateStudentProfile`, `updateStudentSkills`, `saveCvLink`, `uploadCvFile`, `addStudentPreference`, `removeStudentPreference`, `reorderStudentPreferences`, `bookInterviewSlot`, `cancelInterviewBooking`, `refusePlacement`.
- **Companie** ([`src/app/actions/company.ts`](src/app/actions/company.ts)): `updateCompanyProfile`, `upsertInternshipOffer`, `toggleOfferStatus`, `deleteOffer`, `rankApplicant`, `reorderCompanyApplicantRanks`, `removeCompanyApplicantRank`, `createInterviewSlot`, `deleteInterviewSlot`, `cancelPlacementByCompany`.
- **Coordonator** ([`src/app/actions/coordinator.ts`](src/app/actions/coordinator.ts)): `runMatchingAction`, `confirmPlacement`, `confirmAllPlacements`, `cancelPlacementByCoordinator`, `runMinimalReallocationAction`, `forceManualPlacement`, `getCoordinatorDashboardData`, `exportPlacementsCsv`.
- **Convenții, Pontaj, Evaluare, GDPR, Notificări**: [`convention.ts`](src/app/actions/convention.ts), [`work-log.ts`](src/app/actions/work-log.ts), [`evaluation.ts`](src/app/actions/evaluation.ts), [`gdpr.ts`](src/app/actions/gdpr.ts), [`notifications.ts`](src/app/actions/notifications.ts).
