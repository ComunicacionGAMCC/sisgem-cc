"use client";
import { FormEvent, useEffect, useState } from "react";
import { useAccess } from "./access";
import { nextProcessStage, stagesForPurpose } from "../lib/route-procurement";
import type { RouteDetail } from "./hojas-ruta";

export type RegistrationOptions = {
  registrar: { office: string; displayName: string; unitId: string } | null;
  units: Array<{ id: string; name: string; code: string }>;
  procurements: Array<{ id: string; code: string; title: string; unitId: string }>;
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

export function RouteProcessPanel({ route, canWork, onUpdated, onOpen }: { route: RouteDetail; canWork: boolean; onUpdated: (route: RouteDetail) => void; onOpen: (id: string) => void }) {
  const { session, hasPermission } = useAccess();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  if (!route.process) return null;
  const process = route.process;
  const stages = stagesForPurpose(process.purpose);
  const index = stages.findIndex((item) => item.code === process.stage);
  const next = nextProcessStage(process.purpose, process.stage);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!next || busy) return;
    const form = new FormData(event.currentTarget);
    setBusy(true); setError("");
    try {
      const response = await fetch(`/api/hojas-ruta/${route.id}/etapa`, { method: "POST", headers: { Authorization: `Bearer ${session?.access_token}`, "Content-Type": "application/json" }, body: JSON.stringify({ stage: next.code, expectedStage: process.stage, reference: form.get("reference") }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      onUpdated(data.item);
    } catch (reason) { setError(reason instanceof Error ? reason.message : "No se pudo guardar la etapa."); }
    finally { setBusy(false); }
  }
  async function link(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = new FormData(event.currentTarget);
    setBusy(true); setError("");
    try {
      const response = await fetch(`/api/hojas-ruta/${route.id}/etapa`, { method: "POST", headers: { Authorization: `Bearer ${session?.access_token}`, "Content-Type": "application/json" }, body: JSON.stringify({ kind: "link", code: form.get("code") }) });
      const data = await response.json(); if (!response.ok) throw new Error(data.error);
      onUpdated(data.item);
    } catch (reason) { setError(reason instanceof Error ? reason.message : "No se pudo vincular el proceso."); }
    finally { setBusy(false); }
  }
  return <section className="routeSection routeProcessSection">
    <div className="routeSectionTitle"><div><span>{process.purpose === "pago" ? "SOLICITUD DE PAGO" : "PROCESO DE CONTRATACIÓN"}</span><h3>{stages[index]?.label ?? process.stage}</h3></div><b>{index + 1}/{stages.length}</b></div>
    <p className="routeProcessUnit">Unidad solicitante · <strong>{process.requestingUnitName}</strong></p>
    {process.procurement && <p className="routeProcessUnit">{process.procurement.code} · {process.procurement.modality === "anpe" ? "ANPE" : process.procurement.modality.replaceAll("_", " ")}</p>}
    {process.purpose === "contratacion" && !process.procurement && canWork && hasPermission("sigem.routes.update") && <form className="routeMilestoneForm" onSubmit={link}><label>Vincular con Contrataciones<input name="code" required maxLength={24} placeholder="Código C-2026-0001" disabled={busy} /></label><button disabled={busy}>Vincular proceso</button></form>}
    <ol className="routeProcessSteps">{stages.map((stage, i) => <li key={stage.code} className={i <= index ? "complete" : ""} aria-current={i === index ? "step" : undefined}><span>{i < index ? "✓" : i + 1}</span>{stage.label}</li>)}</ol>
    <p className="routeProcessReference"><strong>Último respaldo</strong>{process.reference}</p>
    {process.parent && <button className="routeLinkedButton" type="button" onClick={() => onOpen(process.parent!.id)}>Contratación de origen · {process.parent.code} →</button>}
    {process.related.map((item) => <button className="routeLinkedButton" key={item.id} type="button" onClick={() => onOpen(item.id)}>Solicitud de pago · {item.code} →</button>)}
    {next && canWork && hasPermission("sigem.routes.update") && <form className="routeMilestoneForm" onSubmit={submit} key={`${route.id}-${process.stage}`}>
      <label>Registrar respaldo: {next.label}<textarea name="reference" required minLength={5} maxLength={2000} rows={2} placeholder={`Número, fecha y referencia: ${next.evidence}`} disabled={busy} /></label>
      <p>Registra el documento emitido por la autoridad competente. Puedes adjuntarlo en Documentos adjuntos.</p>
      <button className="primaryAction" disabled={busy}>{busy ? "Guardando…" : "Registrar hito documental"}</button>
    </form>}
    {error && <p className="formError" role="alert">{error}</p>}
  </section>;
}
