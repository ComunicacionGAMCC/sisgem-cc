import assert from "node:assert/strict";
import test from "node:test";
import { assertRouteTransition, availableRouteActions, routeBelongsInTray, routeDeadlineLabel, validRouteDeadline } from "../lib/route-workflow";

test("a forwarded document remains consultable without becoming an assignment to the originating unit", () => {
  for (const state of ["derivado", "recibido", "en_proceso", "observado", "finalizado", "archivado"]) {
    const forwarded = { state, assignedToCurrentUnit: false };
    assert.equal(routeBelongsInTray(forwarded, "historial"), true);
    assert.equal(routeBelongsInTray(forwarded, "recibir"), false);
    assert.equal(routeBelongsInTray(forwarded, "derivar"), false);
  }
  assert.equal(routeBelongsInTray({ state: "derivado", assignedToCurrentUnit: true }, "recibir"), true);
  assert.equal(routeBelongsInTray({ state: "en_proceso", assignedToCurrentUnit: true }, "derivar"), true);
  assert.equal(routeBelongsInTray({ state: "finalizado", assignedToCurrentUnit: true }, "derivar"), false);
});

test("a delivery must be received before any work or closure", () => {
  for (const action of ["derive", "act", "observe", "deadline", "close", "archive", "reopen"]) {
    assert.throws(() => assertRouteTransition("derivado", action), /recepción/);
  }
  assert.doesNotThrow(() => assertRouteTransition("derivado", "receive"));
  assert.throws(() => assertRouteTransition("en_proceso", "receive"));
});

test("closure, archive and reopening follow the document lifecycle", () => {
  for (const state of ["recibido", "en_proceso", "observado"]) {
    assert.doesNotThrow(() => assertRouteTransition(state, "close"));
    assert.throws(() => assertRouteTransition(state, "archive"));
    assert.throws(() => assertRouteTransition(state, "reopen"));
  }
  assert.doesNotThrow(() => assertRouteTransition("finalizado", "archive"));
  assert.doesNotThrow(() => assertRouteTransition("archivado", "reopen"));
  for (const state of ["finalizado", "archivado"]) {
    for (const action of ["act", "derive", "observe", "deadline", "close"]) {
      assert.throws(() => assertRouteTransition(state, action));
    }
  }
});

test("the first UI action is available for the user's actual permission", () => {
  const closeOnly = (permission: string) => permission === "sigem.routes.close";
  assert.equal(availableRouteActions("en_proceso", closeOnly)[0].value, "close");
  assert.deepEqual(availableRouteActions("derivado", closeOnly), []);
  assert.deepEqual(availableRouteActions("en_proceso", () => false), []);
});

test("deadline validation rejects nonexistent calendar dates", () => {
  for (const date of ["2026-02-29", "2026-02-31", "2026-13-01", "2026-00-10", "2026-1-01", ""]) assert.equal(validRouteDeadline(date), false);
  for (const date of ["2028-02-29", "2026-12-31"]) assert.equal(validRouteDeadline(date), true);
});

test("deadlines use municipal calendar days at the midnight boundary", () => {
  const deadline = new Date("2026-12-08T23:59:59-04:00");
  assert.equal(routeDeadlineLabel(deadline, "en_proceso", new Date("2026-12-08T09:00:00-04:00")), "Vence hoy");
  assert.equal(routeDeadlineLabel(deadline, "en_proceso", new Date("2026-12-09T00:01:00-04:00")), "Vencido hace 1 día");
  assert.equal(routeDeadlineLabel(deadline, "en_proceso", new Date("2026-12-07T23:59:00-04:00")), "1 día restante");
  assert.equal(routeDeadlineLabel(deadline, "archivado"), "Expediente archivado");
});
