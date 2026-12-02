# INTERVIEW.md — Note de Descoperire & Validare cu Stakeholderii (P14)

Acest document centralizează cerințele reale colectate de la stakeholderii proiectului **P14 — Portal de Practică ULBS** (cadrul didactic coordonator și cele 3 organizații/companii partenere reale: **ifm**, **Graffino**, **HubCo**), corelate cu implementarea din repository și cu capturile de ecran din [`docs/evidence/`](docs/evidence/).

---

## 1. Stakeholder 1: Cadrul Didactic Coordonator (Facultatea de Inginerie ULBS)

- **Persoană de contact**: **Alexandru Dorobanțiu** (`Alex Dorobanțiu`)
- **Canal & Ora capturii**: Email (13:54) — [`docs/evidence/email-coordonator-ulbs.jpeg`](docs/evidence/email-coordonator-ulbs.jpeg)

### Informații și cerințe reale colectate din email
1. **Modele oficiale de documente**:
   - Referință oficială transmisă: `https://inginerie.ulbsibiu.ro/practica/`
   - Șablonul convenției din repo: [`docs/templates/Template_Conventie-pentru-efectuarea-stagiului-de-practica-Licenta_2026-2027.docx`](docs/templates/Template_Conventie-pentru-efectuarea-stagiului-de-practica-Licenta_2026-2027.docx)
   - Implementat în [`src/lib/pdf/generate-convention-pdf.ts`](src/lib/pdf/generate-convention-pdf.ts) (5 pagini A4, fonturi Roboto UTF-8, siglă ULBS).
