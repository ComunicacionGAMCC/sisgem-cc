import assert from "node:assert/strict";
import test from "node:test";
import { hasCabinetAgendaAccess, hasCabinetAgendaManagement, hasCabinetAgendaDecision, requireCabinetAgendaAccess, requireCabinetAgendaManagement, requireCabinetAgendaDecision, AccessDeniedError, type AccessContext } from "../db/access-control";
import { canAccessCabinetAgenda, canManageCabinetAgenda, canDecideCabinetAgendaAttendance } from "../app/agenda";

const director = { profile: { jobTitle: "Director de Obras Públicas" }, roles: [{ code: "sigem_direccion", module: "sigem", scopeType: "municipal_unit", scopeLabel: "Dirección de Obras Públicas" }], permissions: ["sigem.routes.read", "sigem.agenda.read"] } as AccessContext;
test("a director can consult the agenda in both UI and API without management or attendance decisions", () => {
  assert(hasCabinetAgendaAccess(director));assert(canAccessCabinetAgenda(director));
  assert(!hasCabinetAgendaManagement(director));assert(!canManageCabinetAgenda(director));
  assert(!hasCabinetAgendaDecision(director));assert(!canDecideCabinetAgendaAttendance(director));
  assert.doesNotThrow(() => requireCabinetAgendaAccess(director));
  for (const guard of [requireCabinetAgendaManagement, requireCabinetAgendaDecision]) assert.throws(() => guard(director), (error) => error instanceof AccessDeniedError && error.status === 403);
});
test("the read permission does not grant agenda access to other municipal accounts", () => {
  const ordinary = { ...director, profile: { ...director.profile, jobTitle: "Asistente de Dirección" }, permissions: ["sigem.routes.read"] };
  assert(!hasCabinetAgendaAccess(ordinary));assert(!canAccessCabinetAgenda(ordinary));
});
test("existing agenda managers retain their management and decision permissions", () => {
  const manager = { ...director, profile: { ...director.profile, jobTitle: "Secretaria General de Gabinete" }, permissions: ["sigem.agenda.read", "sigem.agenda.manage", "sigem.agenda.decide"] };
  assert(hasCabinetAgendaManagement(manager));assert(canManageCabinetAgenda(manager));
  assert(hasCabinetAgendaDecision(manager));assert(canDecideCabinetAgendaAttendance(manager));
});
test("the registered Health director also receives read-only access without changing the Health role", () => {
  const healthDirector = { ...director, profile: { ...director.profile, jobTitle: "Director Administrativo Municipal de Salud" }, roles: [{ ...director.roles[0], code: "health_admin", module: "health" as const }], permissions: ["health.users.manage", "health.appointments.manage"] };
  assert(hasCabinetAgendaAccess(healthDirector));assert(canAccessCabinetAgenda(healthDirector));
  assert(!hasCabinetAgendaManagement(healthDirector));assert(!canManageCabinetAgenda(healthDirector));
  assert(!hasCabinetAgendaDecision(healthDirector));assert(!canDecideCabinetAgendaAttendance(healthDirector));
});
