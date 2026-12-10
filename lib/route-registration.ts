export const MUNICIPAL_ADDRESSEE = "JOHAN BERGEN FRIESEN ALCALDE MUNICIPAL";
export type RouteStaff = { id: number; firstNames: string; lastNames: string; position: string; unitId: string; unitName: string };
export type UnifiedRegistration = {
  remitente: string; consignatario: string; asunto: string;
  prioridad: "baja" | "normal" | "alta" | "urgente";
  requestingUnitId?: string; parentRouteCode?: string; senderStaffId?: number;
};
export function normalizeRouteRegistration(body: Record<string, unknown>): UnifiedRegistration {
  const text = (key: string, max: number) => typeof body[key] === "string" ? body[key].trim().slice(0, max) : "";
  const remitente = text("remitente", 220), consignatario = MUNICIPAL_ADDRESSEE, asunto = text("asunto", 300);
  const senderStaffId = body.senderStaffId === undefined ? undefined : Number(body.senderStaffId);
  if (senderStaffId !== undefined && (!Number.isSafeInteger(senderStaffId) || senderStaffId < 1)) throw new Error("Selecciona un remitente válido.");
  if ((!remitente && !senderStaffId) || !asunto) throw new Error("Remitente y asunto son obligatorios.");
  const prioridad = text("prioridad", 20) || "normal";
  if (!["baja", "normal", "alta", "urgente"].includes(prioridad)) throw new Error("Selecciona una prioridad válida.");
  const requestingUnitId = text("requestingUnitId", 36);
  if (requestingUnitId && !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(requestingUnitId)) throw new Error("Selecciona una unidad solicitante válida.");
  return { remitente, consignatario, asunto, prioridad: prioridad as UnifiedRegistration["prioridad"], requestingUnitId: requestingUnitId || undefined, parentRouteCode: text("parentRouteCode", 24).toUpperCase() || undefined, ...(senderStaffId ? { senderStaffId } : {}) };
}
