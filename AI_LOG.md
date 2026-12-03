# AI_LOG.md — Jurnal Sesiuni AI

Înregistrează cronologic sesiunile de lucru agent-AI pe proiectul **P14 Portal de Practică ULBS**.

---

## Format Intrare

```
### S-NNN | YYYY-MM-DD | [MODEL] | Autor: [David Vulcu / Agent AI & David Vulcu]
**Scop sesiune**: ...
**Unealtă / Prompt**: ...
**Ce a generat AI-ul**: ...
**Ce a fost greșit / incomplet & cum a fost corectat**: ...
**Validare**: ...
**Status final**: ✅ done | ⏳ în progres | ❌ blocat
```

---

## Sesiuni

### S-001 | 2026-11-06 | Gemini | Autor: Agent AI & David Vulcu
**Scop sesiune**: Setup inițial proiect agentic, schemă Prisma și infrastructură locală (`ceaa709`, `8791c20`).
**Unealtă / Prompt**: Inițializare repo Next.js 15 + Tailwind CSS + PostgreSQL în Docker Compose și documentație de guvernanță (`AGENTS.md`, `docs/agents/*`).
**Ce a generat AI-ul**:
- Structură de guvernanță (`docs/brief.md`, `DECISIONS.md`, `CONTRACTS.md`, `OPEN-QUESTIONS.md`), `docker-compose.yml`, `src/lib/prisma.ts`, schemă Prisma inițială (11 tabele) și `ADR-001`.
**Ce a fost greșit / incomplet & cum a fost corectat**:
- Schema inițială nu includea modelele de audit, notificări și setări globale, iar cookie-ul de sesiune nu avea încă semnare HMAC-SHA256; completate ulterior în S-007 și commit-ul `96c4116`.
**Validare**: `prisma generate` și pornire schelet Next.js + PostgreSQL local.
**Status final**: ✅ done

---

### S-002 | 2026-11-06 | Gemini | Autor: Agent AI & David Vulcu
**Scop sesiune**: Implementare Modul Student — Partea 1A (`7cd9ef4`).
**Unealtă / Prompt**: Creare profil student, upload CV PDF (max 10MB), sistem de competențe N:M (41 tag-uri ULBS) și preferințe ordonate (`StudentPreference`).
**Ce a generat AI-ul**:
- Server Actions în `src/app/actions/student.ts`, calculator compatibilitate `src/lib/scoring.ts`, pagini în `src/app/student/` și `ADR-002`.
**Ce a fost greșit / incomplet & cum a fost corectat**:
- Ofertele fără tag-uri obligatorii/opționale primeau scor incomplet și ștergerea preferințelor nu avea verificare strictă de proprietate; corectat ulterior prin scor 100% pentru oferte fără tag-uri (`14e796f`) și guard IDOR în `student.ts`.
**Validare**: Verificare manuală flux student și compilare TypeScript.
**Status final**: ✅ done

---

### S-003 | 2026-11-06 | Gemini | Autor: Agent AI & David Vulcu
**Scop sesiune**: Implementare Modul Firmă — Partea 1B (`908bfbe`).
**Unealtă / Prompt**: Profil companie, gestiune oferte cu ponderi, clasament aplicanți (`CompanyApplicantRank`), sloturi interviuri și GDPR Privacy Gate.
**Ce a generat AI-ul**:
- Server Actions în `src/app/actions/company.ts`, UI în `src/app/company/`, `src/lib/privacy.ts`, `ADR-003` și `ADR-004`.
**Ce a fost greșit / incomplet & cum a fost corectat**:
- Reordonarea directă a rangurilor în `CompanyApplicantRank` lovea constrângerea de unicitate `(offerId, rank)`; rezolvat prin pattern-ul tranzacțional în 2 pași cu ranguri negative temporare (`ADR-003`), iar Privacy Gate a fost întărit ulterior anti-IDOR pe ruta de CV (`1c67a56`).
**Validare**: Testare manuală reordonare clasament și restricție acces CV fără aplicare.
**Status final**: ✅ done

---

### S-004 | 2026-11-17 | Gemini | Autor: Agent AI & David Vulcu
**Scop sesiune**: Configurare skill-uri native `/plan` și `/build` și actualizare registru (`53cb4aa`).
**Unealtă / Prompt**: Definire fluxuri de planificare și execuție în `.agents/skills/` și sincronizare `DECISIONS.md` / `CONTRACTS.md`.
**Ce a generat AI-ul**:
- `.agents/skills/plan/SKILL.md`, `.agents/skills/build/SKILL.md`, actualizare `docs/agents/DECISIONS.md` (`ADR-003`, `ADR-004`) și `docs/agents/CONTRACTS.md`.
**Ce a fost greșit / incomplet & cum a fost corectat**:
- Contractele inițiale nu acopereau încă acțiunile de coordonator și convenții; marcate ca pending pentru Partea 2A și completate în S-006.
**Validare**: Commit `53cb4aa` verificat în Git.
**Status final**: ✅ done

