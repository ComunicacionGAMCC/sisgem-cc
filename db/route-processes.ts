import { desc, eq, inArray } from "drizzle-orm";
import { getDb } from "./index";
import { contrataciones, hojasDeRuta, routeProcesses, routeRegistrars, unidades } from "./schema";
import { canFinishProcess, stagesForPurpose, validateProcessAdvance } from "../lib/route-procurement";

export async function routeRegistrar(userId: string) {
  const [office] = await getDb().select().from(routeRegistrars).where(eq(routeRegistrars.userId, userId)).limit(1);
  return office ?? null;
}

export async function routeRegistrationOptions(userId: string, unitIds: string[] | null) {
  const db = getDb();
  const registrar = await routeRegistrar(userId);
  const [units, procurements] = await Promise.all([
    db.select({ id: unidades.id, name: unidades.nombre, code: unidades.codigo }).from(unidades).where(eq(unidades.activa, true)),
    db.select({ id: contrataciones.id, code: contrataciones.codigo, title: contrataciones.objeto, unitId: contrataciones.unidadSolicitanteId })
      .from(contrataciones).where(registrar || unitIds === null ? undefined : inArray(contrataciones.unidadSolicitanteId, unitIds.length ? unitIds : ["00000000-0000-0000-0000-000000000000"])).orderBy(desc(contrataciones.createdAt)),
  ]);
  return { registrar, units, procurements };
}

export async function getRouteProcess(routeId: string) {
  const db = getDb();
  const [process] = await db.select().from(routeProcesses).where(eq(routeProcesses.routeId, routeId)).limit(1);
  if (!process) return null;
  const [unit] = await db.select({ name: unidades.nombre }).from(unidades).where(eq(unidades.id, process.requestingUnitId));
  const ids = [routeId, process.parentRouteId].filter((id): id is string => !!id);
  const related = await db.select({ id: hojasDeRuta.id, code: hojasDeRuta.codigo, title: hojasDeRuta.asunto, stage: routeProcesses.stage })
    .from(routeProcesses).innerJoin(hojasDeRuta, eq(hojasDeRuta.id, routeProcesses.routeId))
    .where(inArray(routeProcesses.parentRouteId, ids));
  const [parent] = process.parentRouteId ? await db.select({ id: hojasDeRuta.id, code: hojasDeRuta.codigo, title: hojasDeRuta.asunto }).from(hojasDeRuta).where(eq(hojasDeRuta.id, process.parentRouteId)) : [];
  const [procurement] = process.procurementId ? await db.select({ code: contrataciones.codigo, modality: contrataciones.modalidad }).from(contrataciones).where(eq(contrataciones.id, process.procurementId)) : [];
  return { ...process, requestingUnitName: unit?.name, parent: parent ?? null, related: related.filter((item) => item.id !== routeId), procurement: procurement ?? null };
}

export async function guardProcessClosure(routeId: string) {
  const [process] = await getDb().select().from(routeProcesses).where(eq(routeProcesses.routeId, routeId));
  if (process && !canFinishProcess(process.purpose, process.stage)) throw new Error("Completa las etapas documentales antes de finalizar: conformidad para contratación o comprobante de pago para pago.");
}

