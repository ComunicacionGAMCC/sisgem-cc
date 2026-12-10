import assert from "node:assert/strict";
import test from "node:test";
import { MUNICIPAL_ADDRESSEE, normalizeRouteRegistration } from "../lib/route-registration";
import { trackingHash } from "../db/route-tracking";

test("all requests use the same fields without telephone, budget certification or process categories", () => {
  for (const asunto of ["Solicitud de pago", "Devolución de viáticos", "Fondo en avance", "Inicio de contratación", "Solicitud de dirigente"]) {
    assert.deepEqual(normalizeRouteRegistration({ remitente: " Comunicación ", consignatario: " Alcaldía ", asunto, tipo: "solicitud_externa", purpose: "pago", reference: "", public: true }), { remitente: "Comunicación", consignatario: MUNICIPAL_ADDRESSEE, asunto, prioridad: "normal", requestingUnitId: undefined, parentRouteCode: undefined });
  }
});
test("registration validates the requesting unit and required fields", () => {
  assert.throws(() => normalizeRouteRegistration({ remitente: "Comunicación", consignatario: "Alcaldía" }));
  assert.throws(() => normalizeRouteRegistration({ remitente: "Comunicación", consignatario: "Alcaldía", asunto: "Solicitud", requestingUnitId: "texto libre" }));
  const value = normalizeRouteRegistration({ remitente: "Comunicación", consignatario: "Alcaldía", asunto: "Solicitud", parentRouteCode: " hr-2026-00001 " });
  assert.equal(value.parentRouteCode, "HR-2026-00001");
});
test("consultation codes tolerate case differences without storing the code itself", () => {
  const code = "SEG-0123456789ABCDEF0123456789ABCDEF";
  assert.equal(trackingHash(code), trackingHash("  " + code.toLowerCase() + "  "));
  assert.notEqual(trackingHash(code), code);
  assert.notEqual(trackingHash(code), trackingHash(code + "1"));
});
