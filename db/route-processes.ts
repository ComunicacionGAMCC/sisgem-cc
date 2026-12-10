import { eq, inArray } from "drizzle-orm";
import { getDb } from "./index";
import { routeStaffDirectory } from "./route-directory";
import { contrataciones, hojasDeRuta, routeProcesses, routeRegistrars, unidades } from "./schema";

export async function routeRegistrar(userId: string) {
  const [office] = await getDb().select().from(routeRegistrars).where(eq(routeRegistrars.userId, userId)).limit(1);
  return office ?? null;
}

export async function routeRegistrationOptions(userId: string) {
  const db = getDb();
  const registrar = await routeRegistrar(userId);
  const [units, staff] = await Promise.all([
    db.select({ id: unidades.id, name: unidades.nombre, code: unidades.codigo }).from(unidades).where(eq(unidades.activa, true)),
    routeStaffDirectory(),
  ]);
  return { registrar, units, staff };
}

export async function getRouteProcess(routeId: string) {
  const db = getDb();
  const [process] = await db.select().from(routeProcesses).where(eq(routeProcesses.routeId, routeId)).limit(1);
  if (!process) return null;
  const [unit] = process.requestingUnitId ? await db.select({ name: unidades.nombre }).from(unidades).where(eq(unidades.id, process.requestingUnitId)) : [];
  const ids = [routeId, process.parentRouteId].filter((id): id is string => !!id);
  const related = await db.select({ id: hojasDeRuta.id, code: hojasDeRuta.codigo, title: hojasDeRuta.asunto, stage: routeProcesses.stage })
    .from(routeProcesses).innerJoin(hojasDeRuta, eq(hojasDeRuta.id, routeProcesses.routeId))
    .where(inArray(routeProcesses.parentRouteId, ids));
  const [parent] = process.parentRouteId ? await db.select({ id: hojasDeRuta.id, code: hojasDeRuta.codigo, title: hojasDeRuta.asunto }).from(hojasDeRuta).where(eq(hojasDeRuta.id, process.parentRouteId)) : [];
  const [procurement] = process.procurementId ? await db.select({ code: contrataciones.codigo, modality: contrataciones.modalidad }).from(contrataciones).where(eq(contrataciones.id, process.procurementId)) : [];
  return { ...process, requestingUnitName: unit?.name, parent: parent ?? null, related: related.filter((item) => item.id !== routeId), procurement: procurement ?? null };
}
