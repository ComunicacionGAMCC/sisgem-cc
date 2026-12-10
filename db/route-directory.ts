import { and, asc, eq } from "drizzle-orm";
import { getDb } from "./index";
import { rrhhCargos, rrhhPersonal, unidades } from "./schema";

// Directorio operativo: no devuelve CI, salario, teléfono ni datos de planilla.
export async function routeStaffDirectory() {
  return getDb().select({ id: rrhhPersonal.id, firstNames: rrhhPersonal.nombres, lastNames: rrhhPersonal.apellidos, position: rrhhCargos.nombre, unitId: unidades.id, unitName: unidades.nombre })
    .from(rrhhPersonal).innerJoin(rrhhCargos, eq(rrhhCargos.id, rrhhPersonal.cargoId)).innerJoin(unidades, eq(unidades.id, rrhhCargos.unidadId))
    .where(and(eq(rrhhPersonal.activo, true), eq(rrhhCargos.activo, true), eq(unidades.activa, true)))
    .orderBy(asc(rrhhPersonal.nombres), asc(rrhhPersonal.apellidos));
}
