"use client";

import { createClient, type Session, type SupabaseClient } from "@supabase/supabase-js";
import {
  createContext,
  FormEvent,
  ReactNode,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { UiIcon } from "./ui-icons";
import { compatibleAccessFetch, needsCompatibleAccess } from "../lib/access-transport";

const supabaseUrl =
  process.env.NEXT_PUBLIC_HEALTH_SUPABASE_URL ??
  "https://dorilfiowwwxwuoeloel.supabase.co";
const supabasePublishableKey =
  process.env.NEXT_PUBLIC_HEALTH_SUPABASE_PUBLISHABLE_KEY ??
  "sb_publishable_weZEzBf2Uie-hpZWJXGA2A_wel4u7bL";

export type AccessRole = {
  code: string;
  name: string;
  module: "platform" | "sigem" | "health";
  scopeType: "global" | "municipal_unit" | "facility";
  scopeId: string | null;
  scopeLabel: string | null;
};

export type AccessContextData = {
  profile: {
    id: string;
    email: string;
    fullName: string;
    jobTitle: string | null;
    active: boolean;
  };
  roles: AccessRole[];
  permissions: string[];
  mfaRequired: boolean;
  assuranceLevel: "aal1" | "aal2";
};

type AccessValue = {
  client: SupabaseClient;
  session: Session | null;
  context: AccessContextData | null;
  loading: boolean;
  error: string;
  needsPassword: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  setInitialPassword: (password: string) => Promise<void>;
  sendPasswordReset: (email: string) => Promise<void>;
  refreshContext: () => Promise<void>;
  hasPermission: (permission: string) => boolean;
};

const AccessContext = createContext<AccessValue | null>(null);

let sharedBrowserClient: SupabaseClient | null = null;

function getBrowserClient() {
  if (sharedBrowserClient) return sharedBrowserClient;
  sharedBrowserClient = createClient(supabaseUrl, supabasePublishableKey, {
    auth: {
      autoRefreshToken: true,
      detectSessionInUrl: true,
      persistSession: true,
      flowType: "implicit",
    },
    global: {
      headers: { "X-Client-Info": "sigem-access-browser" },
      ...(typeof window !== "undefined" && needsCompatibleAccess(navigator.userAgent, window.location.search)
        ? { fetch: compatibleAccessFetch(supabaseUrl, window.location.origin, window.fetch.bind(window)) } : {}),
    },
  });
  return sharedBrowserClient;
}

export function AccessProvider({ children }: { children: ReactNode }) {
  const [client] = useState(getBrowserClient);
  const [session, setSession] = useState<Session | null>(null);
  const [context, setContext] = useState<AccessContextData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const sessionRef = useRef<Session | null>(null);
  const verifiedContext = useRef<AccessContextData | null>(null);
  const authRevision = useRef(0);
  const contextRequest = useRef(0);
  const [needsPassword, setNeedsPassword] = useState(() => {
    if (typeof window === "undefined") return false;
    const hashType = new URLSearchParams(window.location.hash.replace(/^#/, "")).get("type");
    return hashType === "invite" || hashType === "recovery";
  });

  const acceptSession = useCallback((nextSession: Session | null) => {
    sessionRef.current = nextSession;
    setSession(nextSession);
    if (!nextSession || verifiedContext.current?.profile.id !== nextSession.user.id) {
      contextRequest.current += 1;
      verifiedContext.current = null;
      setContext(null);
    }
  }, []);

  const loadContext = useCallback(async (activeSession: Session | null) => {
    if (!activeSession) { if (!sessionRef.current) setLoading(false); return; }
    if (activeSession.access_token !== sessionRef.current?.access_token) return;
    const request = ++contextRequest.current;
    const isCurrent = () => request === contextRequest.current && activeSession?.access_token === sessionRef.current?.access_token;
    if (!isCurrent()) return;
    if (verifiedContext.current?.profile.id !== activeSession.user.id) setLoading(true);
    setError("");
    try {
      for (let attempt = 0; attempt < 3; attempt += 1) {
        if (!isCurrent()) return;
        const controller = new AbortController();
        const timeout = window.setTimeout(() => controller.abort(), 15000);
        try {
          const { data, error: contextError, status } = await client.rpc("access_my_context").abortSignal(controller.signal);
          if (!isCurrent()) return;
          if (contextError || !data) {
            const transient = !status || status >= 500 || status === 408 || status === 429;
            if (transient && attempt < 2) {
              await new Promise((resolve) => window.setTimeout(resolve, 500 * (attempt + 1)));
              continue;
            }
            // A network failure must not discard an already verified session.
            // Permission failures still clear the context; every API also authorizes each request.
            if (!transient || verifiedContext.current?.profile.id !== activeSession.user.id) {
              verifiedContext.current = null;
              setContext(null);
            }
            setError(transient ? "No se pudieron comprobar los permisos por un problema de conexión. Puedes volver a intentarlo." : contextError?.message ?? "La cuenta aún no tiene un acceso asignado.");
            return;
          }
          const next = data as unknown as AccessContextData;
          if (next.profile.id !== activeSession.user.id || !next.profile.active) {
            verifiedContext.current = null;
            setContext(null);
            setError("La cuenta no tiene un acceso activo.");
            return;
          }
          verifiedContext.current = next;
          setContext(next);
          return;
        } catch {
          if (!isCurrent()) return;
          if (attempt === 2) setError("No se pudo comprobar la conexión. Revisa la fecha y hora del equipo y vuelve a intentarlo.");
          else await new Promise((resolve) => window.setTimeout(resolve, 500 * (attempt + 1)));
        } finally {
          window.clearTimeout(timeout);
        }
      }
    } finally { if (isCurrent()) setLoading(false); }
  }, [client]);

  useEffect(() => {
    let active = true;
    const initialRevision = authRevision.current;
    const apply = (nextSession: Session | null) => {
      if (!active) return;
      const revision = ++authRevision.current;
      acceptSession(nextSession);
      window.setTimeout(() => {
        if (!active || revision !== authRevision.current) return;
        void loadContext(nextSession);
      }, 0);
    };
    const { data: subscription } = client.auth.onAuthStateChange((event, nextSession) => {
      if (event === "INITIAL_SESSION" && authRevision.current !== initialRevision) return;
      apply(nextSession);
    });
    client.auth.getSession().then(({ data }) => {
      if (active && initialRevision === authRevision.current) apply(data.session);
    }).catch(() => {
      if (active && initialRevision === authRevision.current) {
        setError("No se pudo recuperar la sesión. Vuelve a iniciar sesión.");
        setLoading(false);
      }
    });
    return () => { active = false; contextRequest.current += 1; subscription.subscription.unsubscribe(); };
  }, [client, loadContext, acceptSession]);

  async function signIn(email: string, password: string) {
    authRevision.current += 1;
    setLoading(true);
    setError("");
    try {
      const { data, error: signInError } = await client.auth.signInWithPassword({
        email: email.trim().toLowerCase(),
        password,
      });
      if (signInError) {
        throw new Error(signInError.status === 400 ? "Correo o contraseña incorrectos." : "No se pudo conectar con el servicio de acceso. Revisa la conexión y la fecha y hora del equipo.");
      }
      acceptSession(data.session);
      await loadContext(data.session);
    } finally { if (!sessionRef.current) setLoading(false); }
  }

  async function signOut() {
    authRevision.current += 1;
    await client.auth.signOut({ scope: "local" });
    acceptSession(null);
    setError("");
  }

  async function setInitialPassword(password: string) {
    if (password.length < 10) throw new Error("Usa una contraseña de al menos 10 caracteres.");
    const { error: updateError } = await client.auth.updateUser({ password });
    if (updateError) throw new Error(updateError.message);
    setNeedsPassword(false);
    window.history.replaceState({}, document.title, window.location.pathname + window.location.search);
  }

  async function sendPasswordReset(email: string) {
    const { error: resetError } = await client.auth.resetPasswordForEmail(email.trim().toLowerCase(), {
      redirectTo: window.location.origin,
    });
    if (resetError) throw new Error(resetError.message);
  }

  async function refreshContext() {
    setLoading(true);
    const request = contextRequest.current;
    try {
      const { data } = await client.auth.getSession();
      acceptSession(data.session);
      await loadContext(data.session);
    } catch {
      if (request === contextRequest.current) {
        setError("No se pudo comprobar la conexión. Vuelve a intentarlo.");
        setLoading(false);
      }
    } finally { if (!sessionRef.current) setLoading(false); }
  }

  const value: AccessValue = {
    client,
    session,
    context,
    loading,
    error,
    needsPassword,
    signIn,
    signOut,
    setInitialPassword,
    sendPasswordReset,
    refreshContext,
    hasPermission: (permission) => context?.permissions.includes(permission) ?? false,
  };

  return <AccessContext.Provider value={value}>{children}</AccessContext.Provider>;
}

export function useAccess() {
  const value = useContext(AccessContext);
  if (!value) throw new Error("AccessProvider no está configurado.");
  return value;
}

export function AccessGate({ onBack }: { onBack: () => void }) {
  const access = useAccess();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [mfaMode, setMfaMode] = useState<"idle" | "challenge" | "enroll">("idle");
  const [factorId, setFactorId] = useState("");
  const [qrCode, setQrCode] = useState("");
  const [verificationCode, setVerificationCode] = useState("");

  useEffect(() => {
    if (!access.session || !access.context?.mfaRequired || access.context.assuranceLevel === "aal2") return;
    access.client.auth.mfa.listFactors().then(({ data }) => {
      const verified = data?.totp.find((factor) => factor.status === "verified");
      if (verified) {
        setFactorId(verified.id);
        setMfaMode("challenge");
      }
    });
  }, [access.client, access.context, access.session]);

  async function submitLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setMessage("");
    try {
      await access.signIn(email, password);
    } catch (reason) {
      setMessage(reason instanceof Error ? reason.message : "No se pudo iniciar sesión.");
    } finally {
      setSubmitting(false);
    }
  }

  async function submitPassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setMessage("");
    try {
      await access.setInitialPassword(newPassword);
      setMessage("Contraseña guardada correctamente.");
    } catch (reason) {
      setMessage(reason instanceof Error ? reason.message : "No se pudo guardar la contraseña.");
    } finally {
      setSubmitting(false);
    }
  }

  async function startEnrollment() {
    setSubmitting(true);
    setMessage("");
    try {
      const { data, error } = await access.client.auth.mfa.enroll({
        factorType: "totp",
        friendlyName: "SIGEM Cuatro Cañadas",
      });
      if (error) throw error;
      setFactorId(data.id);
      setQrCode(data.totp.qr_code);
      setMfaMode("enroll");
    } catch (reason) {
      setMessage(reason instanceof Error ? reason.message : "No se pudo activar la seguridad.");
    } finally {
      setSubmitting(false);
    }
  }

  async function verifyMfa(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setMessage("");
    try {
      const { error } = await access.client.auth.mfa.challengeAndVerify({
        factorId,
        code: verificationCode.trim(),
      });
      if (error) throw error;
      await access.client.auth.refreshSession();
      await access.refreshContext();
      setMfaMode("idle");
    } catch {
      setMessage("El código no es válido o ya venció.");
    } finally {
      setSubmitting(false);
    }
  }

  async function resetPassword() {
    if (!email.includes("@")) {
      setMessage("Escribe primero tu correo institucional.");
      return;
    }
    setSubmitting(true);
    try {
      await access.sendPasswordReset(email);
      setMessage("Enviamos un enlace seguro a tu correo.");
    } catch (reason) {
      setMessage(reason instanceof Error ? reason.message : "No se pudo enviar el enlace.");
    } finally {
      setSubmitting(false);
    }
  }

  if (access.loading) {
    return <div className="accessGate"><div className="accessCard accessLoading">Verificando acceso seguro…</div></div>;
  }

  if (!access.session) {
    return (
      <div className="accessGate">
        <section className="accessCard">
          <button className="accessBack" onClick={onBack}>← Volver al portal ciudadano</button>
          <div className="accessBrand"><img src="/escudo-gamcc.png" alt="GAMCC" /><span><b>Acceso institucional</b><small>SIGEM · Hospital Municipal</small></span></div>
          <span className="accessKicker">ÁREA PROTEGIDA</span>
          <h1>Bienvenido al sistema municipal</h1>
          <p>Ingresa con las credenciales entregadas por tu administrador. Tus opciones se habilitarán según tu cargo y área.</p>
          <form className="accessForm" onSubmit={submitLogin}>
            <label>Correo institucional<input type="email" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="username" required /></label>
            <label>Contraseña<input type="password" value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="current-password" required minLength={8} /></label>
            {message && <><p className="accessMessage" role="status">{message}</p><button className="accessLink" type="button" onClick={() => window.location.assign("/?access=1&compat=1")}>Probar acceso compatible</button></>}
            <button className="accessPrimary" type="submit" disabled={submitting}>{submitting ? "Ingresando…" : "Ingresar de forma segura"}</button>
            <button className="accessLink" type="button" onClick={resetPassword} disabled={submitting}>Olvidé mi contraseña</button>
          </form>
          <small className="accessPrivacy">Acceso auditado. No compartas tus credenciales ni códigos de verificación.</small>
        </section>
      </div>
    );
  }

  if (access.needsPassword) {
    return (
      <div className="accessGate"><section className="accessCard compact">
        <span className="accessKicker">PRIMER INGRESO</span><h1>Crea tu contraseña</h1>
        <p>Usa al menos 10 caracteres y evita datos fáciles de adivinar.</p>
        <form className="accessForm" onSubmit={submitPassword}>
          <label>Nueva contraseña<input type="password" value={newPassword} onChange={(event) => setNewPassword(event.target.value)} autoComplete="new-password" minLength={10} required /></label>
          {message && <p className="accessMessage">{message}</p>}
          <button className="accessPrimary" disabled={submitting}>{submitting ? "Guardando…" : "Guardar contraseña"}</button>
        </form>
      </section></div>
    );
  }

  if (!access.context) {
    return (
      <div className="accessGate"><section className="accessCard compact">
        <span className="accessKicker">VERIFICACIÓN DE ACCESO</span><h1>No se pudo abrir tu acceso</h1>
        <p>{access.error || "Un administrador debe asignarte un cargo y un área antes de ingresar."}</p>
        <button className="accessPrimary" onClick={access.refreshContext}>Volver a comprobar</button>
        <a className="accessLink" href="/compatibilidad.html">Revisar este equipo</a>
        <button className="accessPrimary" onClick={access.signOut}>Cerrar sesión</button>
      </section></div>
    );
  }

  if (access.context.mfaRequired && access.context.assuranceLevel !== "aal2") {
    return (
      <div className="accessGate"><section className="accessCard compact mfaCard">
        <span className="accessKicker">VERIFICACIÓN EN DOS PASOS</span>
        <h1>Protege tu acceso</h1>
        {mfaMode === "idle" && <><p>Por tu nivel de acceso debes vincular una aplicación autenticadora antes de continuar.</p><button className="accessPrimary" onClick={startEnrollment} disabled={submitting}>Activar verificación</button></>}
        {mfaMode === "enroll" && <><p>Escanea este código con Google Authenticator, Microsoft Authenticator o una aplicación compatible.</p>{qrCode && <img className="mfaQr" src={qrCode} alt="Código QR para activar verificación" />}</>}
        {mfaMode === "challenge" && <p>Escribe el código de seis dígitos de tu aplicación autenticadora.</p>}
        {(mfaMode === "enroll" || mfaMode === "challenge") && <form className="accessForm" onSubmit={verifyMfa}><label>Código de seguridad<input value={verificationCode} onChange={(event) => setVerificationCode(event.target.value.replace(/\D/g, "").slice(0, 6))} inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" required /></label>{message && <p className="accessMessage">{message}</p>}<button className="accessPrimary" disabled={submitting || verificationCode.length !== 6}>{submitting ? "Verificando…" : "Verificar y continuar"}</button></form>}
        <button className="accessLink" onClick={access.signOut}>Usar otra cuenta</button>
      </section></div>
    );
  }

  return null;
}

type RoleCatalog = {
  code: string;
  name: string;
  module: "platform" | "sigem" | "health";
  description: string;
  requiresMfa: boolean;
};

type ManagedUser = {
  id: string;
  email: string;
  fullName: string;
  jobTitle: string | null;
  active: boolean;
  roles: AccessRole[];
};

type ManagedUserDetails = ManagedUser & {
  createdAt: string;
  lastSignInAt: string | null;
  emailConfirmedAt: string | null;
};

type MunicipalUnit = { id: string; code: string; name: string };
type OrganizationalPosition = {
  id: number;
  code: string;
  name: string;
  level: string;
  parentCode: string | null;
  unitId: string;
  unitCode: string;
  unitName: string;
};

const globalSigemRoles = new Set(["sigem_admin", "sigem_prensa", "sigem_alcalde", "super_admin"]);

export function AccessManagement() {
  const access = useAccess();
  const [roles, setRoles] = useState<RoleCatalog[]>([]);
  const [users, setUsers] = useState<ManagedUser[]>([]);
  const [units, setUnits] = useState<MunicipalUnit[]>([]);
  const [positions, setPositions] = useState<OrganizationalPosition[]>([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [roleCode, setRoleCode] = useState("");
  const [unitId, setUnitId] = useState("");
  const [refreshIndex, setRefreshIndex] = useState(0);
  const [selectedUser, setSelectedUser] = useState<ManagedUserDetails | null>(null);
  const [editingRoleCode, setEditingRoleCode] = useState("");
  const [editingUnitId, setEditingUnitId] = useState("");
  const [positionCode, setPositionCode] = useState("");
  const [editingPositionCode, setEditingPositionCode] = useState("");
  const [userActionLoading, setUserActionLoading] = useState(false);
  const [userActionMessage, setUserActionMessage] = useState("");
  const [createUserOpen, setCreateUserOpen] = useState(false);
  const [creatingUser, setCreatingUser] = useState(false);
  const [existingEmail, setExistingEmail] = useState("");
  const createUserPending = useRef(false);
  const [directorySearch, setDirectorySearch] = useState("");
  const createUserNameRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!createUserOpen) return;
    createUserNameRef.current?.focus();
    function handleEscape(event: KeyboardEvent) {
      if (event.key === "Escape" && !createUserPending.current) setCreateUserOpen(false);
    }
    window.addEventListener("keydown", handleEscape);
    return () => window.removeEventListener("keydown", handleEscape);
  }, [createUserOpen]);

  const canManageSigem = access.hasPermission("sigem.users.manage");
  const canManagePlatform = access.hasPermission("platform.users.manage");
  useEffect(() => {
    if (!access.session) return;
    let active = true;
    const token = access.session.access_token;
    async function fetchDirectory() {
      const [{ data: rolesData }, { data: usersData }, unitsResponse] = await Promise.all([
        access.client.rpc("access_roles_catalog"),
        access.client.rpc("access_list_users"),
        canManageSigem
          ? fetch("/api/access/scopes", { headers: { Authorization: `Bearer ${token}` } })
          : Promise.resolve(null),
      ]);
      if (!active) return;
      const nextRoles = (rolesData ?? []) as RoleCatalog[];
      setRoles(nextRoles);
      setRoleCode((current) => current || nextRoles[0]?.code || "");
      setUsers((usersData ?? []) as ManagedUser[]);
      if (unitsResponse?.ok) {
        const result = (await unitsResponse.json()) as {
          units: MunicipalUnit[];
          positions: OrganizationalPosition[];
        };
        if (active) {
          setUnits(result.units);
          setPositions(result.positions);
        }
      }
      if (active) setLoading(false);
    }
    fetchDirectory();
    return () => { active = false; };
  }, [access.client, access.session, canManageSigem, refreshIndex]);

  const selectedRole = roles.find((role) => role.code === roleCode);
  const requiresUnit = selectedRole?.module === "sigem" && !globalSigemRoles.has(roleCode);
  const requiresPlantPosition = selectedRole?.module === "sigem" && !["sigem_prensa", "super_admin"].includes(roleCode);
  const editingRole = roles.find((role) => role.code === editingRoleCode);
  const editingRequiresUnit = editingRole?.module === "sigem" && !globalSigemRoles.has(editingRoleCode);
  const editingRequiresPlantPosition = editingRole?.module === "sigem" && !["sigem_prensa", "super_admin"].includes(editingRoleCode);
  const availablePositions = roleCode === "sigem_alcalde"
    ? positions.filter((position) => /^alcalde$/i.test(position.name.trim()))
    : positions;
  const editingAvailablePositions = editingRoleCode === "sigem_alcalde"
    ? positions.filter((position) => /^alcalde$/i.test(position.name.trim()))
    : positions;
  const selectedPosition = positions.find((position) => position.code === positionCode);
  const editingPosition = positions.find((position) => position.code === editingPositionCode);

  async function createManagedUser(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!access.session || createUserPending.current) return;
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const email = String(form.get("email") ?? "").trim().toLowerCase();
    if (users.some((user) => user.email.toLowerCase() === email)) {
      setExistingEmail(email);
      setMessage("Este correo ya tiene una cuenta. Puedes actualizar su cargo y permisos desde su ficha.");
      return;
    }
    const unit = units.find((item) => item.id === unitId);
    const password = String(form.get("password") ?? "");
    const passwordConfirmation = String(form.get("passwordConfirmation") ?? "");
    if (requiresUnit && !unit) {
      setMessage("Selecciona el área municipal correspondiente.");
      return;
    }
    if (requiresPlantPosition && !selectedPosition) {
      setMessage("Selecciona el cargo de planta según el organigrama.");
      return;
    }
    if (password !== passwordConfirmation) {
      setMessage("Las contraseñas no coinciden.");
      return;
    }
    setMessage("");
    setExistingEmail("");
    createUserPending.current = true;
    setCreatingUser(true);
    try {
      const response = await fetch("/api/access/users", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${access.session.access_token}`,
        },
        body: JSON.stringify({
          email,
          fullName: form.get("fullName"),
          jobTitle: requiresPlantPosition ? selectedPosition?.name : form.get("jobTitle"),
          password,
          roleCode,
          scopeType: requiresUnit ? "municipal_unit" : "global",
          scopeId: requiresUnit ? unit?.id : null,
          scopeLabel: requiresUnit ? `${unit?.code} · ${unit?.name}` : null,
        }),
      });
      const result = (await response.json()) as { error?: string; email?: string; code?: string };
      if (!response.ok) {
        if (result.code === "USER_ALREADY_EXISTS") setExistingEmail(email);
        setMessage(result.error || "No se pudo crear el acceso.");
        return;
      }
      setMessage(`Usuario ${result.email} creado y habilitado. Entrega sus credenciales de forma privada.`);
      formElement.reset();
      setUnitId("");
      setPositionCode("");
      setCreateUserOpen(false);
      setLoading(true);
      setRefreshIndex((value) => value + 1);
    } catch {
      setMessage("No se pudo confirmar el registro. Revisa el directorio antes de volver a intentarlo.");
    } finally {
      createUserPending.current = false;
      setCreatingUser(false);
    }
  }

  async function openUserDetails(user: ManagedUser) {
    if (!access.session || !canManagePlatform) return;
    setUserActionLoading(true);
    setUserActionMessage("");
    const response = await fetch(`/api/access/users/${user.id}`, {
      headers: { Authorization: `Bearer ${access.session.access_token}` },
      cache: "no-store",
    });
    const result = (await response.json()) as { user?: ManagedUserDetails; error?: string };
    if (!response.ok || !result.user) {
      setMessage(result.error || "No se pudieron consultar los detalles del usuario.");
      setUserActionLoading(false);
      return;
    }
    const primaryRole = result.user.roles[0];
    const normalizedJobTitle = result.user.jobTitle?.toLocaleLowerCase("es") ?? "";
    const matchingPosition = positions.find((position) => (
      position.name.toLocaleLowerCase("es") === normalizedJobTitle
      || (normalizedJobTitle.includes("gabinete") && position.name.toLocaleLowerCase("es").includes("gabinete"))
    ));
    const primaryRoleRequiresUnit = primaryRole?.module === "sigem"
      && !globalSigemRoles.has(primaryRole.code);
    setSelectedUser(result.user);
    setEditingRoleCode(primaryRole?.code ?? "");
    setEditingUnitId(
      primaryRoleRequiresUnit && matchingPosition
        ? matchingPosition.unitId
        : primaryRole?.scopeType === "municipal_unit" ? primaryRole.scopeId ?? "" : "",
    );
    setEditingPositionCode(matchingPosition?.code ?? "");
    setUserActionLoading(false);
  }

  async function userAction(payload: Record<string, unknown>) {
    if (!access.session || !selectedUser) return null;
    setUserActionLoading(true);
    setUserActionMessage("");
    const response = await fetch(`/api/access/users/${selectedUser.id}`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${access.session.access_token}`,
      },
      body: JSON.stringify(payload),
    });
    const result = (await response.json()) as { error?: string; updated?: boolean; active?: boolean };
    if (!response.ok) {
      setUserActionMessage(result.error || "No se pudo completar la operación.");
      setUserActionLoading(false);
      return null;
    }
    setUserActionLoading(false);
    return result;
  }

  async function updateManagedUser(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedUser) return;
    const form = new FormData(event.currentTarget);
    const unit = units.find((item) => item.id === editingUnitId);
    if (editingRequiresUnit && !unit) {
      setUserActionMessage("Selecciona el área municipal correspondiente.");
      return;
    }
    if (editingRequiresPlantPosition && !editingPosition) {
      setUserActionMessage("Selecciona el cargo de planta según el organigrama.");
      return;
    }
    const result = await userAction({
      action: "update",
      email: form.get("email"),
      fullName: form.get("fullName"),
      jobTitle: editingRequiresPlantPosition ? editingPosition?.name : form.get("jobTitle"),
      roleCode: editingRoleCode,
      scopeType: editingRequiresUnit ? "municipal_unit" : "global",
      scopeId: editingRequiresUnit ? unit?.id : null,
      scopeLabel: editingRequiresUnit ? `${unit?.code} · ${unit?.name}` : null,
    });
    if (!result) return;
    setUserActionMessage("Datos y permisos actualizados correctamente.");
    setLoading(true);
    setRefreshIndex((value) => value + 1);
  }

  async function changeManagedPassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const password = String(form.get("password") ?? "");
    const confirmation = String(form.get("passwordConfirmation") ?? "");
    if (password !== confirmation) {
      setUserActionMessage("Las contraseñas no coinciden.");
      return;
    }
    const result = await userAction({ action: "password", password });
    if (!result) return;
    formElement.reset();
    setUserActionMessage("Contraseña cambiada. Entrégala al usuario de forma privada.");
  }

  async function toggleManagedUser() {
    if (!selectedUser) return;
    const result = await userAction({ action: "set_active", active: !selectedUser.active });
    if (!result) return;
    setSelectedUser((current) => current ? { ...current, active: !current.active } : current);
    setUserActionMessage(selectedUser.active ? "Usuario desactivado correctamente." : "Usuario reactivado correctamente.");
    setLoading(true);
    setRefreshIndex((value) => value + 1);
  }

  function formatAccessDate(value: string | null) {
    if (!value) return "Sin registro";
    return new Intl.DateTimeFormat("es-BO", {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone: "America/La_Paz",
    }).format(new Date(value));
  }

  const selectedIsSuperAdmin = selectedUser?.roles.some((role) => role.code === "super_admin") ?? false;
  const selectedIsCurrentUser = selectedUser?.id === access.context?.profile.id;
  const activeUsers = users.filter((user) => user.active).length;
  const searchTerm = directorySearch.trim().toLocaleLowerCase("es");
  const visibleUsers = searchTerm
    ? users.filter((user) => [user.fullName, user.email, user.jobTitle ?? "", ...user.roles.map((role) => `${role.name} ${role.scopeLabel ?? ""}`)]
      .some((value) => value.toLocaleLowerCase("es").includes(searchTerm)))
    : users;

  return (
    <div className="accessModule moduleView">
      <section className="accessModuleHero">
        <div className="accessHeroCopy"><span>GESTIÓN DE ACCESOS</span><h2>Directorio institucional</h2><p>Consulta las cuentas del municipio y administra sus funciones y áreas desde un solo lugar.</p></div>
        <button className="accessCreateButton" type="button" onClick={() => { setMessage(""); setExistingEmail(""); setCreateUserOpen(true); }}><UiIcon name="plus" size={18} /> Crear usuario</button>
      </section>
      {message && !createUserOpen && <p className="accessMessage" role="status">{message}</p>}
      <section className="panel accessUsersPanel accessDirectoryPanel">
        <header className="accessDirectoryHeader">
          <div><span>CUENTAS MUNICIPALES</span><h3>Usuarios del sistema</h3><p>{users.length} registrados · {activeUsers} activos</p></div>
          <label className="accessDirectorySearch"><UiIcon name="search" size={18} /><input type="search" value={directorySearch} onChange={(event) => setDirectorySearch(event.target.value)} placeholder="Buscar nombre, correo, cargo o área" aria-label="Buscar usuarios" /></label>
        </header>
        <div className="accessDirectoryColumns" aria-hidden="true"><span>Usuario</span><span>Cargo y permisos</span><span>Estado</span><span>Acciones</span></div>
        {loading && <p className="accessEmpty">Cargando directorio…</p>}
        {!loading && visibleUsers.map((user) => (
          <article key={user.id}>
            <span className="userInitials">{user.fullName.split(/\s+/).slice(0, 2).map((part) => part[0]).join("")}</span>
            <div className="accessUserIdentity"><strong>{user.fullName}</strong><small>{user.email}</small></div>
            <div className="accessUserRole"><strong>{user.jobTitle || "Cargo sin asignar"}</strong><div className="userRoles">{user.roles.map((role) => <em key={`${role.code}-${role.scopeId ?? "global"}`}>{role.name}{role.scopeLabel ? ` · ${role.scopeLabel}` : ""}</em>)}</div></div>
            <b className={`accessUserStatus ${user.active ? "active" : "inactive"}`}>{user.active ? "Activo" : "Inactivo"}</b>
            <div className="userDirectoryActions">{canManagePlatform && <button type="button" onClick={() => openUserDetails(user)} disabled={userActionLoading}>Ver detalles</button>}</div>
          </article>
        ))}
        {!loading && !visibleUsers.length && <p className="accessEmpty">{searchTerm ? "No hay usuarios que coincidan con la búsqueda." : "Aún no hay usuarios asignados en este ámbito."}</p>}
      </section>

      {createUserOpen && <div className="accessUserModalBackdrop" role="presentation" onMouseDown={(event) => { if (!createUserPending.current && event.target === event.currentTarget) setCreateUserOpen(false); }}>
        <section className="accessUserModal accessCreateModal" role="dialog" aria-modal="true" aria-labelledby="create-user-title">
          <header><div><span>NUEVO ACCESO</span><h2 id="create-user-title">Crear usuario</h2><p>Define sus credenciales, cargo y permisos institucionales.</p></div><button type="button" disabled={creatingUser} onClick={() => setCreateUserOpen(false)} aria-label="Cerrar formulario">×</button></header>
          <section className="accessInvitePanel">
          <form onSubmit={createManagedUser} aria-busy={creatingUser}>
            <label>Nombre completo<input ref={createUserNameRef} name="fullName" required minLength={5} /></label>
            <label>Correo institucional<input name="email" type="email" required onChange={() => { if (existingEmail) { setExistingEmail(""); setMessage(""); } }} onBlur={(event) => { const email = event.target.value.trim().toLowerCase(); if (users.some((user) => user.email.toLowerCase() === email)) { setExistingEmail(email); setMessage("Este correo ya tiene una cuenta. Puedes actualizar su cargo y permisos desde su ficha."); } }} /></label>
            <div className="accessFormGrid"><label>Contraseña inicial<input name="password" type="password" autoComplete="new-password" required minLength={12} maxLength={128} /></label><label>Confirmar contraseña<input name="passwordConfirmation" type="password" autoComplete="new-password" required minLength={12} maxLength={128} /></label></div>
            <label>Tipo de acceso<select value={roleCode} onChange={(event) => { const nextRole = event.target.value; const mayorPosition = nextRole === "sigem_alcalde" ? positions.find((position) => /^alcalde$/i.test(position.name.trim())) : null; setRoleCode(nextRole); setUnitId(""); setPositionCode(mayorPosition?.code ?? ""); }} required>{roles.map((role) => <option key={role.code} value={role.code}>{role.name}</option>)}</select></label>
            {selectedRole && <p className="roleDescription">{selectedRole.description}{selectedRole.requiresMfa ? " · Requiere verificación en dos pasos." : ""}</p>}
            {requiresPlantPosition ? (
              <label>{roleCode === "sigem_alcalde" ? "Cargo del alcalde según organigrama" : "Cargo de planta según organigrama"}<select value={positionCode} onChange={(event) => { const nextPosition = positions.find((position) => position.code === event.target.value); setPositionCode(event.target.value); if (nextPosition && requiresUnit) setUnitId(nextPosition.unitId); }} required><option value="">Seleccionar cargo…</option>{units.filter((unit) => availablePositions.some((position) => position.unitId === unit.id)).map((unit) => <optgroup key={unit.id} label={`${unit.code} · ${unit.name}`}>{availablePositions.filter((position) => position.unitId === unit.id).map((position) => <option key={position.code} value={position.code}>{position.name}</option>)}</optgroup>)}</select></label>
            ) : (
              <label>Cargo<input name="jobTitle" defaultValue={roleCode === "super_admin" ? "Superadministrador" : ""} required /></label>
            )}
            {requiresUnit && <label>Área o unidad municipal<select value={unitId} onChange={(event) => { setUnitId(event.target.value); if (selectedPosition?.unitId !== event.target.value) setPositionCode(""); }} required><option value="">Seleccionar área…</option>{units.map((unit) => <option key={unit.id} value={unit.id}>{unit.code} · {unit.name}</option>)}</select></label>}
            {message && <p className="accessMessage" role="status">{message}</p>}
            {existingEmail && <div className="accessExistingAccount"><span>{users.find((user) => user.email.toLowerCase() === existingEmail)?.fullName || existingEmail}</span><button type="button" onClick={() => { const existing = users.find((user) => user.email.toLowerCase() === existingEmail); setCreateUserOpen(false); setDirectorySearch(existingEmail); setMessage(""); if (existing && canManagePlatform) void openUserDetails(existing); }}>{canManagePlatform && users.some((user) => user.email.toLowerCase() === existingEmail) ? "Ver cuenta existente" : "Buscar en directorio"}</button></div>}
            <button className="accessPrimary" disabled={loading || creatingUser || !!existingEmail || !roleCode}>{creatingUser ? "Creando usuario…" : "Crear usuario y asignar acceso"}</button>
          </form>
        </section>
        </section>
      </div>}

      {selectedUser && (
        <div className="accessUserModalBackdrop" role="presentation">
          <section className="accessUserModal" role="dialog" aria-modal="true" aria-labelledby="managed-user-title">
            <header>
              <div><span>DETALLE DEL USUARIO</span><h2 id="managed-user-title">{selectedUser.fullName}</h2><p>{selectedUser.email}</p></div>
              <button type="button" onClick={() => setSelectedUser(null)} aria-label="Cerrar">×</button>
            </header>
            <div className="accessUserFacts">
              <div><small>Identificador</small><b>{selectedUser.id}</b></div>
              <div><small>Cuenta creada</small><b>{formatAccessDate(selectedUser.createdAt)}</b></div>
              <div><small>Último ingreso</small><b>{formatAccessDate(selectedUser.lastSignInAt)}</b></div>
              <div><small>Correo verificado</small><b>{selectedUser.emailConfirmedAt ? "Sí" : "No"}</b></div>
            </div>

            <form className="accessEditForm" onSubmit={updateManagedUser}>
              <h3>Editar datos y permisos</h3>
              <div className="accessFormGrid"><label>Nombre completo<input name="fullName" defaultValue={selectedUser.fullName} required minLength={5} /></label><label>Correo institucional<input name="email" type="email" defaultValue={selectedUser.email} required /></label></div>
              <label>Tipo de acceso<select value={editingRoleCode} onChange={(event) => { const nextRole = event.target.value; const mayorPosition = nextRole === "sigem_alcalde" ? positions.find((position) => /^alcalde$/i.test(position.name.trim())) : null; setEditingRoleCode(nextRole); setEditingUnitId(""); setEditingPositionCode(mayorPosition?.code ?? ""); }} disabled={selectedIsSuperAdmin}>{roles.map((role) => <option key={role.code} value={role.code}>{role.name}</option>)}</select></label>
              {editingRole && <p className="roleDescription">{editingRole.description}{editingRole.requiresMfa ? " · Requiere verificación en dos pasos." : ""}</p>}
              {editingRequiresPlantPosition ? (
                <label>{editingRoleCode === "sigem_alcalde" ? "Cargo del alcalde según organigrama" : "Cargo de planta según organigrama"}<select value={editingPositionCode} onChange={(event) => { const nextPosition = positions.find((position) => position.code === event.target.value); setEditingPositionCode(event.target.value); if (nextPosition && editingRequiresUnit) setEditingUnitId(nextPosition.unitId); }} required><option value="">Seleccionar cargo…</option>{units.filter((unit) => editingAvailablePositions.some((position) => position.unitId === unit.id)).map((unit) => <optgroup key={unit.id} label={`${unit.code} · ${unit.name}`}>{editingAvailablePositions.filter((position) => position.unitId === unit.id).map((position) => <option key={position.code} value={position.code}>{position.name}</option>)}</optgroup>)}</select></label>
              ) : (
                <label>Cargo<input name="jobTitle" defaultValue={selectedUser.jobTitle ?? ""} required /></label>
              )}
              {editingRequiresUnit && <label>Área o unidad municipal<select value={editingUnitId} onChange={(event) => { setEditingUnitId(event.target.value); if (editingPosition?.unitId !== event.target.value) setEditingPositionCode(""); }} required><option value="">Seleccionar área…</option>{units.map((unit) => <option key={unit.id} value={unit.id}>{unit.code} · {unit.name}</option>)}</select></label>}
              <button className="accessPrimary" disabled={userActionLoading}>{userActionLoading ? "Guardando…" : "Guardar cambios"}</button>
            </form>

            <form className="accessPasswordForm" onSubmit={changeManagedPassword}>
              <h3>Cambiar contraseña</h3>
              <p>La nueva contraseña se aplica directamente; el usuario no necesita revisar su correo.</p>
              <div className="accessFormGrid"><label>Nueva contraseña<input name="password" type="password" autoComplete="new-password" required minLength={12} maxLength={128} /></label><label>Confirmar contraseña<input name="passwordConfirmation" type="password" autoComplete="new-password" required minLength={12} maxLength={128} /></label></div>
              <button type="submit" disabled={userActionLoading}>{userActionLoading ? "Aplicando…" : "Cambiar contraseña"}</button>
            </form>

            {userActionMessage && <p className="accessMessage" role="status">{userActionMessage}</p>}
            <footer>
              <button type="button" className={selectedUser.active ? "danger" : "reactivate"} onClick={toggleManagedUser} disabled={userActionLoading || selectedIsCurrentUser || selectedIsSuperAdmin}>{selectedUser.active ? "Desactivar usuario" : "Reactivar usuario"}</button>
              {(selectedIsCurrentUser || selectedIsSuperAdmin) && <small>Las cuentas superadministradoras deben permanecer activas.</small>}
              <button type="button" onClick={() => setSelectedUser(null)}>Cerrar</button>
            </footer>
          </section>
        </div>
      )}
    </div>
  );
}