---

### S-005 | 2026-11-17 | Claude Sonnet 4.6 (Thinking) | Autor: Agent AI & David Vulcu
**Scop sesiune**: Aliniere documentație, decizie `D-005` și mock Coordonator `DS-007` (`bbd69ce`).
**Unealtă / Prompt**: Pregătire Partea 2A cu registrul de competențe (`DATA.md`), jurnal (`AI_LOG.md` S-001 → S-005), design tokens și mock HTML `DS-007`.
**Ce a generat AI-ul**:
- `CLAUDE.md`, `DATA.md`, `OPEN-QUESTIONS.md` (Q-001..Q-006), `D-005` în `DECISIONS.md`, `docs/design/DESIGN.md`, `docs/design/registry.yaml` și `DS-007-coordinator-dashboard.html`.
**Ce a fost greșit / incomplet & cum a fost corectat**:
- Starea inițială a plasamentelor era ambiguă între confirmare automată și manuală; clarificată prin `D-005` (`PENDING_CONFIRMATION`, protecție `CONFIRMED`, acțiune separată `cancelPlacementByCompany`).
**Validare**: Review artefacte de design și aprobare mock `DS-007` înainte de `/build`.
**Status final**: ✅ done

---

### S-006 | 2026-11-18 | Gemini 3.8 Flash (Thinking) | Autor: Agent AI & David Vulcu
**Scop sesiune**: Implementare Partea 2A — Modulul Coordonator Academic și motorul Gale-Shapley (`9d821cd`).
**Unealtă / Prompt**: Execuție `/build` pe `prisma/schema.prisma`, `src/app/actions/coordinator.ts`, UI `DS-007` și teste `src/lib/matching.test.ts`.
**Ce a generat AI-ul**:
- `runMatchingAction`, `confirmPlacement`, `confirmAllPlacements`, `cancelPlacementByCoordinator`, `getCoordinatorDashboardData`, `exportPlacementsCsv`, `cancelPlacementByCompany` (în `company.ts`) și componentele din `src/components/coordinator/`.
**Ce a fost greșit / incomplet & cum a fost corectat**:
- O re-rulare naivă a matching-ului ar fi suprascris plasamentele deja `CONFIRMED`; exclus explicit studenții și locurile `CONFIRMED` conform `D-005` și adăugată realocare minimală fără re-rulare globală.
**Validare**: `src/lib/matching.test.ts` (scenariile de protecție `CONFIRMED`, anulare companie, confirmare în masă) și `npm run build`.
**Status final**: ✅ done

---

### S-007 | 2026-11-23 | Antigravity | Autor: Agent AI & David Vulcu
**Scop sesiune**: Implementare Backend, Securitate RBAC și UI complet pentru rolul `ADMIN` (`01eab6b`).
**Unealtă / Prompt**: Middleware RBAC `/admin/*`, Twist P14 retragere ofertă, setări globale, management utilizatori, anonimizare GDPR Art. 17 și `AuditLog`.
**Ce a generat AI-ul**:
- `src/middleware.ts`, `src/lib/admin-guard.ts`, rute `/api/admin/**`, `src/lib/audit.ts`, `src/lib/notifications.ts`, `src/components/admin/*` (4 tab-uri) și `src/lib/admin.test.ts`.
**Ce a fost greșit / incomplet & cum a fost corectat**:
- Lipseau protecțiile la auto-demotare/auto-dezactivare admin și marcarea `NEPLASAT` cu notificare la retragerea ofertei; adăugate verificări explicite pe `userId === session.userId` și tranziție atomică în `NEPLASAT`.
**Validare**: `src/lib/admin.test.ts` (7 teste noi, 24 total în Vitest), `npx tsc --noEmit` și `npm run build`.
**Status final**: ✅ done

---

