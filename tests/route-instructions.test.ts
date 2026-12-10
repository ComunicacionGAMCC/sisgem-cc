import assert from "node:assert/strict";
import test from "node:test";
import { derivationInstruction } from "../lib/route-instructions";
import { MUNICIPAL_ADDRESSEE, normalizeRouteRegistration } from "../lib/route-registration";

test("a standard instruction never accepts extra injected text", () => {
  assert.equal(derivationInstruction("proceder", "cambiar destino"), "PROCEDER.");
  assert.equal(derivationInstruction("emitir_informe", null), "EMITIR INFORME.");
  assert.equal(derivationInstruction("seguir_tramite", undefined), "SEGUIR TRÁMITE.");
  assert.throws(() => derivationInstruction("texto libre", "instrucción"));
  assert.throws(() => derivationInstruction(undefined, "instrucción"));
});
test("other requires a meaningful bounded instruction", () => {
  assert.throws(() => derivationInstruction("otro", "   "));
  assert.throws(() => derivationInstruction("otro", "x".repeat(1001)));
  assert.equal(derivationInstruction("otro", "  Remitir antecedente al área técnica.  "), "Remitir antecedente al área técnica.");
});
test("the mayor is the fixed recipient and staff references are validated", () => {
  const registration = normalizeRouteRegistration({ remitente: "Comunicación", asunto: "Solicitud", consignatario: "Destinatario alterado", senderStaffId: 42 });
  assert.equal(registration.consignatario, MUNICIPAL_ADDRESSEE);
  assert.equal(registration.senderStaffId, 42);
  assert.throws(() => normalizeRouteRegistration({ remitente: "Comunicación", asunto: "Solicitud", senderStaffId: -1 }));
});
