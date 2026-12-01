# ARCHITECTURE.md — Arhitectura Tehnică P14

## 1. Prezentare Generală

**P14 — Portal de Practică ULBS** este o aplicație web full-stack monolitică construită pe **Next.js 15 (App Router)**, **React 19**, **TypeScript**, **Prisma ORM 6** și **PostgreSQL 16**, containerizată cu **Docker** (`Dockerfile` multi-stage + `docker-compose.yml`).

```mermaid
flowchart TB
    subgraph Client["Interfață Web (React 19 + Tailwind CSS)"]
        UI_S["Student Dashboard"]
        UI_C["Company / Tutor Dashboard"]
        UI_CO["Coordinator Dashboard"]
        UI_A["Admin Panel (/admin)"]
    end

    subgraph Server["Next.js 15 App Router (Node.js 20)"]
        MW["src/middleware.ts\n(RBAC /admin & /api/admin)"]
        SA["Server Actions\n(src/app/actions/*)"]
        API["REST Route Handlers\n(src/app/api/*)"]
        AUTH["src/lib/auth.ts\n(HMAC-SHA256, OTP, isUlbsEmail)"]
        PRIV["src/lib/privacy.ts\n(Privacy Gate GDPR)"]
        MATCH["src/lib/matching.ts\n(Gale-Shapley & Realocare Minimală)"]
        SET["src/lib/settings.ts\n(SystemSettings & Matching Lock)"]
        PDF["src/lib/pdf/generate-convention-pdf.ts\n(PDFKit 5 pagini A4 UTF-8)"]
        NOTIF["src/lib/notifications.ts\n(Promise.allSettled + guard P2003)"]
        AUDIT["src/lib/audit.ts\n(AuditLog)"]
        STOR["src/lib/storage.ts\n(STORAGE_PATH)"]
    end

    subgraph Infra["Persistență & Runtime"]
        PG[("PostgreSQL 16\n(17 modele Prisma)")]
        FS["Volum Persistent /storage\n(cvs/, conventions/, signed/)"]
        MAIL["Brevo HTTP API / SMTP\n(Fallback consolă)"]
    end

    Client --> MW --> SA & API
    SA & API --> AUTH & PRIV & MATCH & SET & PDF & NOTIF & AUDIT
    AUTH & MATCH & SET & NOTIF & AUDIT --> PG
    PDF & STOR --> FS
    AUTH --> MAIL
```

---

## 2. Module Cheie & Responsabilități

| Modul / Fișier | Responsabilitate |
|---|---|
| [`Dockerfile`](../../Dockerfile) | Build multi-stage (`deps` → `builder` → `runner` pe `node:20-bookworm-slim`); la pornire rulează `prisma migrate deploy && exec npx next start` |
| [`docker-compose.yml`](../../docker-compose.yml) | Orchestrează serviciile `postgres` (PostgreSQL 16 Alpine cu healthcheck) și `app` (port `3000`, volum `app_storage` la `/app/storage`) |
| [`src/lib/auth.ts`](../../src/lib/auth.ts) | Sesiune HTTP-only semnată HMAC-SHA256 (`AUTH_SECRET`), `isUlbsEmail` (exclusiv `@ulbsibiu.ro`), verificare OTP 6 cifre, control `isDemoLoginEnabled()` |
| [`src/lib/mailer.ts`](../../src/lib/mailer.ts) | Trimitere coduri OTP prin **Brevo HTTP API** (prioritar, port 443), fallback **Nodemailer / SMTP** și fallback în consolă (`[MAILER FALLBACK]`) |
| [`src/lib/matching.ts`](../../src/lib/matching.ts) | Algoritm pur `runGaleShapley` (Many-to-One) și `handleMinimalReallocation` (fără perturbarea studenților `CONFIRMED`) |
| [`src/app/actions/coordinator.ts`](../../src/app/actions/coordinator.ts) | `runMatchingAction` (validare fereastră `matchingStartAt`–`matchingEndAt` + lock atomic `IDLE`→`RUNNING`→`COMPLETED`), `runMinimalReallocationAction`, `forceManualPlacement`, `exportPlacementsCsv` |
| [`src/lib/settings.ts`](../../src/lib/settings.ts) | `getSystemSettings` și `updateSystemSettings` (`requiredHours`, `tieBreakerRule`, fereastră și reset lock matching) |
| [`src/lib/privacy.ts`](../../src/lib/privacy.ts) | `canCompanyAccessStudentCv` și `sanitizeStudentProfileForCompany` (Privacy Gate GDPR) |
| [`src/lib/pdf/generate-convention-pdf.ts`](../../src/lib/pdf/generate-convention-pdf.ts) | Generare PDF nativă cu PDFKit (5 pagini A4 conforme șablonului ULBS 2026–2027, fonturi `Roboto` UTF-8, logo oficial) |
| [`src/lib/notifications.ts`](../../src/lib/notifications.ts) | `createNotification` și `notifyCoordinators` (tratare concurentă `Promise.allSettled` cu ignorarea `P2003`) |
| [`src/lib/storage.ts`](../../src/lib/storage.ts) | Abstracție peste `STORAGE_PATH` pentru `cvs/`, `conventions/` și `conventions/signed/` |
| [`src/middleware.ts`](../../src/middleware.ts) | Protecție rută `/admin/*` și `/api/admin/*` |

---

## 3. Suite de Teste Automate (`src/lib/**`)

Toate testele rulează prin `npm test` (`vitest run`):
- `matching.test.ts` — Stabilitate Gale-Shapley, capacități, protecție `CONFIRMED`, scenariu DoD
- `matching-lock.test.ts` — Fereastră de timp și blocare atomică concurentă (`IDLE`/`RUNNING`/`COMPLETED`)
- `twist-reallocation.test.ts` — 6 scenarii pentru realocare minimală, refuz student, retragere ofertă și forțare manuală
- `auth-domain.test.ts` — Validare strictă `@ulbsibiu.ro` (respingere `@student.ulbsibiu.ro`)
- `email-verification.test.ts` — Flux OTP 6 cifre, expirare și cooldown 60s
- `cv-auth.test.ts` & `privacy.test.ts` — Anti-IDOR și Privacy Gate pe CV-uri
- `security-rbac.test.ts` & `admin.test.ts` — RBAC admin, anti-IDOR convenții/preferințe, dezactivare demo login
- `gdpr.test.ts` — Anonimizare GDPR Art. 17
- `work-log.test.ts` & `dod-flow.test.ts` — Pontaj ore, evaluare și flux end-to-end
- `conventions/convention.test.ts` — Generare PDFKit nativă cu diacritice UTF-8