### S-008 | 2026-11-25 | Antigravity | Autor: Agent AI & David Vulcu
**Scop sesiune**: Audit securitate RBAC, prevenire IDOR și protecție producție Demo Login (`d6de99b`).
**Unealtă / Prompt**: Audit pe `src/app/api/**` și `src/app/actions/**` pentru proprietatea resurselor și dezactivare demo login pe Railway (`ADR-008`).
**Ce a generat AI-ul**:
- Verificări de proprietate în `src/app/actions/convention.ts` și `student.ts`, `isDemoLoginEnabled()`, `POST /api/auth/demo` (`403` în producție), ascundere UI demo în `auth-card.tsx` și `src/lib/security-rbac.test.ts`.
**Ce a fost greșit / incomplet & cum a fost corectat**:
- Acțiunile de convenție (`getConventionDetails`, `markConventionSignedByStudent`, `uploadSignedConventionScan`) și ștergerea preferințelor nu verificau suficient de strict titularul; restrânse la studentul proprietar, tutorele ofertei sau coordonator/admin.
**Validare**: `src/lib/security-rbac.test.ts` (7 teste automate pentru 403 Demo Login și IDOR).
**Status final**: ✅ done

---

### S-009 | 2026-11-26 | Gemini 3.8 Flash | Autor: Agent AI & David Vulcu
**Scop sesiune**: Audit Definition of Done (DoD): seed extins, test Gale-Shapley neplasați, preview PDF, anti-IDOR CV și filtru `Neplasați` (`5bb6c52`).
**Unealtă / Prompt**: Aliniere completă la criteriile DoD P14 pe `prisma/seed.ts`, `matching.test.ts`, `cv-auth.test.ts` și dashboard Coordonator.
**Ce a generat AI-ul**:
- Seed cu 3 firme (7 locuri) și 10 studenți `@ulbsibiu.ro`, test `TC-DOD-1` în `matching.test.ts`, `scripts/generate-pdf-preview.ts`, `src/lib/cv-auth.test.ts` și tab `Neplasați` în `PlacementsTable`.
**Ce a fost greșit / incomplet & cum a fost corectat**:
- `getCoordinatorDashboardData` afișa doar studenții cu plasament existent, ascunzând pe cei rămași fără loc; extins să interogheze toți studenții și să calculeze explicit lista `NEPLASAT`.
**Validare**: 52 de teste automate (`npm test`) și `npm run build` trecute cu 0 erori.
**Status final**: ✅ done

---

### S-010 | 2026-11-26 | Gemini 3.8 Flash | Autor: Agent AI & David Vulcu
**Scop sesiune**: Aliniere 1-la-1 a generatorului PDF cu șablonul oficial ULBS Licență 2026-2027 (`6dd7cf3`).
**Unealtă / Prompt**: Reproducere exactă a documentului `Template_Conventie...Licenta_2026-2027.docx` în `generate-convention-pdf.ts` și `template-html.ts`.
**Ce a generat AI-ul**:
- Cele 12 articole integrale, subsol oficial de semnături, Anexa 1 (Portofoliu), Anexa 2 (Tabel nominal) și câmpurile `regCom`, `bankAccount`, `bankName`, `legalRepresentative` în `CompanyProfile`.
**Ce a fost greșit / incomplet & cum a fost corectat**:
- Versiunea veche avea un antet gri propriu și îi lipseau câmpurile juridice/bancare ale firmei cerute de preambulul oficial; eliminat antetul gri, extins `prisma/schema.prisma` și sincronizat `template-html.ts`.
**Validare**: Regenerat `docs/images/sample-conventie.pdf` și `conventie-pdf-preview.png`, `npm test` (52 teste) și `npm run build`.
**Status final**: ✅ done

---

### S-011 | 2026-11-26 | Gemini 3.8 Flash | Autor: Agent AI & David Vulcu
**Scop sesiune**: Optimizare Google Lighthouse ≥ 90% (G-9), rafinare etichete UI în română și seed producție (`830dbb2`).
**Unealtă / Prompt**: Audit Lighthouse pe build-ul de producție, eliminare blocaje randare și izolare date demo în `prisma/seed.ts`.
**Ce a generat AI-ul**:
- Fonturi locale prin `next/font/google`, fundal WebP (`inginerie-sibiu-cyber.webp`, 65 KB), `next/dynamic` pe dashboard-uri în `src/app/page.tsx`, rapoarte în `docs/lighthouse-report.report.*` și etichete UI în română.
**Ce a fost greșit / incomplet & cum a fost corectat**:
- `@import`-ul Google Fonts bloca randarea, imaginea PNG avea 1.1 MB, iar `seed.ts` ar fi creat firme demo și în producție; înlocuit cu `next/font`, WebP și filtru `NODE_ENV === "production"` (`830dbb2`).
**Validare**: Scor **100%** Lighthouse (Performance, Accessibility, Best Practices, SEO), `npm test` (52 teste) și `npm run build`.
**Status final**: ✅ done

---

