export type UnifiedRegistration = {
  remitente: string; consignatario: string; asunto: string;
  prioridad: "baja" | "normal" | "alta" | "urgente";
  requestingUnitId?: string; parentRouteCode?: string;
};
export function normalizeRouteRegistration(body: Record<string, unknown>): UnifiedRegistration {
  const text = (key: string, max: number) => typeof body[key] === "string" ? body[key].trim().slice(0, max) : "";
  const remitente = text("remitente", 220), consignatario = text("consignatario", 220), asunto = text("asunto", 300);
  if (!remitente || !consignatario || !asunto) throw new Error("Remitente, destinatario y asunto son obligatorios.");
  const prioridad = text("prioridad", 20) || "normal";
  if (!["baja", "normal", "alta", "urgente"].includes(prioridad)) throw new Error("Selecciona una prioridad válida.");
  const requestingUnitId = text("requestingUnitId", 36);
  if (requestingUnitId && !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(requestingUnitId)) throw new Error("Selecciona una unidad solicitante válida.");
  return { remitente, consignatario, asunto, prioridad: prioridad as UnifiedRegistration["prioridad"], requestingUnitId: requestingUnitId || undefined, parentRouteCode: text("parentRouteCode", 24).toUpperCase() || undefined };
}
