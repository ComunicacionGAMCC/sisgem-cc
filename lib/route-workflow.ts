import { getMunicipalIsoDate } from "./municipal-date";

export function routeBelongsInTray(route: { state?: string; assignedToCurrentUnit?: boolean }, filter: "recibir" | "derivar" | "historial") {
  if (filter === "historial") return true;
  if (route.assignedToCurrentUnit === false) return false;
  return filter === "recibir" ? route.state === "derivado" : ["recibido", "en_proceso", "observado"].includes(route.state ?? "");
}

export const routeActions = [
  { value: "receive", label: "Confirmar recepción", permission: "sigem.routes.receive", states: ["derivado"] },
  { value: "derive", label: "Derivar a otra unidad", permission: "sigem.routes.route", states: ["recibido", "en_proceso", "observado"] },
  { value: "act", label: "Registrar actuación", permission: "sigem.routes.update", states: ["recibido", "en_proceso", "observado"] },
  { value: "observe", label: "Registrar observación", permission: "sigem.routes.update", states: ["recibido", "en_proceso", "observado"] },
  { value: "deadline", label: "Actualizar plazo", permission: "sigem.routes.update", states: ["recibido", "en_proceso", "observado"] },
  { value: "close", label: "Finalizar con respuesta", permission: "sigem.routes.close", states: ["recibido", "en_proceso", "observado"] },
  { value: "archive", label: "Archivar expediente", permission: "sigem.routes.close", states: ["finalizado"] },
  { value: "reopen", label: "Reabrir expediente", permission: "sigem.routes.close", states: ["finalizado", "archivado"] },
];

export function availableRouteActions(state: string, hasPermission: (permission: string) => boolean) {
  return routeActions.filter((action) => action.states.includes(state) && hasPermission(action.permission));
}

export function assertRouteTransition(state: string, action: string) {
  if (!routeActions.some((item) => item.value === action && item.states.includes(state))) {
    throw new Error(state === "derivado"
      ? "Confirma la recepción antes de gestionar la hoja de ruta."
      : "Esta operación no está disponible para el estado actual. Actualiza el expediente.");
  }
}

export function validRouteDeadline(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T12:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

export function routeDeadlineLabel(value: Date | null, state: string, now = new Date()) {
  if (state === "finalizado") return "Trámite finalizado";
  if (state === "archivado") return "Expediente archivado";
  if (!value) return "Sin fecha límite";
  const days = Math.round((Date.parse(getMunicipalIsoDate(value)) - Date.parse(getMunicipalIsoDate(now))) / 86_400_000);
  if (days < 0) return `Vencido hace ${-days} día${days === -1 ? "" : "s"}`;
  if (days === 0) return "Vence hoy";
  return `${days} día${days === 1 ? "" : "s"} restante${days === 1 ? "" : "s"}`;
}
