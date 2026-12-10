import { createHash, randomBytes } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { getDb } from "./index";
import { auditoria, hojasDeRuta, routeTrackingAccess, unidades } from "./schema";

export const trackingHash = (code: string) => createHash("sha256").update(code.trim().toUpperCase()).digest("hex");
export async function routeTrackingEnabled(routeId: string) {
  const [access] = await getDb().select({ active: routeTrackingAccess.active }).from(routeTrackingAccess).where(eq(routeTrackingAccess.routeId, routeId));
  return access?.active ?? false;
}
export async function issueRouteTracking(routeId: string, actor: { userId: string; name: string }) {
  const code = `SEG-${randomBytes(16).toString("hex").toUpperCase()}`;
  const db = getDb();
  await db.batch([
    db.insert(routeTrackingAccess).values({ routeId, codeHash: trackingHash(code), issuedBy: actor.userId, active: true }).onConflictDoUpdate({ target: routeTrackingAccess.routeId, set: { codeHash: trackingHash(code), issuedBy: actor.userId, active: true, updatedAt: new Date() } }),
    db.insert(auditoria).values({ entidad: "hoja_de_ruta", entidadId: routeId, accion: "habilitar_consulta_externa", detalle: { actorUserId: actor.userId, actorName: actor.name } }),
  ]);
  return code;
}
export async function revokeRouteTracking(routeId: string, actor: { userId: string; name: string }) {
  const db = getDb();
  await db.batch([
    db.update(routeTrackingAccess).set({ active: false, updatedAt: new Date() }).where(eq(routeTrackingAccess.routeId, routeId)),
    db.insert(auditoria).values({ entidad: "hoja_de_ruta", entidadId: routeId, accion: "revocar_consulta_externa", detalle: { actorUserId: actor.userId, actorName: actor.name } }),
  ]);
}
export async function publicRouteTracking(code: string) {
  if (!/^SEG-[A-F0-9]{32}$/.test(code.trim().toUpperCase())) return null;
  const [route] = await getDb().select({ code: hojasDeRuta.codigo, unit: unidades.nombre, state: hojasDeRuta.estado, createdAt: hojasDeRuta.createdAt, updatedAt: hojasDeRuta.updatedAt })
    .from(routeTrackingAccess).innerJoin(hojasDeRuta, eq(hojasDeRuta.id, routeTrackingAccess.routeId)).innerJoin(unidades, eq(unidades.id, hojasDeRuta.unidadActualId))
    .where(and(eq(routeTrackingAccess.codeHash, trackingHash(code)), eq(routeTrackingAccess.active, true))).limit(1);
  if (!route) return null;
  const labels: Record<string, string> = { recibido: "Recibido", derivado: "Pendiente de recepción", en_proceso: "En proceso", observado: "Observado", finalizado: "Finalizado", archivado: "Archivado" };
  const status = labels[route.state] ?? "En gestión";
  return { code: route.code, title: "Seguimiento de trámite", sender: "Consulta habilitada por Secretaría", unit: route.unit, status, tone: ["finalizado", "archivado"].includes(route.state) ? "done" : "progress", createdAt: route.createdAt.toISOString(), updatedAt: route.updatedAt.toISOString(), events: [{ id: "estado-actual", title: status, unit: route.unit, status, createdAt: route.updatedAt.toISOString() }], attachments: [] };
}