### S-012 | 2026-11-26 | Gemini 3.8 Flash | Autor: Agent AI & David Vulcu
**Scop sesiune**: Calibrare exactă pe 5 pagini a Convenției PDF și curățare landing page (`810ccc1`).
**Unealtă / Prompt**: Ajustare layout PDFKit / HTML preview la exact 5 pagini A4 și simplificare `src/app/page.tsx`.
**Ce a generat AI-ul**:
- Paginare fixă (3 pagini Convenție + Anexa 1 + Anexa 2), `formatCompanyAddress`, aliniere pe două coloane în ART. 7(1) și centrare verticală a formularului de login în `src/app/page.tsx`.
**Ce a fost greșit / incomplet & cum a fost corectat**:
- După coloanele din ART. 7(1), cursorul `doc.x` rămânea deplasat la dreapta pentru ART. 7(2)–12, iar prefixul `Str.` apărea duplicat; corectat prin reset `doc.x = leftMargin` și `formatCompanyAddress`.
**Validare**: `npm test` (52 teste) și `npm run build` cu 0 erori.
**Status final**: ✅ done

---

### S-013 | 2026-11-28 | Antigravity / Claude | Autor: Agent AI & David Vulcu
**Scop sesiune**: Configurare CI GitHub Actions, ESLint, Dependabot și fix securitate CV anti-IDOR (Issues #11, #13).
**Unealtă / Prompt**: Prompt pe repo pentru workflow CI (`.github/workflows/`), audit anti-IDOR pe endpoint-ul CV și izolare teste concurente.
**Ce a generat AI-ul**:
- Configurare GitHub Actions ESLint + Vitest + Next.js build (`4d78050`).
- Verificare anti-IDOR extinsă pe `GET /api/cv/[studentId]` și izolare date de test în `src/lib/privacy.test.ts` (`1c67a56`, `e849b36`).
- Mutare `prisma` în `dependencies` în `package.json` pentru startup-ul pe Railway (`17793c4`).
**Ce a fost greșit / incomplet & cum a fost corectat**:
- Inițial `privacy.test.ts` folosea emailuri statice care puteau intra în coliziune la rulare paralelă în CI; corectat prin prefixe unice per test (`e849b36`).
- `prisma` era doar în `devDependencies`, ceea ce bloca `prisma migrate deploy` la pornirea în producție pe Railway; mutat în `dependencies` (`17793c4`).
**Validare**: Validat prin `src/lib/cv-auth.test.ts`, `src/lib/privacy.test.ts` și pipeline-ul CI GitHub Actions.
**Status final**: ✅ done

---

### S-014 | 2026-11-28 | Antigravity | Autor: Agent AI & David Vulcu
**Scop sesiune**: Implementare și testare exhaustivă Twist P14 (realocare minimală, forțare manuală, istoric audit) + eliminare domeniu inexistent `@student.ulbsibiu.ro` (Issues #12, #8).
**Unealtă / Prompt**: Cerință pentru acoperirea completă a realocării minimale fără perturbarea plasamentelor `CONFIRMED` și curățarea validării domeniului studențesc.
**Ce a generat AI-ul**:
- `runMinimalReallocationAction` și `forceManualPlacement` în `src/app/actions/coordinator.ts`, plus 6 scenarii de test în `src/lib/twist-reallocation.test.ts` (`e77081c`).
- Eliminarea `@student.ulbsibiu.ro` din `isUlbsEmail` (`src/lib/auth.ts`) și UI, plus teste dedicate în `src/lib/auth-domain.test.ts` (`8a53522`).
**Ce a fost greșit / incomplet & cum a fost corectat**:
- Verificarea inițială accepta atât `@ulbsibiu.ro`, cât și `@student.ulbsibiu.ro` (domeniu care nu există în infrastructura ULBS); restrâns strict la `domain === "ulbsibiu.ro"` și verificat prin `auth-domain.test.ts`.
**Validare**: 6 scenarii în `src/lib/twist-reallocation.test.ts` și teste de domeniu în `src/lib/auth-domain.test.ts`.
**Status final**: ✅ done

---

### S-015 | 2026-11-29 | Antigravity | Autor: Agent AI & David Vulcu
**Scop sesiune**: Blocare atomică a rulării globale de matching, fereastră de timp și remediere race condition `P2003` în notificări (Issue #7).
**Unealtă / Prompt**: Implementare `MatchingStatus` (`IDLE`/`RUNNING`/`COMPLETED`), fereastră `matchingStartAt`/`matchingEndAt` și testare concurentă.
**Ce a generat AI-ul**:
- Extindere `SystemSettings` în `prisma/schema.prisma`, update condiționat atomic în `runMatchingAction` (`src/app/actions/coordinator.ts`) și suite de test în `src/lib/matching-lock.test.ts` (`920cccd`).
- Fix race condition `P2003` în `notifyCoordinators` din `src/lib/notifications.ts` (`054fb5c`).
**Ce a fost greșit / incomplet & cum a fost corectat**:
- La rularea paralelă a testelor, un coordonator creat de un alt fișier de test putea fi șters între `findMany` și `notification.create`, provocând eroarea Prisma `P2003` (foreign key constraint). Corectat prin `Promise.allSettled` și ignorarea explicită a codului `P2003` în `notifyCoordinators`.
**Validare**: Validat prin `src/lib/matching-lock.test.ts` și `ADR-010`.
**Status final**: ✅ done

---

### S-016 | 2026-11-29 | Antigravity | Autor: Agent AI & David Vulcu
**Scop sesiune**: Containerizare completă cu `Dockerfile` multi-stage și serviciu `app` în `docker-compose.yml` (Issue #14).
**Unealtă / Prompt**: Adăugare `Dockerfile` multi-stage (deps, builder, runner) și integrare în `docker-compose.yml` pentru pornire locală cu `docker compose up -d --build`.
**Ce a generat AI-ul**:
- `Dockerfile` (Node 20 bookworm-slim, 3 stages, `prisma migrate deploy && exec npx next start`) și serviciul `app` + volumul `app_storage` în `docker-compose.yml` (`94df8f5`).
**Ce a fost greșit / incomplet & cum a fost corectat**:
- `next build` necesită variabile dummy `DATABASE_URL` și `AUTH_SECRET` în etapa `builder` pentru colectarea datelor de rută fără DB activă; adăugate în `Dockerfile`.
**Validare**: Configurație Docker validată în `Dockerfile` și `docker-compose.yml`.
**Status final**: ✅ done

---

### S-017 | 2026-11-29 | Antigravity | Autor: David Vulcu
**Scop sesiune**: Revizuire și sincronizare artefacte de livrare P14 cu codul și commit-urile reale (Issue #10, `902ad49`).
**Unealtă / Prompt**: Audit al codului, rutelor API, testelor și istoricului Git pentru alinierea `SUBMISSION.md`, `README.md`, `INTERVIEW.md`, `API.md`, `CONTEXT.md` și `docs/agents/*`.
**Ce a generat AI-ul**:
- Documentație sincronizată 1-la-1 cu codul real, dovezi cu căi exacte și intervale de linii, contracte `C-01`..`C-15` și validare cu `ledger-lint.py`.
**Ce a fost greșit / incomplet & cum a fost corectat**:
- `README.md` conținea referințe vechi la conturi demo inexistente în `seed.ts` și o linie duplicată în tabelul de mediu; `ADR-006` menționa încă LibreOffice în loc de PDFKit nativ. Corectate și marcate transparent câmpurile ce necesitau completare manuală (`URL Railway`, notele din `INTERVIEW.md`).
**Validare**: `python3 docs/agents/tools/ledger-lint.py` (`PASSED`).
**Status final**: ✅ done

---

### S-018 | 2026-12-01 | Antigravity | Autor: Agent AI & David Vulcu
**Scop sesiune**: Întărire generator PDF convenție de practică (diacritice românești, tabele Anexa 1 pct. 12, împachetare producție Docker/Next.js, `25f315e`).
**Unealtă / Prompt**: Eliminare fallback silențios `Helvetica` / WinAnsi, normalizare `Ş/Ţ` -> `Ș/Ț` și includere fonturi `.ttf` în build-ul de producție.
**Ce a generat AI-ul**:
- `normalizeRomanianText` și `setupFonts` strict (cu eroare explicită dacă lipsesc `Roboto-*.ttf`) în `src/lib/pdf/generate-convention-pdf.ts`, copiere `fonts` & `assets` în `Dockerfile`, `outputFileTracingIncludes` în `next.config.ts` și teste unitare în `src/lib/conventions/convention.test.ts`.
**Ce a fost greșit / incomplet & cum a fost corectat**:
- Fallback-ul anterior către `Helvetica` corupea diacriticele (`ă, ș, ț`) fără eroare, iar `Dockerfile` nu copia `src/lib/conventions/fonts` și `assets` în stage-ul `runner`; remediate și acoperite cu teste unitare fără DB.
**Validare**: `npm run build` (`PASSED`), `npx vitest run src/lib/conventions/convention.test.ts` (3/3 teste unitare fără DB `PASSED`, 1 test DB `FAILED` fără PostgreSQL pornit).
**Status final**: ✅ done

---

### S-019 | 2026-12-02 | Gemini 3.8 Flash | Autor: David Vulcu
**Scop sesiune**: Simplificarea interfeței `/admin` prin eliminarea butonului duplicat de deconectare și curățarea tabelului din Jurnalul de Audit.
**Unealtă / Prompt**: `Gemini 3.8 Flash` — simplificarea interfeței `/admin` prin eliminarea butonului duplicat de deconectare și curățarea tabelului din Jurnalul de Audit (păstrarea doar a coloanelor `DATA & ORA`, `ACTOR` și `TIP ACȚIUNE`).
**Ce a generat AI-ul**:
- Eliminarea butonului `Deconectare` din header-ul paginii `/admin` (`src/components/admin/admin-header.tsx`) și restructurarea tabelului `AuditLog` din UI (`src/components/admin/audit-log-tab.tsx`).
**Ce a fost greșit / incomplet & cum a fost corectat**:
- Prima propunere eliminase doar blocul JSON expandabil (`Vezi detalii JSON`), păstrând coloana `ENTITATE AFECTATĂ`; am rafinat modificarea astfel încât tabelul să afișeze strict cele 3 coloane esențiale (`DATA & ORA`, `ACTOR`, `TIP ACȚIUNE`), menținând neschimbată persistarea completă a datelor de audit în backend/DB.
**Validare**: Verificare vizuală în interfață, rularea suitei de teste și a verificării TypeScript/build.
**Status final**: ✅ done

---

### S-020 | 2026-12-03 | Antigravity | Autor: David Vulcu
**Scop sesiune**: Remediere escaladare de privilegii la auto-înregistrarea publică (GitHub Issue #40).
**Unealtă / Prompt**: Implementare whitelist strict de roluri pe server (`registerAction`, `registerUser`), eliminare opțiune `COORDINATOR` și `<input type="hidden">` din `AuthCard`, plus teste automate și actualizare registru (`ADR-012`, `Q-007`).
**Ce a generat AI-ul**:
- Whitelist `ALLOWED_PUBLIC_REGISTRATION_ROLES` (`STUDENT`, `COMPANY_TUTOR`) și `isAllowedPublicRegistrationRole` în `src/lib/auth.ts`, validare server-side în `src/app/actions/auth.ts` (`registerAction`) și `src/lib/auth.ts` (`registerUser`).
- Restructurare selecție rol în `src/components/auth-card.tsx` (radio inputs doar pentru `STUDENT` și `COMPANY_TUTOR`).
- Teste automate pentru respingerea `ADMIN` și `COORDINATOR` în `src/lib/auth-domain.test.ts` și `src/lib/security-rbac.test.ts`.
**Ce a fost greșit / incomplet & cum a fost corectat**:
- Anterior, `registerAction` și `registerUser` acceptau orice `UserRole` trimis din formular (permițând `role=ADMIN` sau auto-înregistrare `COORDINATOR` fără OTP); blocat pe ambele straturi înainte de accesul la DB și acoperit prin teste unitare și de integrare.
**Validare**: `npm test`, `npm run lint`, `npm run build` și `python3 docs/agents/tools/ledger-lint.py`.
**Status final**: ✅ done


---

### S-021 | 2026-12-03 | Antigravity | Autor: David Vulcu
**Scop sesiune**: Aliniere `prisma/seed.ts` la datele reale din `INTERVIEW.md`, separare bootstrap producție și audit configurație Railway (GitHub Issue #43).
**Unealtă / Prompt**: Eliminare firme fictive din `seed.ts` (`Continental`, `Siemens`, `NTT DATA`), înlocuire cu `Graffino Software SRL`, `Asociația Hub Colaborativ (HubCo)` și `ifm Sibiu` în dev, păstrare bootstrap non-distructiv în producție, actualizare demo login & `SUBMISSION.md`.
**Ce a generat AI-ul**:
- Actualizare `prisma/seed.ts` (bootstrap non-distructiv în producție fără logare parole; firme din `INTERVIEW.md` în dev).
- Actualizare `src/app/actions/auth.ts`, `src/app/api/auth/demo/route.ts`, `src/components/auth-card.tsx` și `src/lib/auth-domain.test.ts` (înlocuire `continental-sibiu.com` cu `demo.graffino@dev.local` / `hr@partner-company.ro`).
- Actualizare `SUBMISSION.md` (tabel conturi live de confirmat), `docs/agents/DECISIONS.md` (`ADR-013`) și `docs/agents/OPEN-QUESTIONS.md` (`Q-010`).
**Ce a fost greșit / incomplet & cum a fost corectat**:
- `prisma/seed.ts` afișa parolele de seed în consolă inclusiv când `NODE_ENV === "production"` și folosea companii fictive în dev; restricționat logarea parolelor la non-producție și aliniat seed-ul dev cu `INTERVIEW.md`. Verificarea efectivă a conturilor pe Railway rămâne de confirmat în Incognito.
**Validare**: `npm test` (suite fără DB), `npm run lint`, `npm run build` și `python3 docs/agents/tools/ledger-lint.py`.
**Status final**: ✅ done


---

### S-022 | 2026-12-04 | Antigravity | Autor: David Vulcu
**Scop sesiune**: Remediere bug-uri de capacitate la realocarea minimală și eligibilitate la clasament parțial (GitHub Issue #42).
**Unealtă / Prompt**: Includere `PENDING_CONFIRMATION` alături de `CONFIRMED` la calculul capacității ocupate în `runMinimalReallocationAction` și `cancelPlacementByCompany`, gardă explicită `currentFilled < offer.capacity` pe `STUDENT_REFUSED`, helper `buildOfferStudentRanking` pentru clasamente parțiale, plus teste de regresie și actualizare registru (`ADR-014`, `Q-009`).
**Ce a generat AI-ul**:
- `buildOfferStudentRanking` și gardă `currentFilled < offer.capacity` în `src/lib/matching.ts`.
- Actualizare `runMinimalReallocationAction` (`src/app/actions/coordinator.ts`) și `cancelPlacementByCompany` (`src/app/actions/company.ts`) pentru calculul capacității (`CONFIRMED` + `PENDING_CONFIRMATION`) și clasament parțial.
- Teste noi în `src/lib/matching.test.ts` (scenariile 10–12) și `src/lib/twist-reallocation.test.ts` (scenariul 8).
- Actualizare `OPEN-QUESTIONS.md` (`Q-009`), `DECISIONS.md` (`ADR-014`), `CONTRACTS.md` (secțiunea 14.2) și `SUBMISSION.md`.
**Ce a fost greșit / incomplet & cum a fost corectat**:
- Atât `runMinimalReallocationAction`, cât și `cancelPlacementByCompany` ignorau plasamentele `PENDING_CONFIRMATION` la calculul locurilor ocupate, putând produce overbooking; în plus, aplicanții neordonați dintr-un clasament parțial erau respinși. Ambele au fost remediate unitar și acoperite cu teste de regresie.
**Validare**: `npx vitest run src/lib/matching.test.ts` (12/12 `PASSED`), `npm run lint` (`PASSED`), `npm run build` (`PASSED`) și `python3 docs/agents/tools/ledger-lint.py` (`PASSED`).
**Status final**: ✅ done


---

### S-023 | 2026-12-04 | Antigravity | Autor: David Vulcu
**Scop sesiune**: Completare cazuri lipsă în `matching.test.ts`, extragere helper confirmare în masă și comparație vizuală PDF în `README.md` (GitHub Issue #44).
**Unealtă / Prompt**: Adăugare scenarii pentru `preferences: []` și `studentRanking: []`, înlocuire test inline din `matching.test.ts:105` cu `applyBulkPlacementConfirmation`, regenerare `conventie-pdf-preview.png` + generare `conventie-original-preview.png` din `.docx`, tabel side-by-side în `README.md` și actualizare registru (`Q-011`, `ADR-015`).
**Ce a generat AI-ul**:
- `applyBulkPlacementConfirmation` în `src/lib/matching.ts`, integrat în `confirmAllPlacements` (`src/app/actions/coordinator.ts`).
- Actualizare scenariu 5 și adăugare scenariile `13` (`preferences: []`) și `14` (`studentRanking: []`) în `src/lib/matching.test.ts`.
- Actualizare `scripts/generate-pdf-preview.ts` (date Graffino din `INTERVIEW.md`), regenerare `docs/images/conventie-pdf-preview.png` și generare `docs/images/conventie-original-preview.png` cu `qlmanage`.
- Comparație vizuală alăturată în `README.md` și actualizare `OPEN-QUESTIONS.md`, `DECISIONS.md`, `SUBMISSION.md`.
**Ce a fost greșit / incomplet & cum a fost corectat**:
- Testul 5 din `matching.test.ts` verifica o funcție anonimă inline, nu codul real al aplicației, iar preview-ul PDF din `README.md` era vechi (cu `ţ` cu sedilă și fără original alăturat); ambele au fost corectate și verificate vizual.
**Validare**: `npx vitest run src/lib/matching.test.ts` (14/14 `PASSED`), `npm run lint` (`PASSED`), `npm run build` (`PASSED`), `python3 docs/agents/tools/ledger-lint.py` (`PASSED`).
**Status final**: ✅ done


---

### S-024 | 2026-12-04 | Antigravity | Autor: David Vulcu
**Scop sesiune**: Security hardening — security headers, OTP CSPRNG & rate limiting, expirare criptografică sesiune HMAC și protecție open redirect CV (GitHub Issue #41).
**Unealtă / Prompt**: Configurare `headers()` în `next.config.ts`, creare `src/lib/rate-limit.ts` și `src/lib/cv-url.ts`, actualizare `src/lib/auth.ts`, `src/app/actions/student.ts`, `src/app/api/cv/[studentId]/route.ts`, adăugare teste în `src/lib/security-hardening.test.ts` și actualizare registru (`Q-008`, `ADR-016`, `CONTRACTS.md`).
**Ce a generat AI-ul**:
- `headers()` în `next.config.ts` (`X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`).
- `src/lib/rate-limit.ts` (fereastră 15 min, max 5 încercări, cleanup automat, `resetRateLimit`) integrat în `loginUser` și `verifyEmailCode`.
- `generateOtpCode` cu `crypto.randomInt`, `signSessionUserId` / `verifySessionCookie` cu `exp` semnat HMAC în `src/lib/auth.ts`.
- `validateExternalCvUrl` în `src/lib/cv-url.ts`, aplicat în `saveCvLink` și `GET /api/cv/[studentId]`.
- Suită unitară `src/lib/security-hardening.test.ts` + reset rate limit în `beforeEach` în `email-verification.test.ts` și `security-rbac.test.ts`.
**Ce a fost greșit / incomplet & cum a fost corectat**:
- Anterior, `resendVerificationCode` și `registerStudent` foloseau `Math.random()`, token-ul de sesiune HMAC nu avea `exp` în payload, iar link-ul extern de CV permitea `http://` și `localhost`; toate au fost remediate cu validare strictă și acoperite prin teste unitare dedicate.
**Validare**: `npx vitest run src/lib/auth-domain.test.ts src/lib/security-hardening.test.ts src/lib/matching.test.ts`, `npm run lint`, `npm run build` și `python3 docs/agents/tools/ledger-lint.py`.
**Status final**: ✅ done


---

### S-025 | 2026-12-04 | Antigravity | Autor: David Vulcu
**Scop sesiune**: Conformitate GDPR obligatorie, grupare & validare săptămânală `WorkLog` și clarificare `ACADEMIC_SCORE` (GitHub Issue #45).
**Unealtă / Prompt**: Impunere `gdprConsent === true` (`assertStudentGdprConsent`), creare `src/lib/work-log.ts` (`groupWorkLogsByWeek`, `parseWeekKeyRange`), acțiune `validateWeeklyWorkLogsAction` + UI săptămânal în `WorkLogValidator`, dezactivare `ACADEMIC_SCORE` în `SettingsTab` + `assertSupportedTieBreakerRule` în `settings.ts`, teste în `src/lib/compliance-weekly.test.ts` și actualizare registru (`Q-012`, `ADR-017`, `CONTRACTS.md`).
**Ce a generat AI-ul**:
- `assertStudentGdprConsent` (`src/lib/gdpr.ts`) integrat în `updateStudentProfile`, `addStudentPreference` și `ProfileEditor`, plus `gdprConsent: true` în `prisma/seed.ts`.
- `src/lib/work-log.ts`, `validateWeeklyWorkLogsAction` (`src/app/actions/work-log.ts`) și UI săptămânal cu buton „Validează săptămâna” în `src/components/company/work-log-validator.tsx`.
- `assertSupportedTieBreakerRule` (`src/lib/settings.ts`), dezactivare `ACADEMIC_SCORE` în `src/components/admin/settings-tab.tsx` și actualizare `src/lib/admin.test.ts`.
- Suită unitară `src/lib/compliance-weekly.test.ts`.
**Ce a fost greșit / incomplet & cum a fost corectat**:
- Anterior, `gdprConsent` era opțional, pontajele se validau doar individual fără total săptămânal, iar `ACADEMIC_SCORE` era selectabil fără a avea câmp de medie în DB; toate cele 3 au fost aliniate și acoperite cu teste automate.
**Validare**: `npx vitest run src/lib/compliance-weekly.test.ts src/lib/auth-domain.test.ts src/lib/security-hardening.test.ts src/lib/matching.test.ts`, `npm run lint`, `npm run build` și `python3 docs/agents/tools/ledger-lint.py`.
**Status final**: ✅ done
