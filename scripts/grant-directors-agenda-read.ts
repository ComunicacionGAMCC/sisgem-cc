import { config } from "dotenv";
import postgres from "postgres";
import assert from "node:assert/strict";
import { hasCabinetAgendaAccess, hasCabinetAgendaManagement, hasCabinetAgendaDecision, type AccessContext } from "../db/access-control";

config({ path: ".env.local", quiet: true });
const db = postgres(process.env.HEALTH_DATABASE_URL!, { max: 1, connect_timeout: 8 });
try {
  const result = await db.begin(async (tx) => {
    const [role] = await tx`select id from access_control.roles where code='sigem_direccion' and active`;
    const [permission] = await tx`select id from access_control.permissions where code='sigem.agenda.read'`;
    assert(role && permission, "El rol de Dirección y el permiso de consulta deben existir.");
    await tx`delete from access_control.role_permissions rp using access_control.permissions p where rp.permission_id=p.id and rp.role_id=${role.id}::uuid and p.code in('sigem.agenda.manage','sigem.agenda.decide')`;
    await tx`insert into access_control.role_permissions(role_id,permission_id) values(${role.id}::uuid,${permission.id}::uuid) on conflict do nothing`;
    const users = await tx`select p.id,p.full_name,p.job_title,
      (select jsonb_agg(jsonb_build_object('code',r.code,'module',r.module,'scopeType',a.scope_type,'scopeLabel',a.scope_label)) from access_control.user_role_assignments a join access_control.roles r on r.id=a.role_id and r.active where a.user_id=p.id and a.active and a.valid_from<=now() and (a.valid_until is null or a.valid_until>now())) roles,
      (select array_agg(distinct permission.code) from access_control.user_role_assignments a join access_control.roles r on r.id=a.role_id and r.active join access_control.role_permissions rp on rp.role_id=r.id join access_control.permissions permission on permission.id=rp.permission_id where a.user_id=p.id and a.active and a.valid_from<=now() and (a.valid_until is null or a.valid_until>now())) permissions
      from access_control.user_profiles p where p.active and exists(select 1 from access_control.user_role_assignments a join access_control.roles r on r.id=a.role_id where a.user_id=p.id and a.active and a.valid_from<=now() and (a.valid_until is null or a.valid_until>now()) and r.active and (r.code='sigem_direccion' or (p.job_title ~* '^directora?([[:space:]]|$)' and r.module in('sigem','health')))) order by p.full_name`;
    for (const user of users) {
      const context = { profile: { jobTitle: user.job_title }, roles: user.roles, permissions: user.permissions } as AccessContext;
      assert(hasCabinetAgendaAccess(context), `Falta consulta: ${user.full_name}`);
      assert(!hasCabinetAgendaManagement(context), `La cuenta tiene gestión adicional: ${user.full_name}`);
      assert(!hasCabinetAgendaDecision(context), `La cuenta tiene decisión de asistencia: ${user.full_name}`);
    }
    await tx`insert into access_control.audit_events(operation,role_code,scope_type,detail) values('agenda_directors_read_granted','sigem_direccion','global',${tx.json({ source: "solicitud_explicita_usuario", permission: "sigem.agenda.read", readOnly: true, affectedUserIds: users.map(u => u.id) })})`;
    return users.map(user => ({ name: user.full_name, position: user.job_title, canRead: true, canManage: false, canDecideAttendance: false }));
  });
  console.log(JSON.stringify({ directors: result.length, users: result, role: "sigem_direccion", agenda: "solo_lectura" }));
} finally { await db.end(); }
