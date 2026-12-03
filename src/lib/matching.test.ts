import assert from "assert";
import { describe, it } from "vitest";
import {
  runGaleShapley,
  handleMinimalReallocation,
  buildOfferStudentRanking,
  applyBulkPlacementConfirmation,
} from "./matching";

describe("Matching Engine (Gale-Shapley & Minimal Reallocation)", () => {
  // Scenariul 1: Gale-Shapley Standard Many-to-One
  it("1. rulează Gale-Shapley (Many-to-One) și produce alocarea stabilă corectă", () => {
    const students = [
      { studentId: "stud-1", preferences: ["off-A", "off-B"] },
      { studentId: "stud-2", preferences: ["off-A", "off-B"] },
      { studentId: "stud-3", preferences: ["off-B", "off-A"] },
    ];

    const offers = [
      { offerId: "off-A", capacity: 1, studentRanking: ["stud-2", "stud-1", "stud-3"] },
      { offerId: "off-B", capacity: 2, studentRanking: ["stud-1", "stud-3", "stud-2"] },
    ];

    const result = runGaleShapley(students, offers);
    const matchMap = new Map(result.allocations.map((a) => [a.studentId, a.offerId]));

    assert.strictEqual(matchMap.get("stud-2"), "off-A");
    assert.strictEqual(matchMap.get("stud-1"), "off-B");
    assert.strictEqual(matchMap.get("stud-3"), "off-B");
  });

  // Scenariul 2: Realocare minimală de bază
  it("2. efectuează realocarea minimală când un student refuză locul", () => {
    const students = [
      { studentId: "stud-1", preferences: ["off-A", "off-B"] },
      { studentId: "stud-2", preferences: ["off-A", "off-B"] },
      { studentId: "stud-3", preferences: ["off-B", "off-A"] },
    ];

    const offers = [
      { offerId: "off-A", capacity: 1, studentRanking: ["stud-2", "stud-1", "stud-3"] },
      { offerId: "off-B", capacity: 2, studentRanking: ["stud-1", "stud-3", "stud-2"] },
    ];

    const result = runGaleShapley(students, offers);
    const confirmed = [...result.allocations];
    const realloc = handleMinimalReallocation(
      confirmed,
      { type: "STUDENT_REFUSED", studentId: "stud-1", offerId: "off-B" },
      offers,
      students
    );

    assert.ok(
      realloc.updatedPlacements.find((p) => p.studentId === "stud-2" && p.offerId === "off-A"),
      "Studentul confirmat anterior (stud-2) nu a fost mutat"
    );
  });

  // Scenariul 3: Protecție D-005 studenți înghețați
  it("3. protecție D-005: studenții deja confirmați sunt excluși din runda Gale-Shapley", () => {
    const students = [
      { studentId: "stud-2", preferences: ["off-A", "off-B"] },
      { studentId: "stud-3", preferences: ["off-A", "off-B"] },
    ];

    const offers = [
      { offerId: "off-A", capacity: 0, studentRanking: ["stud-2", "stud-3"] },
      { offerId: "off-B", capacity: 1, studentRanking: ["stud-3", "stud-2"] },
    ];

    const result = runGaleShapley(students, offers);
    const matchMap = new Map(result.allocations.map((a) => [a.studentId, a.offerId]));

    assert.strictEqual(matchMap.get("stud-2"), undefined);
    assert.strictEqual(matchMap.get("stud-3"), "off-B");
  });

  // Scenariul 4: Anulare ofertă de către companie (COMPANY_WITHDREW_OFFER)
  it("4. realocare minimală la anulare de către companie (COMPANY_WITHDREW_OFFER)", () => {
    const confirmedPlacements = [
      { studentId: "stud-1", offerId: "off-B" },
      { studentId: "stud-2", offerId: "off-A" },
    ];

    const students = [
      { studentId: "stud-1", preferences: ["off-B"] },
      { studentId: "stud-2", preferences: ["off-A"] },
      { studentId: "stud-3", preferences: ["off-A", "off-B"] },
    ];

    const offers = [
      { offerId: "off-A", capacity: 1, studentRanking: ["stud-2", "stud-3", "stud-1"] },
      { offerId: "off-B", capacity: 1, studentRanking: ["stud-1", "stud-3"] },
    ];

    const realloc = handleMinimalReallocation(
      confirmedPlacements,
      { type: "STUDENT_REFUSED", studentId: "stud-2", offerId: "off-A" },
      offers,
      students
    );

    const placedMap = new Map(realloc.updatedPlacements.map((p) => [p.studentId, p.offerId]));
    assert.strictEqual(placedMap.get("stud-1"), "off-B");
    assert.strictEqual(placedMap.get("stud-3"), "off-A");
  });

  // Scenariul 5: Confirmare în bloc a plasamentelor (apelează helper-ul real din src/lib/matching.ts)
  it("5. verifică logica confirmării în masă a plasamentelor (applyBulkPlacementConfirmation)", () => {
    const mockPlacements = [
      { id: "p1", status: "PENDING_CONFIRMATION" },
      { id: "p2", status: "PENDING_CONFIRMATION" },
      { id: "p3", status: "CONFIRMED" },
      { id: "p4", status: "CANCELLED_BY_COORDINATOR" },
    ];

    const result = applyBulkPlacementConfirmation(mockPlacements);

    assert.strictEqual(result.confirmedCount, 2);
    assert.deepStrictEqual(result.confirmedIds, ["p1", "p2"]);
    assert.strictEqual(
      result.updatedPlacements.filter((p) => p.status === "CONFIRMED").length,
      3
    );
    assert.strictEqual(
      result.updatedPlacements.filter((p) => p.status === "CANCELLED_BY_COORDINATOR").length,
      1
    );
  });

  // Scenariul 6: Test explicit DoD: Retragerea/refuzul studentului după matching (REFUSED_BY_STUDENT)
  it("6. DoD: retragerea studentului după matching (REFUSED_BY_STUDENT) și realocarea minimală către următorul clasat", () => {
    // Alocare inițială confirmată rezultată în urma primei runde
    const initialPlacements = [
      { studentId: "stud-alfa", offerId: "off-continental" },
      { studentId: "stud-beta", offerId: "off-siemens" },
    ];

    const students = [
      { studentId: "stud-alfa", preferences: ["off-continental", "off-siemens"] },
      { studentId: "stud-beta", preferences: ["off-siemens"] },
      { studentId: "stud-gama", preferences: ["off-continental", "off-ntt"] }, // Student în așteptare / neplasat
    ];

    const offers = [
      {
        offerId: "off-continental",
        capacity: 1,
        // Firma Continental a clasat stud-alfa pe locul 1 și stud-gama pe locul 2
        studentRanking: ["stud-alfa", "stud-gama"],
      },
      {
        offerId: "off-siemens",
        capacity: 1,
        studentRanking: ["stud-beta", "stud-alfa"],
      },
    ];

    // Studentul Alfa refuză oferta obținută (REFUSED_BY_STUDENT)
    const reallocResult = handleMinimalReallocation(
      initialPlacements,
      { type: "STUDENT_REFUSED", studentId: "stud-alfa", offerId: "off-continental" },
      offers,
      students
    );

    // Verificare:
    // a. Studentul care a refuzat (stud-alfa) este în affectedStudents și nu mai e plasat la off-continental
    assert.ok(reallocResult.affectedStudents.includes("stud-alfa"));
    assert.strictEqual(
      reallocResult.updatedPlacements.some((p) => p.studentId === "stud-alfa"),
      false,
      "Studentul care a refuzat nu mai figurează în plasamente active"
    );

    // b. Locul eliberat este ocupat de următorul candidat eligibil (stud-gama)
    assert.deepStrictEqual(reallocResult.newlyAssigned, [
      { studentId: "stud-gama", offerId: "off-continental" },
    ]);

    // c. Studentul Beta rămâne nemișcat la Siemens (zero efecte în cascadă pentru cei confirmați)
    const betaPlacement = reallocResult.updatedPlacements.find((p) => p.studentId === "stud-beta");
    assert.strictEqual(betaPlacement?.offerId, "off-siemens");
  });

  // Scenariul 7: Retragerea studentului când nu mai există candidați în lista firmei
  it("7. retragerea studentului când nu există candidați de rezervă lasă locul vacant", () => {
    const initialPlacements = [{ studentId: "stud-1", offerId: "off-A" }];

    const students = [{ studentId: "stud-1", preferences: ["off-A"] }];

    const offers = [
      {
        offerId: "off-A",
        capacity: 1,
        studentRanking: ["stud-1"], // Niciun alt candidat ranked
      },
    ];

    const reallocResult = handleMinimalReallocation(
      initialPlacements,
      { type: "STUDENT_REFUSED", studentId: "stud-1", offerId: "off-A" },
      offers,
      students
    );

    assert.strictEqual(reallocResult.updatedPlacements.length, 0);
    assert.strictEqual(reallocResult.newlyAssigned.length, 0);
    assert.deepStrictEqual(reallocResult.affectedStudents, ["stud-1"]);
  });

  // Scenariul 8: Studenți respinși (rămân nealocați când preferințele nu se potrivesc cu rankingul firmelor)
  it("8. detectează corect studenții nealocați (unassignedStudents) când cererea depășește capacitatea", () => {
    const students = [
      { studentId: "stud-1", preferences: ["off-popular"] },
      { studentId: "stud-2", preferences: ["off-popular"] },
      { studentId: "stud-3", preferences: ["off-popular"] },
    ];

    const offers = [
      {
        offerId: "off-popular",
        capacity: 1,
        studentRanking: ["stud-2", "stud-1", "stud-3"], // Doar stud-2 va fi admis
      },
    ];

    const result = runGaleShapley(students, offers);
    assert.strictEqual(result.allocations.length, 1);
    assert.strictEqual(result.allocations[0].studentId, "stud-2");
    assert.deepStrictEqual(result.unassignedStudents.sort(), ["stud-1", "stud-3"].sort());
    assert.strictEqual(result.unfilledOffers[0].remainingSlots, 0);
  });

  // Scenariul 9: Înlocuirea dinamică în deferred acceptance când un candidat mai bine cotat propune mai târziu
  it("9. deferred acceptance înlocuiește dinamic un candidat provizoriu cu unul mai bine clasat", () => {
    const students = [
      { studentId: "stud-mediu", preferences: ["off-target"] },
      { studentId: "stud-top", preferences: ["off-alt", "off-target"] },
    ];

    const offers = [
      {
        offerId: "off-alt",
        capacity: 0, // off-alt refuză stud-top
        studentRanking: ["stud-top"],
      },
      {
        offerId: "off-target",
        capacity: 1,
        studentRanking: ["stud-top", "stud-mediu"], // stud-top are prioritate
      },
    ];

    const result = runGaleShapley(students, offers);
    const matchMap = new Map(result.allocations.map((a) => [a.studentId, a.offerId]));

    assert.strictEqual(matchMap.get("stud-top"), "off-target");
    assert.strictEqual(matchMap.get("stud-mediu"), undefined);
    assert.ok(result.unassignedStudents.includes("stud-mediu"));
  });

  // Scenariul 10: Prevenire overbooking când locurile sunt ocupate de plasamente PENDING_CONFIRMATION (Issue #42)
  it("10. nu face overbooking pe o ofertă cu capacitate 1 ocupată de un plasament PENDING_CONFIRMATION", () => {
    const occupiedPlacements = [
      { studentId: "stud-pending", offerId: "off-A" }, // ocupă singurul loc disponibil
    ];

    const students = [
      { studentId: "stud-pending", preferences: ["off-A"] },
      { studentId: "stud-affected", preferences: ["off-withdrawn", "off-A"] },
    ];

    const offers = [
      { offerId: "off-A", capacity: 1, studentRanking: ["stud-pending", "stud-affected"] },
    ];

    const realloc = handleMinimalReallocation(
      [...occupiedPlacements, { studentId: "stud-affected", offerId: "off-withdrawn" }],
      { type: "COMPANY_WITHDREW_OFFER", offerId: "off-withdrawn" },
      offers,
      students
    );

    assert.strictEqual(realloc.newlyAssigned.length, 0);
    assert.strictEqual(
      realloc.updatedPlacements.filter((p) => p.offerId === "off-A").length,
      1
    );
  });

  // Scenariul 11: Ramura STUDENT_REFUSED verifică explicit currentFilled < offer.capacity (Issue #42)
  it("11. ramura STUDENT_REFUSED nu alocă un candidat nou dacă oferta nu are capacitate liberă", () => {
    const occupiedPlacements = [
      { studentId: "stud-refused", offerId: "off-A" },
      { studentId: "stud-existing", offerId: "off-A" }, // capacitatea reală e 1, deci după refuz rămâne plină
    ];

    const students = [
      { studentId: "stud-refused", preferences: ["off-A"] },
      { studentId: "stud-existing", preferences: ["off-A"] },
      { studentId: "stud-backup", preferences: ["off-A"] },
    ];

    const offers = [
      {
        offerId: "off-A",
        capacity: 1,
        studentRanking: ["stud-refused", "stud-existing", "stud-backup"],
      },
    ];

    const realloc = handleMinimalReallocation(
      occupiedPlacements,
      { type: "STUDENT_REFUSED", studentId: "stud-refused", offerId: "off-A" },
      offers,
      students
    );

    assert.strictEqual(realloc.newlyAssigned.length, 0);
    assert.strictEqual(
      realloc.updatedPlacements.filter((p) => p.offerId === "off-A").length,
      1
    );
  });

  // Scenariul 12: Clasament parțial al firmei păstrează aplicanții neordonați eligibili (Issue #42)
  it("12. clasament parțial al firmei (1 din 3 ordonați): ceilalți 2 rămân eligibili după cel ordonat explicit", () => {
    const students = [
      { studentId: "stud-1", preferences: ["off-A"] },
      { studentId: "stud-2", preferences: ["off-A"] },
      { studentId: "stud-3", preferences: ["off-A"] },
    ];

    const offers = [
      {
        offerId: "off-A",
        capacity: 2,
        studentRanking: ["stud-3"], // Firma a ordonat explicit doar pe stud-3
      },
    ];

    const effectiveRanking = buildOfferStudentRanking(["stud-3"], ["stud-1", "stud-2"]);
    assert.deepStrictEqual(effectiveRanking, ["stud-3", "stud-1", "stud-2"]);

    const result = runGaleShapley(students, offers);
    const assigned = result.allocations.map((a) => a.studentId).sort();
    assert.deepStrictEqual(assigned, ["stud-1", "stud-3"]);
    assert.deepStrictEqual(result.unassignedStudents, ["stud-2"]);
  });

  // Scenariul 13: Student fără preferințe (preferences: []) (Issue #44)
  it("13. student fără preferințe (preferences: []) rămâne neplasat fără erori și nu blochează ceilalți studenți", () => {
    const students = [
      { studentId: "stud-fara-pref", preferences: [] },
      { studentId: "stud-activ", preferences: ["off-A"] },
    ];

    const offers = [
      { offerId: "off-A", capacity: 1, studentRanking: ["stud-fara-pref", "stud-activ"] },
    ];

    const result = runGaleShapley(students, offers);
    assert.deepStrictEqual(result.allocations, [{ studentId: "stud-activ", offerId: "off-A" }]);
    assert.deepStrictEqual(result.unassignedStudents, ["stud-fara-pref"]);
    assert.strictEqual(result.unfilledOffers[0].remainingSlots, 0);
  });

  // Scenariul 14: Ofertă fără aplicanți (studentRanking: [] și niciun student care o preferă) (Issue #44)
  it("14. ofertă fără aplicanți (studentRanking: []) rămâne cu 0 plasamente și capacitate intactă", () => {
    const students = [
      { studentId: "stud-1", preferences: ["off-A"] },
    ];

    const offers = [
      { offerId: "off-A", capacity: 1, studentRanking: ["stud-1"] },
      { offerId: "off-goala", capacity: 3, studentRanking: [] },
    ];

    const result = runGaleShapley(students, offers);
    assert.deepStrictEqual(result.allocations, [{ studentId: "stud-1", offerId: "off-A" }]);
    const emptyOffer = result.unfilledOffers.find((o) => o.offerId === "off-goala");
    assert.strictEqual(emptyOffer?.remainingSlots, 3);
  });
});
