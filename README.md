# P14 - Portal de Practică: Matching Studenți - Firme

Platformă universitară dedicată gestionării stagiilor de practică pentru **Facultatea de Inginerie ULBS**: publicare oferte de către companii, înregistrare profiluri studenți cu CV privat și competențe, matching stabil cu capacități limitate bazat pe algoritmul **Gale-Shapley**, gestionarea excepțiilor prin **realocare minimală** fără afectarea plasamentelor confirmate, programare interviuri, generare convenție de practică în format PDF (PDFKit) și jurnal de pontaj ore validat de tutore.

---

## 👥 Actori și Flux Complet

Platforma gestionează 4 roluri (`UserRole` în [`prisma/schema.prisma`](prisma/schema.prisma#L10-L15)):

1. **`STUDENT`** (înregistrare exclusiv `@ulbsibiu.ro` + verificare OTP 6 cifre):
   - Completează profilul academic, competențele (din catalogul de 41 tag-uri ULBS sau custom) și încarcă CV-ul PDF în stocare privată (`storage/cvs/`).
   - Explorează ofertele ordonate după scorul de compatibilitate, își construiește lista ordonată de preferințe (`StudentPreference`), rezervă sloturi de interviu (`InterviewSlot`).
   - După matching, vizualizează statusul plasamentului (inclusiv opțiunea de refuz), descarcă/semnează convenția PDF și completează jurnalul de activitate (`WorkLog`).
2. **`COMPANY_TUTOR`** (Companie / Tutore):
   - Publică oferte cu tag-uri obligatorii/opționale, număr de locuri și perioadă; propune sloturi de interviu.
   - Evaluează și ierarhizează aplicanții (`CompanyApplicantRank`). **Privacy Gate**: CV-ul și telefonul studentului sunt accesibile doar dacă studentul a aplicat/fost plasat la companie.
   - Validează pontajele (`VALIDATED_TUTOR` / `REJECTED`) și completează fișa de evaluare finală (`FinalEvaluation`).
3. **`COORDINATOR`** (Coordonator Academic):
   - Rulează o singură dată matching-ul global Gale-Shapley în fereastra de timp configurată (`runMatchingAction`, blocare atomică).
   - Confirmă plasamentele (`PENDING_CONFIRMATION` → `CONFIRMED`), rezolvă excepțiile prin **Realocare Minimală** (`runMinimalReallocationAction`) sau **Forțare Manuală** (`forceManualPlacement`), aprobă convențiile și exportă CSV (fără date personale de contact).
4. **`ADMIN`** (Administrator Sistem):
   - Aprobă/respinge companii, retrage oferte (Twist P14 → studenții trec în `NEPLASAT` cu notificare către coordonatori), gestionează utilizatori/roluri, configurează `SystemSettings` (`requiredHours`, `tieBreakerRule`, fereastra de matching), execută anonimizarea GDPR Art. 17 și inspectează `AuditLog`.

---

## 🏗️ Arhitectura Sistemului

```mermaid
flowchart LR
    Browser["Browser (Student / Firmă / Coordonator / Admin)"] --> NextApp["Next.js 15 App Router + React 19\n(Server Actions & API Routes)"]
    NextApp --> Auth["Auth HMAC-SHA256 + RBAC\n(@ulbsibiu.ro OTP + Privacy Gate)"]
    NextApp --> Matching["Motor Gale-Shapley &\nRealocare Minimală"]
    NextApp --> PDFKit["Generator PDFKit Nativ\n(Convenție ULBS 5 pagini A4)"]
    NextApp --> Prisma["Prisma ORM 6"]
    Prisma --> PG["PostgreSQL 16\n(17 modele relaționale)"]
    PDFKit --> Storage["Volum Persistent /storage\n(CV-uri private & Convenții PDF)"]
    NextApp --> Mailer["Brevo HTTP API / SMTP\n(Fallback consolă local)"]
    Docker["Docker Compose / Railway\n(Dockerfile multi-stage)"] -. găzduiește .-> NextApp
    Docker -. găzduiește .-> PG
```

---

## 🚀 Stivă Tehnologică

Conform deciziilor de arhitectură documentate în [DECISIONS.md](docs/agents/DECISIONS.md) (**ADR-001**..**ADR-011**):

- **Framework**: [Next.js 15 (App Router)](https://nextjs.org/) cu **React 19** și **TypeScript**
- **Bază de date**: **PostgreSQL 16** (containerizată cu Docker Compose)
- **ORM & Migrations**: [Prisma ORM 6](https://www.prisma.io/) (`@prisma/client` + `prisma`)
- **Generare PDF**: [PDFKit](https://pdfkit.org/) nativ Node.js cu fonturi `Roboto` UTF-8
- **Styling**: [Tailwind CSS](https://tailwindcss.com/) & [Lucide Icons](https://lucide.dev/)
- **Infrastructură locală**: [Docker Compose](https://docs.docker.com/compose/) (`Dockerfile` multi-stage)
- **Deploy Producție**: [Railway](https://railway.app/) (Next.js Node.js runtime + PostgreSQL + Railway Volume)

---

## 🗄️ Schema Bazei de Date (17 modele relaționale)

Definită în [prisma/schema.prisma](prisma/schema.prisma) și detaliată în [CONTRACTS.md](docs/agents/CONTRACTS.md):

1. **`User` (`users`)**: Autentificare, verificare obligatorie email studenți (`@ulbsibiu.ro`) prin cod OTP din 6 cifre și roluri (`STUDENT`, `COMPANY_TUTOR`, `COORDINATOR`, `ADMIN`).
2. **`StudentProfile` (`student_profiles`)**: Date academice (facultate, an, grupă), CV URL, competențe, disponibilitate.
3. **`CompanyProfile` (`company_profiles`)**: Informații companie, CUI/CIF, descriere, persoană de contact.
4. **`InternshipOffer` (`internship_offers`)**: Oferte de practică cu număr total de locuri, competențe cerute, perioadă și tutore.
5. **`StudentPreference` (`student_preferences`)**: Liste ordonate de preferințe ale studenților pentru oferte (rank 1, 2, ...).
6. **`CompanyApplicantRank` (`company_applicant_ranks`)**: Evaluarea și ordonarea candidaților de către companie.
7. **`Placement` (`placements`)**: Rezultatul stabil al algoritmului de matching (maxim 1 loc per student).
8. **`InternshipConvention` (`internship_conventions`)**: Convenții generate automat în format PDF cu date precompletate și flux de semnare.
9. **`WorkLog` (`work_logs`)**: Jurnal / pontaj săptămânal al orelor de practică, validat de tutorele din companie.
10. **`InterviewSlot` (`interview_slots`)**: Sloturi orare propuse de firmă și rezervate de studenți pentru interviuri.
11. **`FinalEvaluation` (`final_evaluations`)**: Fișă de evaluare finală completată de tutore la încheierea stagiului.
12. **`Tag` (`tags`)**: Catalog de etichete/competențe utilizate pentru filtrare și potrivire.
13. **`StudentTag` (`student_tags`)**: Tabel de legătură (M:N) între profilurile studenților și etichete.
14. **`OfferTag` (`offer_tags`)**: Tabel de legătură (M:N) între ofertele de practică și etichetele cerute.
15. **`Notification` (`notifications`)**: Notificări interne generate la actualizări de status (matching, convenții, pontaje).
16. **`AuditLog` (`audit_logs`)**: Jurnal de audit pentru acțiunile critice din sistem (rulare matching, validări, modificări de rol).
17. **`SystemSetting` (`system_settings`)**: Parametri și configurări globale ale platformei (ferestre de aplicare, termene limită).

---

## 📄 Verificare Vizuală — Convenția de Practică (PDF)

Generatorul nativ Node.js bazat pe `pdfkit` produce documentul oficial al Convenției-cadru ULBS (format A4, fundal alb curat, margini standard și suport complet pentru diacritice UTF-8 cu fonturi Roboto). Formatul și textul sunt 100% conforme cuvânt cu cuvânt cu șablonul oficial al Facultății de Inginerie (`Template_Conventie-pentru-efectuarea-stagiului-de-practica-Licenta_2026-2027.docx`):
- **Antet oficial cu Logo ULBS**: sigla oficială grafică a Universității „Lucian Blaga” din Sibiu, textul instituțional al Ministerului Educației și Facultății de Inginerie, împreună cu dunga de separare oficială preluate direct din antetul șablonului universitar.
- **Preambul complet**: datele Facultății de Inginerie și ale partenerului de practică (sediu, Registrul Comerțului, cod fiscal, cont bancar IBAN, reprezentant legal) și temeiul legal (Legea nr. 258/2007 și Ordinul 3955/2008).
- **Toate cele 12 Articole integrale**: Obiectul stagiului (Art. 1), Statutul studenților (Art. 2), Durata și calendarul 90h/6h/zi (Art. 3), Obligațiile practicantului (Art. 4), Obligațiile partenerului (Art. 5), Obligațiile facultății (Art. 6), Tabelul cu cele două coloane pentru tutori și datele cadrului didactic supervizor (Art. 7), Evaluarea prin 4 credite ECTS (Art. 8), Raportul și caietul săptămânal de practică (Art. 9), Normele SSM și protecția socială Legea 346/2002 (Art. 10), Cele 6 clauze de confidențialitate (Art. 11) și Prevederile finale (Art. 12).
- **Bloc oficial de semnături**: Decan Prof.univ.dr.ing. Maria VINȚAN și Director / Partener de practică.
- **ANEXA 1 (Portofoliu de practică)**: începe pe pagină nouă, cuprinde punctele 1–13, tabelul detaliat cu cele 4 categorii de competențe (cognitive, explicare/interpretare, instrumental-aplicative, atitudinale), tabelul nominal de evaluare și semnăturile oficiale.
- **ANEXA 2 (Tabel nominal)**: începe pe pagină nouă, antet dedicat pentru anul universitar 2026-2027, tabelul cu 5 coloane (Nume student, Grupa, Semnătură student, Cadru didactic coordonator, Semnătură cadru didactic coordonator) și blocul Decan / Director.

> **Notă tehnică (Diacritice UTF-8, Tabele & Producție):**
> - *Problema identificată*: coruperea diacriticelor românești (`ă, ș, ț, Ă, Ș, Ț`) poate apărea dacă generatorul face fallback silențios către fonturile standard PDF (`Helvetica` / WinAnsi) atunci când fonturile TrueType nu sunt disponibile, respectiv dacă textul conține caractere NFD sau cu sedilă (`Ş/ş/Ţ/ţ`) în loc de virgulă dedesubt (`Ș/ș/Ț/ț`).
> - *Soluția implementată*: în `src/lib/pdf/generate-convention-pdf.ts` a fost eliminat fallback-ul pe fonturi standard (impunând `Roboto-Regular.ttf` și `Roboto-Bold.ttf`), a fost introdus helper-ul `normalizeRomanianText` (normalizare NFC + conversie `Ş/ş/Ţ/ţ` -> `Ș/ș/Ț/ț`) aplicat atât la măsurare (`heightOfString` / `widthOfString`), cât și la randare (`text`), iar `drawTable` (Anexa 1, pct. 12) calculează dinamic înălțimea rândurilor și inserează pagină nouă înainte de depășirea marginii inferioare. Pentru rularea în producție (Docker / Railway), `Dockerfile` și `next.config.ts` (`outputFileTracingIncludes`) includ explicit `src/lib/conventions/fonts/` și `src/lib/conventions/assets/`.
> - *Testare*: testele unitare fără DB din `src/lib/conventions/convention.test.ts` validează normalizarea și generarea buffer-ului PDF; rularea completă a suitei de integrare (`npm test`) necesită pornirea instanței locale PostgreSQL (`npm run db:up`).

### Comparație vizuală alăturată: Original (`.docx` ULBS) vs. Generat automat (PDF aplicație)

| Original (`.docx` ULBS) | Generat automat (PDF aplicație) |
|:---:|:---:|
| ![Șablon original ULBS DOCX](docs/images/conventie-original-preview.png) | ![Convenție generată automat PDF](docs/images/conventie-pdf-preview.png) |

*Notă de fidelitate*: PDF-ul generat dinamic păstrează identic structura antetului (sigla ULBS + linia de separare), preambulul, toate cele 12 articole, Anexa 1 și Anexa 2 din șablonul oficial `.docx`, populând câmpurile din baza de date și randând corect diacriticele românești cu virgulă dedesubt (`ș`, `ț`, `ă`, `â`, `î`) prin fonturile TrueType `Roboto`.

### Câmpuri extra adăugate în schema DB pentru conformitate 1:1 cu formularul real ULBS

Pentru ca PDF-ul generat (`src/lib/pdf/generate-convention-pdf.ts`) să reflecte exact câmpurile din formularul oficial al Facultății de Inginerie (`Template_Conventie-pentru-efectuarea-stagiului-de-practica-Licenta_2026-2027.docx`), au fost adăugate în [`prisma/schema.prisma`](prisma/schema.prisma) următoarele câmpuri dedicate:

| Model Prisma | Câmpuri adăugate din formularul real | Rol în Convenția PDF ULBS |
|---|---|---|
| `CompanyProfile` | `regCom`, `bankAccount`, `bankName`, `legalRepresentative` | Preambul Partener de Practică (nr. Reg. Comerțului, cont IBAN, bancă, reprezentant legal) și blocul de semnături |
| `StudentProfile` | `faculty`, `specialization`, `studyYear`, `group` | Identificarea academică a practicantului în Preambul, Art. 1 și tabelul nominal din **ANEXA 2** |
| `InternshipOffer` | `startDate`, `endDate`, `tutorName`, `tutorEmail`, `tutorPhone` | Durata/calendarul stagiului (Art. 3) și coloana tutorelui desemnat de partener (Art. 7) |
| `InternshipConvention` | `conventionNumber`, `prefilledData`, `generatedPdfUrl`, `signedPdfUrl` | Număr unic de înregistrare, snapshot JSON precompletat, stocare PDF generat și scan semnat |

---

## ⚡ Performanță, Accesibilitate & SEO (Audit Google Lighthouse — Cerința G-9)

Platforma atinge scoruri maxime la auditul Google Lighthouse rulat pe bundle-ul optimizat de producție (`http://localhost:3000`), respectând cu strictețe cerința **G-9 (scor ≥ 90%)**:

| Categorie | Scor Obținut | Cerință Minimă | Stare |
|---|:---:|:---:|:---:|
| 🟢 **Performance** | **100%** | ≥ 90% | ✅ Conform |
| 🟢 **Accessibility** | **100%** | ≥ 90% | ✅ Conform |
| 🟢 **Best Practices** | **100%** | ≥ 90% | ✅ Conform |
| 🟢 **SEO** | **100%** | ≥ 90% | ✅ Conform |

Optimizările tehnice cheie implementate:
- **Zero render-blocking fonts**: Integrarea fonturilor instituționale `Plus_Jakarta_Sans` și `JetBrains_Mono` direct prin `next/font/google` cu `display: swap`, eliminând cererile externe blocante de rețea.
- **Optimizare imagine background**: Compresia imaginii blueprint Cyber-Engineering în format modern WebP (`65 KB` în loc de `1.1 MB`, reducere de 94%).
- **Code splitting & dynamic imports**: Izolarea modulelor grele de dashboard prin `next/dynamic`, reducând semnificativ TBT (Total Blocking Time) și timpul de execuție pe main thread la vizitarea paginii principale.
- **Sematică HTML & contrast**: Structură accesibilă conform WCAG 2.1 AA, taguri meta complete pentru indexare SEO și contrast optimizat pentru paleta Cyber Dark.

> Rapoartele detaliate JSON și HTML generate prin Lighthouse CLI sunt salvate în directorul [`docs/`](docs/) (`docs/lighthouse-report.report.html` și `docs/lighthouse-report.report.json`).

---

## 📋 Cerințe Preliminare

Asigurați-vă că aveți instalate pe sistem:
- **Node.js** >= 20.x (recomandat v22+)
- **npm** >= 10.x
- **Docker** și **Docker Compose**

---

## 🛠️ Pornire Locală în 5 Minute (cu Docker Compose)

### Varianta A: Pornire completă în Docker (recomandată)

```bash
cp .env.example .env
docker compose up -d --build
```

Comanda pornește PostgreSQL 16 (`postgres` pe portul `5432`) și aplicația Next.js (`app` pe portul `3000`, rulând automat `npx prisma migrate deploy && exec npx next start` conform [`Dockerfile`](Dockerfile)).

Pentru popularea bazei de date cu datele demo din [`prisma/seed.ts`](prisma/seed.ts):

```bash
npm run db:seed
```

> **Conturi create de `npm run db:seed` (când `NEXT_PUBLIC_ENABLE_DEMO_LOGIN="true"`):**
> - **Administrator**: `admin@ulbsibiu.ro` (Parolă: `AdminULBS2026!`)
> - **Coordonator**: `coordonator.practica@ulbsibiu.ro` (Parolă: `CoordULBS2026!`)
> - **Companii** (`DemoCompany2026!`): Continental Automotive Sibiu (`recruitment@continental-sibiu.com`), Siemens Industry Software Sibiu (`careers@siemens-sibiu.ro`), NTT DATA Romania - Sibiu Hub (`hr.sibiu@nttdata.ro`)
> - **Studenți** (`DemoStudent2026!`): 10 studenți `@ulbsibiu.ro` (ex: `alexandru.radu@ulbsibiu.ro`, `elena.marinescu@ulbsibiu.ro`, `andrei.popa@ulbsibiu.ro` etc.)

### Varianta B: Dezvoltare locală (DB în Docker + `npm run dev`)

```bash
cp .env.example .env
docker compose up -d postgres
npm install
npx prisma db push
npm run db:seed
npm run dev
```

Aplicația va fi accesibilă la **[http://localhost:3000](http://localhost:3000)**.

---

## ⚙️ Variabile de Mediu (sincronizate 1-la-1 cu `.env.example`)

| Variabilă | Valoare implicită (`.env.example`) | Rol / Notă producție (Railway) |
|---|---|---|
| `POSTGRES_USER` | `postgres` | Utilizator PostgreSQL pentru containerul Docker local |
| `POSTGRES_PASSWORD` | `postgrespassword` | Parolă PostgreSQL pentru containerul Docker local |
| `POSTGRES_DB` | `web2_lab` | Numele bazei de date PostgreSQL locale |
| `POSTGRES_PORT` | `5432` | Portul expus de serviciul `postgres` |
| `DATABASE_URL` | `postgresql://postgres:postgrespassword@localhost:5432/web2_lab?schema=public` | String conexiune Prisma ORM (în Railway: `${{Postgres.DATABASE_URL}}`) |
| `NEXT_PUBLIC_APP_URL` | `http://localhost:3000` | URL de bază pentru linkuri și redirecționări (în Railway: `https://${{RAILWAY_PUBLIC_DOMAIN}}`) |
| `NEXT_PUBLIC_ENABLE_DEMO_LOGIN` | `true` | Activează/dezactivează selectorul demo (`false` obligatoriu în producție) |
| `STORAGE_PATH` | `./storage` | Director stocare CV-uri și convenții PDF (`"/storage"` pe Railway Volume, `"/app/storage"` în Docker) |
| `ADMIN_SEED_PASSWORD` | `AdminULBS2026!` | Parolă inițială pentru `admin@ulbsibiu.ro` la `npm run db:seed` |
| `COORDINATOR_SEED_PASSWORD` | `CoordULBS2026!` | Parolă inițială pentru `coordonator.practica@ulbsibiu.ro` la `npm run db:seed` |
| `BREVO_API_KEY` | `""` | Cheie API Brevo pentru trimitere prioritară emailuri OTP prin HTTPS (port 443) |
| `BREVO_SENDER_EMAIL` | `"no-reply@ulbsibiu.ro"` | Adresa expeditorului pentru Brevo API (fallback `SMTP_USER`) |
| `BREVO_SENDER_NAME` | `"Portal Practică ULBS"` | Numele expeditorului afișat în emailurile Brevo / SMTP |
| `SMTP_HOST` | `""` | Host SMTP fallback (dacă nici `BREVO_API_KEY`, nici `SMTP_HOST` nu sunt setate, codul apare în consolă) |
| `SMTP_PORT` | `587` | Port SMTP fallback (`587` TLS sau `465` SSL) |
| `SMTP_USER` | `""` | Utilizator autentificare SMTP fallback |
| `SMTP_PASS` | `""` | Parolă / API key SMTP fallback |
| `SMTP_FROM` | `"\"Portal Practică ULBS\" <no-reply@ulbsibiu.ro>"` | Adresa expeditorului pentru fallback-ul SMTP |
| `AUTH_SECRET` | `cheie-secreta-locala-de-dezvoltare-ulbs-2026` | Cheie secretă pentru semnarea HMAC-SHA256 a cookie-urilor de sesiune |

---

## ☁️ Ghid de Configurare și Deploy pe Railway

Platforma poate fi publicată facil pe [Railway](https://railway.app/) urmând pașii:

### 1. Creare Proiect și Bază de Date PostgreSQL
1. Accesați dashboard-ul Railway și creați un proiect nou (**New Project**).
2. Adăugați serviciul **PostgreSQL** (*Database -> Add PostgreSQL*).
3. Railway va aloca automat o variabilă de mediu `${{Postgres.DATABASE_URL}}`.

### 2. Adăugare Serviciu Web (Aplicația Next.js)
1. Conectați repository-ul GitHub sau creați un serviciu gol și trimiteți codul prin Railway CLI.
2. Railway va detecta automat proiectul Next.js și va folosi `npm run build` urmat de `npm run start`.

### 3. Atașare Persistent Volume (Stocare Fișiere)
Convențiile PDF generate și CV-urile încărcate necesită persistență între redeploy-uri:
1. În setările serviciului web, navigați la secțiunea **Volumes**.
2. Adăugați un volum persistent nou:
   - **Mount Path**: `/storage`
3. În secțiunea **Variables**, setați variabila:
   ```env
   STORAGE_PATH="/storage"
   ```

### 4. Configurare Variabile de Mediu pe Railway
În fila **Variables** a serviciului web Next.js, adăugați următoarele chei:

| Variabilă | Valoare Recomandată / Notă |
|---|---|
| `DATABASE_URL` | `${{Postgres.DATABASE_URL}}` (referință dinamică la serviciul Postgres) |
| `NEXT_PUBLIC_APP_URL` | `https://${{RAILWAY_PUBLIC_DOMAIN}}` (sau domeniul dvs. personalizat) |
| `NEXT_PUBLIC_ENABLE_DEMO_LOGIN` | `"false"` (*obligatoriu în producție pentru a dezactiva accesul rapid demo*) |
| `STORAGE_PATH` | `"/storage"` (directorul unde este montat volumul Railway) |
| `ADMIN_SEED_PASSWORD` | O parolă complexă dedicată contului de administrator în producție |
| `COORDINATOR_SEED_PASSWORD` | O parolă complexă dedicată contului de coordonator în producție |
| `BREVO_API_KEY` | Cheia API Brevo (**recomandată pe Railway**, folosește portul HTTPS `443` neblocat) |
| `BREVO_SENDER_EMAIL` | Adresa expeditorului validată în Brevo (ex: `no-reply@ulbsibiu.ro`) |
| `BREVO_SENDER_NAME` | Numele expeditorului (implicit `"Portal Practică ULBS"`) |
| `SMTP_HOST` | *(Opțional, fallback)* Host-ul serverului SMTP dacă nu se folosește Brevo API |
| `SMTP_PORT` | *(Opțional, fallback)* Portul SMTP (ex: `587` TLS sau `465` SSL) |
| `SMTP_USER` | *(Opțional, fallback)* Utilizatorul de autentificare SMTP |
| `SMTP_PASS` | *(Opțional, fallback)* Parola sau API Key-ul pentru SMTP |
| `SMTP_FROM` | *(Opțional, fallback)* Adresa expeditorului (ex: `"Portal Practica ULBS" <no-reply@ulbsibiu.ro>`) |
| `AUTH_SECRET` | Cheie secretă complexă pentru semnarea cookie-urilor de sesiune |

### 5. Inițializarea Bazei de Date în Producție
După primul deployment reușit:
1. Deschideți terminalul serviciului din Railway Dashboard (*Deployments -> View Logs / Exec Terminal*) sau rulați local prin Railway CLI:
   ```bash
   railway run npx prisma db push
   railway run npm run db:seed
   ```
2. Deoarece `NEXT_PUBLIC_ENABLE_DEMO_LOGIN="false"`, comanda `db:seed` va genera exclusiv conturile administrative securizate (`admin@ulbsibiu.ro` și `coordonator.practica@ulbsibiu.ro`), fără înregistrări fictive de test.

---

## 🔍 Prisma Studio (Interfață vizuală pentru Baza de Date)

Pentru a vizualiza și gestiona înregistrările din baza de date în dezvoltare locală:

```bash
npm run db:studio
```

Aceasta va deschide Prisma Studio la adresa `http://localhost:5555`.

---

## 📦 Scripturi NPM Disponibile

| Script | Descriere |
|---|---|
| `npm run dev` | Pornește serverul Next.js în mod dezvoltare (port 3000) |
| `npm run build` | Compilează aplicația pentru producție |
| `npm run start` | Pornește serverul compilat în producție |
| `npm run lint` | Validează codul sursă cu ESLint |
| `npm run test` | Rulează suita de teste automate cu Vitest |
| `npm run db:up` | Pornește containerul PostgreSQL în fundal prin Docker Compose |
| `npm run db:down` | Oprește containerul PostgreSQL |
| `npm run db:status` | Afișează starea containerelor Docker |
| `npm run db:push` | Sincronizează schema Prisma direct în baza de date PostgreSQL |
| `npm run db:seed` | Populează baza de date cu date inițiale / demo |
| `npm run db:migrate` | Creează și aplică o migrație Prisma nouă |
| `npm run db:generate` | Generează clientul TypeScript `@prisma/client` |
| `npm run db:studio` | Pornește interfața grafică Prisma Studio pe portul 5555 |

---

## 📁 Structura Proiectului

```text
InternshipPortal_WebApp/
├── AGENTS.md                  # Regulile de lucru pentru agenți AI
├── docker-compose.yml         # Serviciul PostgreSQL pentru mediul de dezvoltare
├── docs/
│   ├── brief.md               # Cerințele oficiale de proiect (P14)
│   └── agents/
│       ├── CONTRACTS.md       # Modele de date, entități și diagrame ERD
│       ├── DECISIONS.md       # Registru ADR (ADR-001 Stivă aprobată)
│       ├── OPEN-QUESTIONS.md  # Întrebări deschise și clarificări viitoare
│       └── PATTERNS.md        # Șabloane de cod și bune practici
├── prisma/
│   ├── schema.prisma          # Schema completă a bazei de date 
│   └── seed.ts                # Script de populare (conturi universitare + opțional demo)
├── src/
│   ├── app/
│   │   ├── actions/           # Server Actions (auth, student, company, coordinator, gdpr, convention)
│   │   ├── admin/             # Panoul de administrare universitar și conformitate GDPR
│   │   ├── api/               # Rute API protejate (conventions/download, cv/download, gdpr/anonymize)
│   │   ├── globals.css        # Stiluri Tailwind CSS
│   │   ├── layout.tsx         # Root layout Next.js
│   │   ├── not-found.tsx      # Pagină de eroare 404 personalizată
│   │   └── page.tsx           # Pagină principală și dashboard-uri dinamice pe roluri
│   ├── components/            # Componente React organizate pe roluri
│   │   ├── admin/             # Tab-uri administrare, audit log, setări, utilizatori GDPR
│   │   ├── company/           # Gestionare oferte, interviuri, ierarhizare candidați
│   │   ├── coordinator/       # Panou coordonator, execuție algoritm Gale-Shapley, export CSV
│   │   └── student/           # Gestionare profil, încărcare CV, selecție preferințe, convenție
│   ├── lib/                   # Module de logică de business și utilitare
│   │   ├── conventions/       # Generare și șablonare convenții de practică PDF
│   │   ├── matching.ts        # Implementare algoritm Gale-Shapley cu cote de capacitate
│   │   ├── gdpr.ts            # Mecanism anonimizare și descărcare date conform GDPR Art. 17
│   │   ├── storage.ts         # Manager stocare fișiere pe disc / volum persistent
│   │   ├── auth.ts            # Sesiune utilizator securizată pe cookies HTTP-only
│   │   └── prisma.ts          # Singleton Prisma Client pentru Next.js
│   └── middleware.ts          # Middleware securitate și rutare protejată
├── storage/                   # Director local pentru stocare fișiere (CV-uri, PDF-uri)
├── .env                       # Variabile de mediu locale
├── .env.example               # Șablon variabile de mediu (local & Railway)
├── package.json               # Dependențe și scripturi npm
├── tsconfig.json              # Configurare compilator TypeScript
└── README.md                  # Documentație completă a proiectului
```

---

## 🧭 Stadiu Implementare & Limitări Cunoscute

### Ce este implementat și verificat în cod
- **Flux complet pe 4 roluri** (`STUDENT`, `COMPANY_TUTOR`, `COORDINATOR`, `ADMIN`) cu autentificare HMAC-SHA256, verificare `@ulbsibiu.ro` prin OTP 6 cifre și protecție anti-IDOR / Privacy Gate.
- **Matching stabil Gale-Shapley + Twist P14**: blocare atomică (`IDLE`/`RUNNING`/`COMPLETED`) și fereastră de timp în `SystemSettings`, realocare minimală (`handleMinimalReallocation`) și forțare manuală (`forceManualPlacement`) fără perturbarea plasamentelor `CONFIRMED`.
- **Convenții PDF native cu PDFKit**: document oficial pe 5 pagini A4 conform șablonului Facultății de Inginerie ULBS 2026-2027, diacritice UTF-8, flux de semnare și upload scan.
- **Jurnal de activitate (`WorkLog`) & Evaluare finală (`FinalEvaluation`)**, dashboard coordonator cu export CSV și panou admin cu `AuditLog` și anonimizare GDPR Art. 17.
- **Containerizare Docker multi-stage** (`Dockerfile` + `docker-compose.yml`) și pipeline CI GitHub Actions.

### Limitări cunoscute
- **Execuția testelor de integrare necesită PostgreSQL activ**: 11 din cele 13 fișiere de test Vitest accesează baza de date via Prisma (`DATABASE_URL`); fără o instanță PostgreSQL pornită pe `localhost:5432`, doar testele unitare pure (fără DB) trec.
- **Email OTP în modul local**: dacă nici `BREVO_API_KEY`, nici `SMTP_HOST` nu sunt configurate, codurile OTP sunt afișate ca fallback în consola serverului (`[MAILER FALLBACK]`), nefiind trimise prin email real.
- **Parteneri reali vs. seed local**: [`prisma/seed.ts`](prisma/seed.ts) populează date demo pentru dezvoltare locală, în timp ce datele și cerințele reale colectate de la cele 3 organizații partenere (**ifm**, **Graffino**, **HubCo**) și de la responsabilii de practică ULBS sunt documentate în [`INTERVIEW.md`](INTERVIEW.md) și [`docs/evidence/`](docs/evidence/) (inclusiv [`docs/evidence/email-coordonator-ulbs.jpeg`](docs/evidence/email-coordonator-ulbs.jpeg) și [`docs/evidence/email_coordonator.png`](docs/evidence/email_coordonator.png)).
- **Mediu live Railway**: https://internshipportalwebapp-production.up.railway.app/ (detalii complete în [`SUBMISSION.md`](SUBMISSION.md)).
