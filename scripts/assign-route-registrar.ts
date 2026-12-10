import { config } from "dotenv";
import postgres from "postgres";
import { eq } from "drizzle-orm";
import { getDb } from "../db/index";
import { auditoria, routeRegistrars, unidades } from "../db/schema";

config({ path: ".env.local", quiet: true });
// Ejecutar después de crear la cuenta individual desde Usuarios de SIGEM.
// No crea cuentas ni contraseñas ni concede permisos administrativos.
const [office, email] = process.argv.slice(2);
if (!["gabinete", "rpa"].includes(office) || !email?.includes("@")) throw new Error("Uso: tsx scripts/assign-route-registrar.ts rpa correo@institucion.bo");
const auth = postgres(process.env.HEALTH_DATABASE_URL!, { max: 1, connect_timeout: 10 });
try {
  const [existing] = await getDb().select().from(routeRegistrars).where(eq(routeRegistrars.office, office));
  const [unit] = await getDb().select().from(unidades).where(eq(unidades.codigo, office === "rpa" ? "SM" : "SG"));
  const slot = existing ?? (unit?.activa ? { unitId: unit.id, userId: null } : null);
  if (!slot) throw new Error("La unidad de esta oficina debe estar configurada y activa.");
  const [profile] = await auth<{ id: string; name: string }[]>`
    select p.id,p.full_name as name from access_control.user_profiles p
    where lower(p.email)=lower(${email}) and p.active and exists (
      select 1 from access_control.user_role_assignments a
      join access_control.roles r on r.id=a.role_id and r.active
      join access_control.role_permissions rp on rp.role_id=r.id
      join access_control.permissions permission on permission.id=rp.permission_id
      where a.user_id=p.id and a.active and a.valid_from<=now() and (a.valid_until is null or a.valid_until>now())
      and a.scope_id=${slot.unitId}::uuid and a.scope_type='municipal_unit'
      and permission.code='sigem.routes.create'
    )`;
  if (!profile) throw new Error("La cuenta debe estar activa y tener registro de hojas de ruta asignado a la unidad de esta oficina.");
  if (slot.userId && slot.userId !== profile.id) throw new Error("La oficina ya tiene otra cuenta asignada. Revisa el reemplazo antes de modificarla.");
  await getDb().batch([
    getDb().insert(routeRegistrars).values({ office, userId: profile.id, displayName: profile.name, unitId: slot.unitId }).onConflictDoUpdate({ target: routeRegistrars.office, set: { userId: profile.id, displayName: profile.name } }),
    getDb().insert(auditoria).values({ entidad: "registro_hojas_ruta", entidadId: profile.id, accion: "vincular_registradora", detalle: { office, unitId: slot.unitId, targetUserId: profile.id, source: "configuracion_operador" } }),
  ]);
  console.log(`Cuenta individual vinculada a la oficina ${office}.`);
} finally { await auth.end(); }