2. **Caietul de practică (jurnalul de activitate)**:
   - Cerință explicită din email: *„Ar trebui inregistrat zilnic in caietul de practica ce faci.”*
   - Implementat prin `WorkLog` ([`prisma/schema.prisma`](prisma/schema.prisma#L333-L347)) și `createWorkLog` ([`src/app/actions/work-log.ts`](src/app/actions/work-log.ts#L12-L91)) cu validare de către tutore (`validateWorkLog`, `rejectWorkLog`).
3. **Evaluarea finală și colocviul de practică**:
   - Cerință explicită din email: *„Evaluarea se va face pe baza notei pe care o primesti de la îndrumătorul de practică - cea pe care o vei primi în fișa de evaluare. Colocviul de practică e doar să primim documentele de practică care cuprind caietul de practică și fișa de evaluare, și verificăm ca e semnata fișa de evaluare de către îndrumătorul de practică, si transcriem nota.”*
   - Implementat prin `FinalEvaluation` ([`prisma/schema.prisma`](prisma/schema.prisma#L366-L377)), [`src/app/actions/evaluation.ts`](src/app/actions/evaluation.ts) și fluxul de semnare/încărcare scan al convenției în [`src/app/actions/convention.ts`](src/app/actions/convention.ts).
4. **Controlul rundei de matching și excepțiile umane**:
   - Rularea globală Gale-Shapley este protejată prin fereastră de timp și blocare atomică (`IDLE` → `RUNNING` → `COMPLETED`) în [`src/app/actions/coordinator.ts`](src/app/actions/coordinator.ts#L31-L100), iar excepțiile se rezolvă prin `runMinimalReallocationAction` și `forceManualPlacement` fără perturbarea plasamentelor `CONFIRMED`.

### 1.2. Ștefan (Responsabil practică — Facultatea de Inginerie, ULBS)
- **Persoană de contact**: **Ștefan** (Responsabil practică — Facultatea de Inginerie, ULBS)
- **Dată**: 2 decembrie 2026
- **Canal & Dovadă vizuală**: Email — [`docs/evidence/email_coordonator.png`](docs/evidence/email_coordonator.png)

#### Fluxul oficial de practică confirmat
- **Sursa documentelor oficiale**: `https://inginerie.ulbsibiu.ro/practica/`
1. **Pasul 1 — Convenția de practică**: Completarea convenției de practică de către student și semnarea ei de către responsabilul de practică și persoanele responsabile din facultate.
2. **Pasul 2 — Efectuarea practicii**: Efectuarea practicii propriu-zise, modelată în aplicație prin jurnalul de ore `WorkLog` validat săptămânal de tutore ([`prisma/schema.prisma`](prisma/schema.prisma#L333-L347), [`src/app/actions/work-log.ts`](src/app/actions/work-log.ts#L12-L91)).
3. **Pasul 3 — Colocviul de practică**: Prezentarea la colocviul de practică (anunțat pe Google Classroom dedicat, de obicei în ultima zi de practică) cu caietul de practică și fișa de evaluare semnată de tutorele din firmă (`FinalEvaluation` — [`prisma/schema.prisma`](prisma/schema.prisma#L366-L377), [`src/app/actions/evaluation.ts`](src/app/actions/evaluation.ts)).
4. **Pasul 4 — Trecerea notei finale în UMS**: Trecerea notei finale în UMS, facilitată în aplicație de dashboard-ul coordonatorului și exportul CSV centralizat (`getCoordinatorDashboardData`, `exportPlacementsCsv` în [`src/app/actions/coordinator.ts`](src/app/actions/coordinator.ts#L615-L940)).

---

## 2. Stakeholder 2: Organizații și Companii Partenere Reale (`ifm`, `Graffino`, `HubCo`)

### 2.1. ifm (ifm Sibiu)
- **Persoană de contact**: **Daniela Doca** (`Doca, Daniela`, către David Vulcu și Dorin)
- **Dată & Oră**: Joi, 26 noiembrie 2026, 11:53
- **Dovezi vizuale**: [`docs/evidence/email-ifm-part1.png`](docs/evidence/email-ifm-part1.png) și [`docs/evidence/email-ifm-part2.png`](docs/evidence/email-ifm-part2.png)
- **Cerințe și observații reale extrase din răspunsul la cele 4 întrebări**:
  1. **Competențe și tehnologii apreciate**:
     - Soft skills prioritare: interes autentic pentru domeniu, seriozitate, responsabilitate, dorință de a învăța, abilități de comunicare/colaborare și implicare activă; proiectele universitare sau personale reprezintă un avantaj.
     - Exemple tehnice pe departamente: limba engleză și Microsoft Office (toate departamentele); desen tehnic (Industrializare, Mentenanță, Dezvoltare); programare C/C++, C#, Python, SQL (Dezvoltare, Industrializare Software); mecanică și electrică (Mentenanță, Industrializare); electronică (Dezvoltare, Calitate, Producție, Industrializare). Nu se așteaptă cunoștințe avansate, ci bazele teoretice din facultate.
  2. **Capacitate (locuri de practică)**:
     - În medie aproximativ **20 de locuri de practică pe an**; la nivelul unui departament, de regulă **1–3 studenți simultan**.
  3. **Departajare aplicanți și proces de selecție**:
     - Selecția se bazează pe compatibilitatea profilului cu departamentul, analiza CV-ului, cunoștințele relevante, motivație, proiecte personale/extracurriculare/portofoliu tehnic.
     - Etape: (1) analiza și validarea candidaturilor/CV-urilor; (2) discuție telefonică preliminară; (3) interviu individual cu reprezentantul de recrutare.
  4. **Coordonare și evaluare finală**:
     - Studentul este coordonat de un mentor/specialist din echipă împreună cu managerul departamentului; pe parcurs sunt urmărite obiectivele, implicarea și contribuția; evaluarea finală se bazează pe activitățile/sarcinile îndeplinite, feedback-ul mentorului, spiritul de inițiativă, proactivitate și gradul de atingere a obiectivelor.

### 2.2. Graffino (`Graffino Software SRL`)
- **Persoană de contact**: **Zeno Popovici** (`zeno@graffino.com`, COO & Managing Partner)
- **Dată & Oră**: Marți, 24 noiembrie 2026, 19:37 (răspuns la solicitarea trimisă de David Vulcu la 15:22, subiect: *„Date firme pentru proiectul Portal Practică ULBS”*)
- **Dovadă vizuală**: [`docs/evidence/email-graffino.png`](docs/evidence/email-graffino.png)
- **Date reale de identificare și ofertă furnizate**:
  - **Denumire oficială**: `Graffino Software SRL`
  - **CUI**: `35753397`
  - **Sediu**: `Calea Dumbrăvii nr. 71, et. 1, birou 4, Sibiu, 550324`
  - **Reprezentant legal**: `Popovici Zeno, Managing Partner`
  - **Tutore de practică**: `Popovici Zeno, COO, zeno@graffino.com, +40 744 684 804`
  - **Poziție ofertă**: `Web Developer (stagiu de practică)`
  - **Locuri disponibile**: `2`
  - **Competențe urmărite**: `JavaScript, HTML, CSS, PHP (Laravel), Git`

### 2.3. HubCo (`Asociația Hub Colaborativ`)
- **Persoană de contact**: **Vlad** (conversație WhatsApp)
- **Dată & Oră**: Marți, 15:15–15:40 (conversație anterioară duminică, 25 octombrie)
- **Dovadă vizuală**: [`docs/evidence/conversatie-hubco.png`](docs/evidence/conversatie-hubco.png)
- **Date reale de identificare și ofertă furnizate**:
  - **Denumire oficială**: `Asociatia Hub Colaborativ` (HubCo)
  - **CIF/CUI**: `52323357`
  - **Adresă sediu**: `Calea Șurii Mici, nr FN, Bl R2, Sibiu Sibiu`
  - **Ofertă de practică reală**: `Maker în 4 Pași`

### Trasabilitate în aplicație pentru cerințele companiilor
- **Privacy Gate GDPR**: Companiile văd profilul anonimizat și scorul de compatibilitate, iar accesul la CV-ul PDF și telefonul studentului este permis exclusiv după aplicare/plasament ([`src/lib/privacy.ts`](src/lib/privacy.ts), [`src/app/api/cv/[studentId]/route.ts`](src/app/api/cv/%5BstudentId%5D/route.ts)).
- **Interviuri & Ierarhizare**: Propunere sloturi de interviu (`createInterviewSlot`), ierarhizare aplicanți (`CompanyApplicantRank`), validare pontaj (`WorkLog`) și evaluare finală (`FinalEvaluation`).

---

## 3. Stakeholder 3: Studenți (Facultatea de Inginerie ULBS)

- **Autentificare instituțională strictă**: Înregistrare exclusiv cu adresă `@ulbsibiu.ro` și verificare OTP prin cod de 6 cifre (subdomeniul inexistent `@student.ulbsibiu.ro` a fost eliminat în commit-ul `8a53522` — [`src/lib/auth.ts`](src/lib/auth.ts#L71-L76), [`src/lib/auth-domain.test.ts`](src/lib/auth-domain.test.ts)).
- **Flux student implementat**: Încărcare CV PDF privat, selecție competențe și preferințe ordonate (`StudentPreference`), rezervare slot interviu (`bookInterviewSlot`), vizualizare status plasament / refuz (`refusePlacement`), descărcare și semnare convenție PDF, completare jurnal zilnic (`createWorkLog`).
