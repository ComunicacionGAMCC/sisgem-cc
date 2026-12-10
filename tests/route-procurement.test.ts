import assert from "node:assert/strict";
import test from "node:test";
import { canFinishProcess, nextProcessStage, paymentStages, procurementStages, validateProcessAdvance } from "../lib/route-procurement";

test("a purchase order cannot be treated as acceptance or as payment", () => {
  assert.equal(canFinishProcess("contratacion", "formalizacion"), false);
  assert.equal(canFinishProcess("contratacion", "conformidad"), true);
  assert.equal(canFinishProcess("pago", "revision_pago"), false);
  assert.equal(canFinishProcess("pago", "pagado"), true);
});
test("documentary evidence is mandatory and stages cannot be skipped or replayed", () => {
  for (const purpose of ["contratacion", "pago"]) {
    const stages = purpose === "pago" ? paymentStages : procurementStages;
    for (let i = 0; i < stages.length - 1; i++) {
      assert.doesNotThrow(() => validateProcessAdvance(purpose, stages[i].code, stages[i + 1].code, "Documento 001/2026"));
      assert.throws(() => validateProcessAdvance(purpose, stages[i].code, stages[i + 1].code, "   "));
      assert.throws(() => validateProcessAdvance(purpose, stages[i].code, stages[i].code, "Documento 001/2026"));
    }
    assert.throws(() => validateProcessAdvance(purpose, stages[0].code, stages.at(-1)!.code, "Documento 001/2026"));
    assert.equal(nextProcessStage(purpose, stages.at(-1)!.code), undefined);
    assert.equal(nextProcessStage(purpose, "etapa_inexistente"), undefined);
  }
});
