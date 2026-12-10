"use client";
import { useEffect, useState } from "react";
import { useAccess } from "./access";
import { UiIcon } from "./ui-icons";
import type { RouteDetail } from "./hojas-ruta";
import type { RouteStaff } from "../lib/route-registration";

export type RegistrationOptions = {
  registrar: { office: string; displayName: string; unitId: string } | null;
  units: Array<{ id: string; name: string; code: string }>;
  staff: RouteStaff[];
};
export function useRouteRegistration() {
  const { session } = useAccess();
  const [options, setOptions] = useState<RegistrationOptions | null>(null);
  const [error, setError] = useState("");
  const token = session?.access_token;
  useEffect(() => {
    if (!token) return;
    const controller = new AbortController();
    fetch("/api/hojas-ruta/registro", { signal: controller.signal, cache: "no-store", headers: { Authorization: `Bearer ${token}` } })
      .then(async (response) => { const data = await response.json(); if (!response.ok) throw new Error(data.error); if (!controller.signal.aborted) { setOptions(data); setError(""); } })
      .catch((reason) => { if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : "No se pudo cargar el registro."); });
    return () => controller.abort();
  }, [token]);
  return { options, error };
}
export function RouteCreateButton({ onClick }: { onClick: () => void }) {
  const { options } = useRouteRegistration();
  const access = useAccess();
  return options?.registrar && access.hasPermission("sigem.routes.create") ? <button type="button" className="primaryAction" onClick={onClick}><span aria-hidden="true">＋</span>Nueva hoja de ruta</button> : null;
}
export function RouteTrackingPanel({ route, onOpen }: { route: RouteDetail; onOpen: (id: string) => void }) {
  const { session } = useAccess();
  const { options } = useRouteRegistration();
  const [active, setActive] = useState(route.externalTrackingEnabled);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  async function change(revoke: boolean) {
    if (busy) return;
    if (active && !window.confirm(revoke ? "¿Retirar el acceso de consulta? El código dejará de funcionar." : "¿Generar un código nuevo? El anterior dejará de funcionar.")) return;
    setBusy(true); setError(""); setCopied(false);
    try {
      const response = await fetch(`/api/hojas-ruta/${route.id}/seguimiento`, { method: revoke ? "DELETE" : "POST", headers: { Authorization: `Bearer ${session?.access_token}` } });
      const data = await response.json(); if (!response.ok) throw new Error(data.error);
      setActive(data.active); setCode(data.code ?? "");
    } catch (reason) { setError(reason instanceof Error ? reason.message : "No se pudo administrar el código."); }
    finally { setBusy(false); }
  }
  const process = route.process;
  if (!options?.registrar && !process?.requestingUnitName && !process?.parent && !process?.related.length) return null;
  return <details className="routeSection routeTrackingSection"><summary>Consulta y vínculos<UiIcon name="chevron" size={14} /></summary><div className="routeTrackingContent">
    {process?.requestingUnitName && <p className="routeProcessUnit">Unidad solicitante · <strong>{process.requestingUnitName}</strong></p>}
    {process?.parent && <button className="routeLinkedButton" type="button" onClick={() => onOpen(process.parent!.id)}>Hoja relacionada · {process.parent.code} →</button>}
    {process?.related.map((item) => <button className="routeLinkedButton" key={item.id} type="button" onClick={() => onOpen(item.id)}>Hoja relacionada · {item.code} →</button>)}
    {options?.registrar && <><h3>Consulta para el interesado</h3><p className="routeSharingHelp">Comparte un código para consultar el estado y la unidad actual. Los documentos y notas internas permanecen en SIGEM.</p>
    <div className="routeSharingActions"><button type="button" onClick={() => void change(false)} disabled={busy}>{busy ? "Actualizando…" : active ? "Generar nuevo código" : "Generar código de consulta"}</button>{active && <button type="button" onClick={() => void change(true)} disabled={busy}>Retirar acceso</button>}</div>
    {active && !code && <p className="routeSharingHelp">Consulta habilitada. Genera otro código si necesitas reemplazar el entregado.</p>}
    {code && <div className="routeSharedCode"><label>Código para entregar al interesado<input readOnly value={code} onFocus={(event) => event.target.select()} /></label><button type="button" onClick={async () => { try { await navigator.clipboard.writeText(code); setCopied(true); } catch { setError("Selecciona el código y cópialo manualmente."); } }}>{copied ? "Copiado" : "Copiar código"}</button><a href={`/?codigo=${encodeURIComponent(code)}#seguimiento`} target="_blank" rel="noreferrer">Abrir consulta ↗</a></div>}</>}
    {error && <p className="formError" role="alert">{error}</p>}
  </div></details>;
}