export async function advanceRouteProcess(routeId: string, input: { stage: string; reference: string; expectedStage: string }, actor: { userId: string; name: string }, unitIds: string[] | null) {
  const db = getDb();
  const [route] = await db.select().from(hojasDeRuta).where(eq(hojasDeRuta.id, routeId));
  if (!route || (unitIds !== null && !unitIds.includes(route.unidadActualId))) throw new Error("El expediente pertenece actualmente a otra unidad.");
  if (!["recibido", "en_proceso", "observado"].includes(route.estado)) throw new Error("Confirma la recepción o reabre el expediente antes de registrar una etapa.");
  const [process] = await db.select().from(routeProcesses).where(eq(routeProcesses.routeId, routeId));
  if (!process) throw new Error("El expediente no tiene un proceso de contratación o pago asociado.");
  if (process.stage !== input.expectedStage) throw new Error("La etapa cambió. Actualiza el expediente.");
  validateProcessAdvance(process.purpose, process.stage, input.stage, input.reference);
  if (process.purpose === "contratacion" && input.stage === "autorizacion" && !process.procurementId) throw new Error("Vincula el expediente con su proceso en Contrataciones antes de registrar la autorización.");
  // El UPDATE condicional y sus registros se ejecutan en una única transacción HTTP.
  // El índice PK serializa avances concurrentes; solo quien cambia la etapa deja evento.
  const { sql } = await import("drizzle-orm");
  const result = await db.execute(sql`
    with changed as (
      update hojas_ruta_procesos p set etapa=${input.stage}, referencia=${input.reference}, updated_at=now()
      from hojas_de_ruta h where p.hoja_ruta_id=${routeId}::uuid and h.id=p.hoja_ruta_id
        and p.etapa=${input.expectedStage} and h.unidad_actual_id=${route.unidadActualId}::uuid
        and h.estado in ('recibido','en_proceso','observado') returning p.hoja_ruta_id
    ), event as (
      insert into eventos_seguimiento (hoja_ruta_id, estado, titulo, descripcion, unidad_id, actor_usuario_id, actor_nombre, publico)
      select hoja_ruta_id, ${route.estado}::estado_hoja, ${`Hito documental: ${stagesForPurpose(process.purpose).find((item) => item.code === input.stage)?.label ?? input.stage}`}, ${input.reference}, ${route.unidadActualId}::uuid, ${actor.userId}::uuid, ${actor.name}, false from changed
    ), audit as (
      insert into auditoria (entidad, entidad_id, accion, detalle)
      select 'hoja_de_ruta', hoja_ruta_id, 'registrar_etapa', ${JSON.stringify({ ...input, actorUserId: actor.userId, actorName: actor.name })}::jsonb from changed
    ) select hoja_ruta_id from changed`);
  const rows = (result as unknown as { rows?: unknown[] }).rows ?? (Array.isArray(result) ? result : []);
  if (!rows.length) throw new Error("El expediente cambió durante la operación. Actualiza e inténtalo nuevamente.");
}

export async function linkRouteProcurement(routeId: string, code: string, actor: { userId: string; name: string }, unitIds: string[] | null) {
  const { sql } = await import("drizzle-orm");
  const result = await getDb().execute(sql`
    with changed as (
      update hojas_ruta_procesos p set contratacion_id=c.id,updated_at=now()
      from contrataciones c, hojas_de_ruta h
      where p.hoja_ruta_id=${routeId}::uuid and h.id=p.hoja_ruta_id and p.proposito='contratacion'
        and p.contratacion_id is null and c.codigo=${code.trim().toUpperCase()} and c.unidad_solicitante_id=p.unidad_solicitante_id
        and h.estado in ('recibido','en_proceso','observado')
        ${unitIds === null ? sql`` : !unitIds.length ? sql`and false` : sql`and h.unidad_actual_id in (${sql.join(unitIds.map((id) => sql`${id}::uuid`), sql`, `)})`}
      returning p.hoja_ruta_id
    ), event as (
      insert into eventos_seguimiento (hoja_ruta_id,estado,titulo,descripcion,actor_usuario_id,actor_nombre,publico)
      select x.hoja_ruta_id,h.estado,'Proceso de contratación vinculado',${code.trim().toUpperCase()},${actor.userId}::uuid,${actor.name},false from changed x join hojas_de_ruta h on h.id=x.hoja_ruta_id
    ), audit as (
      insert into auditoria (entidad,entidad_id,accion,detalle)
      select 'hoja_de_ruta',hoja_ruta_id,'vincular_contratacion',${JSON.stringify({ code, actorUserId: actor.userId })}::jsonb from changed
    ) select hoja_ruta_id from changed`);
  const rows = (result as unknown as { rows?: unknown[] }).rows ?? [];
  if (!rows.length) throw new Error("No se pudo vincular: verifica el código, la unidad solicitante y la recepción del expediente. No se reemplaza un vínculo existente.");
}
