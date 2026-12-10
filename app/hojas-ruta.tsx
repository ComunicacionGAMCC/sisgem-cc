"use client";

import QRCode from "qrcode";
import { RouteCreateButton, RouteProcessPanel, useRouteRegistration } from "./route-process";
import { canFinishProcess, type RoutePurpose } from "../lib/route-procurement";
import type { getRouteProcess } from "../db/route-processes";
import { availableRouteActions, routeBelongsInTray } from "../lib/route-workflow";
import { FormEvent, useEffect, useRef, useState } from "react";
import { useAccess } from "./access";
import { UiIcon } from "./ui-icons";

export type RouteItem = {
  id?: string;
  code: string;
  title: string;
  type?: "solicitud_externa" | "solicitud_audiencia" | "comunicacion_interna";
  consignee?: string | null;
  description?: string | null;
  sender: string;
  unit: string;
  unitCode?: string;
  currentUnitId?: string;
  assignedToCurrentUnit?: boolean;
  status: string;
  state?: string;
  priority?: string;
  due: string;
  tone: string;
  createdAt?: string;
  dueAt?: string | null;
};

export type RouteFilter = "recibir" | "derivar" | "historial";

export type RouteDetail = RouteItem & {
  process: Awaited<ReturnType<typeof getRouteProcess>>;
  id: string;
  currentUnit?: string;
  senderPhone?: string | null;
  senderEmail?: string | null;
  currentUnitId: string;
  units: Array<{ id: string; code: string; name: string }>;
  events: Array<{ id: string; title: string; description?: string | null; unit?: string | null; public: boolean; actorName?: string | null; createdAt: string }>;
  derivations: Array<{ id: string; originUnit?: string | null; destinationUnit: string; state: string; note?: string | null; derivedAt: string; receivedAt?: string | null }>;
  attachments: Array<{ id: string; name: string; mimeType: string; size: number; public: boolean; uploadedBy?: string | null; createdAt: string }>;
};

const activeForDerivation = new Set(["recibido", "en_proceso", "observado"]);

function RoutePanelIcon({ kind, size = 22 }: { kind: "incoming" | "working" | "archive"; size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
    {kind === "incoming" ? <><path d="M4 13h4l2 3h4l2-3h4v6a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z" fill="currentColor" fillOpacity=".12" /><path d="M4 13l2-5h3m6 0h3l2 5M12 3v9m-3-3 3 3 3-3" /></> : kind === "working" ? <><path d="M4 6a2 2 0 0 1 2-2h4l2 3h6a2 2 0 0 1 2 2v10a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1z" fill="currentColor" fillOpacity=".12" /><path d="M4 10h16M9 15h6m-3-3 3 3-3 3" /></> : <><rect x="4" y="3" width="16" height="5" rx="1.5" fill="currentColor" fillOpacity=".15" /><path d="M5 8v11a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8M10 12h4" /></>}
  </svg>;
}

function prettyDate(value?: string | null) {
  if (!value) return "Sin fecha";
  return new Intl.DateTimeFormat("es-BO", { dateStyle: "medium", timeStyle: "short", timeZone: "America/La_Paz" }).format(new Date(value));
}

function printDate(value?: string | null) {
  if (!value) return "";
  return new Intl.DateTimeFormat("es-BO", { day: "2-digit", month: "long", year: "numeric", timeZone: "America/La_Paz" }).format(new Date(value));
}

function printTime(value?: string | null) {
  if (!value) return "";
  return new Intl.DateTimeFormat("es-BO", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "America/La_Paz" }).format(new Date(value));
}

function derivationStateLabel(state: string) {
  if (state === "pendiente") return "Pendiente de recepción";
  if (state === "recibida") return "Recibida";
  if (state === "atendida") return "Atendida y derivada";
  return state.replaceAll("_", " ");
}

function preferredAction(state: string | undefined, hasPermission: (permission: string) => boolean) {
  return availableRouteActions(state ?? "", hasPermission)[0]?.value ?? "";
}

function RoutePrintSheet({ route, qrDataUrl }: { route: RouteDetail; qrDataUrl: string }) {
  const isInternalCommunication = route.type === "comunicacion_interna";
  const initialReception = [...route.events]
    .reverse()
    .find((event) => /solicitud (?:recibida|registrada)|recepci[oó]n/i.test(event.title));
  const receivedBy = initialReception?.actorName || initialReception?.unit || "Secretaría General";
  const contact = [route.senderPhone, route.senderEmail].filter(Boolean).join(" · ") || "Sin dato registrado";

  return <article className="routePrintSheet" aria-hidden="true">
    <header className="routePrintHeader">
      <div className="routePrintBrand"><img src="/marca-cuatro-canadas.png" alt="Gobierno Autónomo Municipal de Cuatro Cañadas" /></div>
      <div className="routePrintTitle"><span>GOBIERNO AUTÓNOMO MUNICIPAL DE CUATRO CAÑADAS</span><h1>HOJA DE RUTA</h1><strong>{route.code}</strong></div>
      <div className={`routePrintQr${isInternalCommunication ? " internal" : ""}`}>{isInternalCommunication ? <span>USO<br />INTERNO</span> : qrDataUrl ? <img src={qrDataUrl} alt={`QR de seguimiento ${route.code}`} /> : <span>QR</span>}<small>{isInternalCommunication ? "ACCESO GAMCC" : "SEGUIMIENTO DIGITAL"}</small></div>
    </header>

    <section className="routePrintData">
      <div className="routePrintReceivedAt"><small>FECHA Y HORA</small><strong>{printDate(route.createdAt)} · {printTime(route.createdAt)}</strong></div>
      <div className="routePrintReceiver"><small>RECEPCIONADO POR</small><strong>{receivedBy}</strong></div>
      <div className="routePrintConsignee"><small>CONSIGNATARIO</small><strong>{route.consignee || "No consignado"}</strong></div>
      <div className="routePrintSender"><small>REMITENTE</small><strong>{route.sender}</strong></div>
      <div className="routePrintContact"><small>CONTACTO</small><strong>{contact}</strong></div>
      <div className="routePrintSubject"><small>ASUNTO</small><strong>{route.title}</strong></div>
    </section>

    <section className="routePrintMovements">
      {Array.from({ length: 6 }, (_, index) => <div className="routePrintRow" key={index}>
        <div className="routePrintReception"><h2>RECEPCIÓN <b>{String(index + 1).padStart(2, "0")}</b></h2><span>SELLO Y FIRMA DE RECEPCIÓN</span></div>
        <div className="routePrintDestination">
          <h2><span>DESTINO</span><i /><b>{String(index + 1).padStart(2, "0")}</b></h2>
          <div className="routePrintInstruction"><b>INSTRUCCIÓN</b><small>Proceder, seguir trámite u otra</small></div>
          <div className="routePrintDateTime"><p><b>FECHA</b><i /></p><p><b>HORA</b><i /></p></div>
          <span>FIRMA</span>
        </div>
      </div>)}
    </section>

    <footer className="routePrintFooter"><span>{route.code}{route.process?.parent ? ` · Origen: ${route.process.parent.code}` : ""} · Documento de circulación interna</span><span>{isInternalCommunication ? "Expediente restringido a usuarios autorizados del GAMCC" : "Escanee el QR para consultar el estado público del trámite"}</span></footer>
  </article>;
}

export function RouteWorkflowPanel({
  openRouteModal, filter, setFilter, search, setSearch, visibleRoutes, allRoutes, loading, refresh, loadError = false,
}: {
  openRouteModal: () => void;
  filter: RouteFilter;
  setFilter: (value: RouteFilter) => void;
  search: string;
  setSearch: (value: string) => void;
  visibleRoutes: readonly RouteItem[];
  allRoutes: readonly RouteItem[];
  loading: boolean;
  loadError?: boolean;
  refresh: () => void;
}) {
  const access = useAccess();
  const [selected, setSelected] = useState<RouteDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [requestedAction, setAction] = useState("act");
  const [submitting, setSubmitting] = useState(false);
  const [generatedQr, setGeneratedQr] = useState<{ code: string; dataUrl: string } | null>(null);
  const detailRequest = useRef(0);
  const [statusFilter, setStatusFilter] = useState("todos");
  const [sortOrder, setSortOrder] = useState("priority");
  const [page, setPage] = useState(1);
  const token = access.session?.access_token ?? "";
  const selectedCode = selected?.code;
  const selectedIsInternal = selected?.type === "comunicacion_interna";
  const qrDataUrl = !selectedIsInternal && generatedQr && generatedQr.code === selectedCode ? generatedQr.dataUrl : "";
  const porRecibir = allRoutes.filter((route) => routeBelongsInTray(route, "recibir")).length;
  const porDerivar = allRoutes.filter((route) => routeBelongsInTray(route, "derivar")).length;

  useEffect(() => {
    let active = true;
    if (!selectedCode || selectedIsInternal) {
      return () => { active = false; };
    }
    const trackingUrl = `${window.location.origin}/?codigo=${encodeURIComponent(selectedCode)}#seguimiento`;
    QRCode.toDataURL(trackingUrl, {
      width: 360,
      margin: 2,
      errorCorrectionLevel: "M",
      color: { dark: "#123f2a", light: "#ffffff" },
    }).then((value) => { if (active) setGeneratedQr({ code: selectedCode, dataUrl: value }); }).catch(() => undefined);
    return () => { active = false; };
  }, [selectedCode, selectedIsInternal]);

  async function openDetail(id?: string) {
    if (!id || submitting) return;
    const requestId = ++detailRequest.current;
    setSelected(null);
    setDetailLoading(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch(`/api/hojas-ruta/${id}`, { cache: "no-store", headers: { Authorization: `Bearer ${token}` } });
      const data = (await response.json()) as { item?: RouteDetail; error?: string };
      if (!response.ok || !data.item) throw new Error(data.error || "No se pudo abrir el expediente.");
      if (requestId !== detailRequest.current) return;
      setSelected(data.item);
      setAction(preferredAction(data.item.state, access.hasPermission));
    } catch (cause) {
      if (requestId === detailRequest.current) setError(cause instanceof Error ? cause.message : "No se pudo abrir el expediente.");
    } finally {
      if (requestId === detailRequest.current) setDetailLoading(false);
    }
  }

  async function submitAction(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected || submitting) return;
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    if (["derive", "close", "archive", "reopen"].includes(action)) {
      const destination = selected.units.find((unit) => unit.id === form.get("destinationUnitId"));
      const confirmation = action === "derive" ? `¿Derivar ${selected.code} a ${destination?.name ?? "la unidad seleccionada"}? La unidad de destino deberá confirmar la recepción.` : action === "close" ? `¿Finalizar ${selected.code} con la respuesta registrada?` : action === "archive" ? `¿Archivar el expediente ${selected.code}?` : `¿Reabrir el expediente ${selected.code}?`;
      if (!window.confirm(confirmation)) return;
    }
    setSubmitting(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch(`/api/hojas-ruta/${selected.id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          type: action,
          detail: form.get("description"),
          note: form.get("description"),
          title: action === "act" ? "Actuación registrada" : undefined,
          destinationUnitId: form.get("destinationUnitId") || undefined,
          dueAt: form.get("dueAt") || undefined,
          public: form.get("public") === "on",
        }),
      });
      const data = (await response.json()) as { item?: RouteDetail; error?: string };
      if (!response.ok || !data.item) throw new Error(data.error || "No se pudo registrar el movimiento.");
      setSelected(data.item);
      setAction(preferredAction(data.item.state, access.hasPermission));
      setNotice(action === "receive" ? "Recepción confirmada. El trámite ya está listo para gestionar y derivar." : action === "derive" ? `Derivación registrada. ${data.item.currentUnit || data.item.unit} lo verá pendiente de recepción.` : "Movimiento guardado correctamente.");
      refresh();
      formElement.reset();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No se pudo registrar el movimiento.");
    } finally {
      setSubmitting(false);
    }
  }

  async function uploadAttachment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected || submitting) return;
    const formElement = event.currentTarget;
    setSubmitting(true);
    setError("");
    setNotice("");
    const form = new FormData(formElement);
    try {
      const response = await fetch(`/api/hojas-ruta/${selected.id}/adjuntos`, { method: "POST", headers: { Authorization: `Bearer ${token}` }, body: form });
      const data = (await response.json()) as { item?: RouteDetail; error?: string };
      if (!response.ok || !data.item) throw new Error(data.error || "No se pudo adjuntar el documento.");
      setSelected(data.item);
      setNotice("Documento adjuntado correctamente.");
      formElement.reset();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No se pudo adjuntar el documento.");
    } finally {
      setSubmitting(false);
    }
  }

  async function downloadAttachment(attachment: RouteDetail["attachments"][number]) {
    if (!selected) return;
    setError("");
    try {
      const response = await fetch(`/api/hojas-ruta/${selected.id}/adjuntos/${attachment.id}`, { headers: { Authorization: `Bearer ${token}` } });
      if (!response.ok) throw new Error("No se pudo descargar el documento.");
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement("a");
      link.href = url;
      link.download = attachment.name;
      link.click();
      URL.revokeObjectURL(url);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No se pudo descargar el documento.");
    }
  }

  const roles = access.context?.roles ?? [];
  const globalRouteAccess = roles.some((role) => (role.module === "platform" || role.module === "sigem") && role.scopeType === "global");
  const hasCurrentUnitAccess = Boolean(selected && (globalRouteAccess || roles.some((role) => role.scopeType === "municipal_unit" && role.scopeId === selected.currentUnitId)));
  const state = selected?.state ?? "";
  const canWork = hasCurrentUnitAccess && activeForDerivation.has(state);
  const allowedActions = hasCurrentUnitAccess ? availableRouteActions(state, access.hasPermission).filter((item) => item.value !== "close" || !selected?.process || canFinishProcess(selected.process.purpose, selected.process.stage)) : [];
  const action = allowedActions.some((item) => item.value === requestedAction) ? requestedAction : allowedActions[0]?.value ?? "";
  const descriptionRequired = ["derive", "act", "observe", "close", "reopen"].includes(action);
  const isInitialReview = state === "recibido" && selected?.derivations.length === 0;
  const actionTitle = action === "receive" ? "Confirmar recepción" : action === "derive" ? isInitialReview ? "Registrar primera derivación" : "Derivar a otra unidad" : "Registrar movimiento";
  const currentUnit = selected?.currentUnit || selected?.unit || "Unidad municipal";
  const emptyMessage = filter === "recibir" ? "No tienes trámites pendientes de recibir." : filter === "derivar" ? "No tienes trámites en gestión." : "No se encontraron hojas de ruta.";

  const scopedStatus = filter === "historial" ? statusFilter : "todos";
  const orderedRoutes = visibleRoutes.filter((route) => scopedStatus === "todos" || route.state === scopedStatus).sort((a, b) => {
    if (sortOrder === "priority") {
      const ranks: Record<string, number> = { urgente: 0, alta: 1, normal: 2, baja: 3 };
      const priority = (ranks[a.priority ?? "normal"] ?? 2) - (ranks[b.priority ?? "normal"] ?? 2);
      if (priority) return priority;
      return (a.dueAt || "9999").localeCompare(b.dueAt || "9999") || (a.createdAt || "").localeCompare(b.createdAt || "");
    }
    return sortOrder === "oldest" ? (a.createdAt || "").localeCompare(b.createdAt || "") : (b.createdAt || "").localeCompare(a.createdAt || "");
  });
  const pageCount = Math.max(1, Math.ceil(orderedRoutes.length / 12));
  const currentPage = Math.min(page, pageCount);
  const pageRoutes = orderedRoutes.slice((currentPage - 1) * 12, currentPage * 12);
  const changeFilter = (next: RouteFilter) => { setFilter(next); setPage(1); };

  return <section className="moduleView routeWorkflow">
    <div className="moduleTitle"><div><h2>Hojas de ruta<span>.</span></h2></div><RouteCreateButton onClick={openRouteModal} /></div>

    <div className="routeWorkspace">
    <nav className="routeInboxTabs" aria-label="Bandejas de hojas de ruta">
      <button aria-pressed={filter === "recibir"} className={filter === "recibir" ? "selected" : ""} onClick={() => changeFilter("recibir")}><span className="routeTabIcon"><RoutePanelIcon kind="incoming" /></span><span><strong>Por recibir</strong></span><b>{porRecibir}</b></button>
      <button aria-pressed={filter === "derivar"} className={filter === "derivar" ? "selected" : ""} onClick={() => changeFilter("derivar")}><span className="routeTabIcon"><RoutePanelIcon kind="working" /></span><span><strong>En gestión</strong></span><b>{porDerivar}</b></button>
      <button aria-pressed={filter === "historial"} className={filter === "historial" ? "selected" : ""} onClick={() => changeFilter("historial")}><span className="routeTabIcon"><RoutePanelIcon kind="archive" /></span><span><strong>Historial</strong></span><b>{allRoutes.length}</b></button>
    </nav>

    <div className="routeControls"><div className="routeSearchBar"><span><UiIcon name="search" size={19} /></span><input aria-label="Buscar por código, asunto o remitente" placeholder="Buscar por código, asunto o remitente…" value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} />{search ? <button onClick={() => setSearch("")}>Limpiar</button> : null}</div>
    <div className="routeListToolbar"><div>{filter === "historial" && <label><span className="routeSrOnly">Estado</span><select value={statusFilter} onChange={(event) => { setStatusFilter(event.target.value); setPage(1); }}><option value="todos">Todos los estados</option><option value="recibido">Recibido</option><option value="derivado">Por recibir</option><option value="en_proceso">En proceso</option><option value="observado">Observado</option><option value="finalizado">Finalizado</option><option value="archivado">Archivado</option></select></label>}<label><span className="routeSrOnly">Orden</span><select value={sortOrder} onChange={(event) => { setSortOrder(event.target.value); setPage(1); }}><option value="priority">Prioridad y plazo</option><option value="oldest">Más antiguos</option><option value="newest">Más recientes</option></select></label><button className="routeRefreshButton" type="button" onClick={refresh} disabled={loading} aria-label="Actualizar bandeja" title="Actualizar bandeja"><svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 7v5h-5M4 17v-5h5" /><path d="M6 7a7 7 0 0 1 12-1l2 6M4 12l2 6a7 7 0 0 0 12-1" /></svg></button></div></div></div>
    {error && !selected && <p className="formError" role="alert">{error}</p>}
    <section className="panel routeInboxPanel" aria-live="polite">{loading ? <p className="loadingState">Actualizando hojas de ruta…</p> : loadError ? <div className="routeEmpty" role="alert"><h3>No se pudo cargar la bandeja</h3><p>Comprueba tu conexión e inténtalo nuevamente.</p><button type="button" onClick={refresh}>Reintentar</button></div> : <div className="routeInboxList">{pageRoutes.length ? pageRoutes.map((route) => {
      const isReceive = route.state === "derivado";
      const isDerive = activeForDerivation.has(route.state ?? "");
      return <article className="routeInboxRow" key={route.code}>
        <span className={`routeStateGlyph ${isReceive ? "incoming" : isDerive ? "outgoing" : "history"}`}><RoutePanelIcon kind={isReceive ? "incoming" : isDerive ? "working" : "archive"} size={22} /></span>
        <div className="routeInboxIdentity"><div><b>{route.code}</b>{["alta", "urgente"].includes(route.priority ?? "") && <span className={`routePriority ${route.priority}`}>{route.priority}</span>}</div><strong>{route.title}</strong><small>{route.sender}</small></div>
        <div className="routeInboxUnit"><strong>{route.unit}</strong></div>
        <div className="routeInboxStatus"><span className={route.tone}>{isReceive ? "Pendiente de recibir" : route.status}</span><small>{route.due}</small></div>
        <button className="routeRowAction" onClick={() => openDetail(route.id)}>{route.assignedToCurrentUnit === false ? "Seguimiento" : isReceive && access.hasPermission("sigem.routes.receive") ? "Recibir" : isDerive && availableRouteActions(route.state ?? "", access.hasPermission).length ? "Gestionar" : "Ver detalle"}<UiIcon name="chevron" size={15} /></button>
      </article>;
    }) : <div className="routeEmpty"><div className="routeEmptyArt"><svg width="100" height="100" viewBox="0 0 100 100" fill="none" aria-hidden="true"><circle cx="50" cy="50" r="45" fill="#f1f5f1" /><rect x="25" y="22" width="43" height="57" rx="7" transform="rotate(-9 25 22)" fill="#e3ece4" /><rect x="32" y="19" width="43" height="58" rx="7" fill="white" stroke="#b7cbbd" strokeWidth="1.3" /><path d="M43 34h20M43 43h20M43 52h12" stroke="#b7cbbd" strokeWidth="2" strokeLinecap="round" /><circle cx="72" cy="71" r="15" fill="#315d43" /><path d="m65 71 5 5 9-10" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg></div><h3>{search || scopedStatus !== "todos" ? "Sin coincidencias" : filter === "recibir" ? "Todo recibido" : "Todo al día"}</h3><p>{search || scopedStatus !== "todos" ? "Prueba otro texto o cambia el filtro de estado." : emptyMessage}</p></div>}</div>}</section>

    {!loading && !loadError && pageCount > 1 && <nav className="routePagination" aria-label="Páginas de expedientes"><button disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)}>Anterior</button><span>Página {currentPage} de {pageCount}</span><button disabled={currentPage === pageCount} onClick={() => setPage(currentPage + 1)}>Siguiente</button></nav>}

    </div>

    {detailLoading && <div className="modalBackdrop"><section className="routeModal"><p className="loadingState">Abriendo expediente…</p></section></div>}
    {selected && <div className="modalBackdrop routeDetailBackdrop no-print" role="presentation" onMouseDown={(event) => { if (!submitting && event.target === event.currentTarget) setSelected(null); }}><section className="routeDetail" role="dialog" aria-modal="true" aria-labelledby="route-detail-title">
      <header className="routeDetailHeader"><div><span>{selected.code}</span><h2 id="route-detail-title">{selected.title}</h2><p>{selected.sender} · {currentUnit}</p></div><div className="routeDetailHeaderActions"><button className="routePrintButton" onClick={() => window.print()} disabled={!selectedIsInternal && !qrDataUrl}><UiIcon name="document" size={17} />{selectedIsInternal || qrDataUrl ? "Imprimir hoja" : "Preparando QR…"}</button><button disabled={submitting} onClick={() => setSelected(null)} aria-label="Cerrar expediente">×</button></div></header>
      <div className="routeSummary"><span className={selected.tone}>{selected.status}</span><div><small>Consignatario</small><strong>{selected.consignee || "No consignado"}</strong></div><div><small>Plazo</small><strong>{selected.due}</strong></div><div><small>Prioridad</small><strong>{selected.priority || "Normal"}</strong></div><div><small>Registrado</small><strong>{prettyDate(selected.createdAt)}</strong></div></div>
      {selected.description && <p className="routeDescription">{selected.description}</p>}
      {notice && <p className="formSuccess" role="status">{notice}</p>}
      {error && <p className="formError" role="alert">{error}</p>}
      <div className="routeDetailGrid">
        <div>
          <RouteProcessPanel key={selected.id} route={selected} canWork={canWork} onUpdated={setSelected} onOpen={(id) => void openDetail(id)} />
          <section className="routeSection"><div className="routeSectionTitle"><div><span>RECORRIDO</span><h3>Recepciones y derivaciones</h3></div><b>{selected.derivations.length} movimiento{selected.derivations.length === 1 ? "" : "s"}</b></div>{selected.derivations.length ? <div className="routeHandoffs">{selected.derivations.map((movement, index) => <article key={movement.id}><span>{selected.derivations.length - index}</span><div><strong>{movement.originUnit || "Secretaría General"} <b>→</b> {movement.destinationUnit}</strong><small>Derivada: {prettyDate(movement.derivedAt)}{movement.receivedAt ? ` · Recibida: ${prettyDate(movement.receivedAt)}` : ""}</small>{movement.note && <p>{movement.note}</p>}</div><em className={movement.state}>{derivationStateLabel(movement.state)}</em></article>)}</div> : <p className="emptyState">Registrada en Secretaría General. Pendiente de revisión y orden para su primera derivación.</p>}</section>
          <details className="routeSection routeHistoryDisclosure"><summary>Historial del trámite <span>{selected.events.length} registros</span></summary><div className="routeTimeline">{selected.events.map((item) => <article key={item.id}><i /><div><strong>{item.title}</strong><span>{prettyDate(item.createdAt)}{item.actorName ? ` · ${item.actorName}` : ""}</span>{item.description && <p>{item.description}</p>}<small>{item.unit || "Sistema"} · {item.public ? "Visible al ciudadano" : "Uso interno"}</small></div></article>)}</div></details>
          <section className="routeSection"><h3>Documentos adjuntos</h3>{selected.attachments.length ? <div className="attachmentList">{selected.attachments.map((file) => <button key={file.id} onClick={() => downloadAttachment(file)}><span><UiIcon name="document" size={18} /></span><div><strong>{file.name}</strong><small>{Math.ceil(file.size / 1024)} KB · {file.public ? "Público" : "Interno"}</small></div><b>Descargar</b></button>)}</div> : <p className="emptyState">Aún no hay documentos adjuntos.</p>}{canWork && access.hasPermission("sigem.routes.update") ? <form className="attachmentForm" onSubmit={uploadAttachment}><input type="file" name="file" required accept=".pdf,.doc,.docx,.xls,.xlsx,.jpg,.jpeg,.png" />{!selectedIsInternal && <label><input type="checkbox" name="public" /> Visible en seguimiento ciudadano</label>}<button className="primaryAction" disabled={submitting}>Adjuntar</button></form> : null}</section>
        </div>
        <aside className="routeActions"><div className="routeActionHeading"><span>{state === "derivado" ? "PASO 1" : isInitialReview ? "REVISIÓN Y ORDEN" : activeForDerivation.has(state) ? "PASO 2" : "EXPEDIENTE"}</span><h3>{allowedActions.length ? actionTitle : "Consulta del expediente"}</h3><p hidden={!allowedActions.length}>{action === "receive" ? "Confirma que tu unidad tiene físicamente la documentación." : action === "derive" ? isInitialReview ? "Deriva únicamente después de que el alcalde o el Secretario Municipal indiquen el destino y la instrucción en la hoja física." : "Selecciona el siguiente destino e indica la instrucción." : "Registra la actuación realizada sobre el trámite."}</p></div>{allowedActions.length ? <form key={`${selected.id}-${action}`} onSubmit={submitAction}><fieldset disabled={submitting}>{allowedActions.length > 1 && <label>Operación<select value={action} onChange={(event) => setAction(event.target.value)}>{allowedActions.map((item) => <option value={item.value} key={item.value}>{item.label}</option>)}</select></label>}{action === "derive" && <label>Unidad de destino<select name="destinationUnitId" required defaultValue=""><option value="" disabled>Selecciona una unidad</option>{selected.units.filter((unit) => unit.id !== selected.currentUnitId).map((unit) => <option value={unit.id} key={unit.id}>{unit.name}</option>)}</select></label>}{action === "deadline" && <label>Nueva fecha límite<input name="dueAt" type="date" required /></label>}<label>{action === "derive" ? "Instrucción" : action === "receive" ? "Observación (opcional)" : "Detalle"}<textarea name="description" rows={4} required={descriptionRequired} minLength={descriptionRequired ? 5 : undefined} placeholder={action === "derive" ? "Ej.: Proceder, emitir informe y seguir trámite" : action === "receive" ? "Estado de la documentación recibida" : "Describe la actuación, instrucción o resultado"} /></label>{!selectedIsInternal && !["receive", "derive", "deadline", "archive", "reopen"].includes(action) && <label className="inlineCheck"><input type="checkbox" name="public" defaultChecked={action === "close"} /> Mostrar este movimiento al ciudadano</label>}<button className="primaryAction routeSubmitAction" disabled={submitting}>{submitting ? "Guardando…" : action === "receive" ? "Confirmar recepción" : action === "derive" ? isInitialReview ? "Registrar primera derivación →" : "Derivar trámite →" : "Guardar movimiento"}</button></fieldset></form> : <p className="emptyState">{hasCurrentUnitAccess ? "No hay acciones disponibles para este estado." : "Este expediente ya está en otra unidad. Puedes consultar su historial, pero solamente la unidad actual puede modificarlo."}</p>}<div className="routeContact"><h4>{selectedIsInternal ? "Origen interno" : "Datos del remitente"}</h4><span>{selected.sender}</span>{selected.senderPhone && <span>Teléfono: {selected.senderPhone}</span>}{selected.senderEmail && <span>{selected.senderEmail}</span>}</div></aside>
      </div>
      <RoutePrintSheet route={selected} qrDataUrl={qrDataUrl} />
    </section></div>}
  </section>;
}

export function RouteCreateModal({ mode, close, succeed, createdCode }: { mode: "form" | "success"; close: () => void; succeed: (code: string) => void; createdCode: string }) {
  const access = useAccess();
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [requestType, setRequestType] = useState<RouteItem["type"]>("solicitud_externa");
  const isInternalCommunication = requestType === "comunicacion_interna";
  const { options, error: optionsError } = useRouteRegistration();
  const [purpose, setPurpose] = useState<RoutePurpose>("general");
  const [requestingUnitId, setRequestingUnitId] = useState("");
  const [createdItem, setCreatedItem] = useState<{ id: string; code: string } | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (createdItem) { succeed(createdItem.code); return; }
    setSubmitting(true);
    setError("");
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const token = access.session?.access_token ?? "";
    try {
      const response = await fetch("/api/hojas-ruta", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          remitente: form.get("remitente"), consignatario: form.get("consignatario"), telefono: form.get("telefono"), email: form.get("email"),
          asunto: form.get("asunto"), tipo: purpose === "general" ? form.get("tipo") : "comunicacion_interna", prioridad: form.get("prioridad"),
          purpose, requestingUnitId: requestingUnitId || undefined, procurementId: form.get("procurementId") || undefined, parentRouteCode: form.get("parentRouteCode") || undefined, reference: form.get("reference"),
        }),
      });
      const data = (await response.json()) as { item?: { id: string; code: string }; error?: string };
      if (!response.ok || !data.item) throw new Error(data.error || "No se pudo registrar la hoja de ruta.");
      setCreatedItem(data.item);
      const file = form.get("file");
      if (file instanceof File && file.size > 0) {
        const upload = new FormData();
        upload.set("file", file);
        if (!isInternalCommunication) upload.set("public", "true");
        const uploadResponse = await fetch(`/api/hojas-ruta/${data.item.id}/adjuntos`, { method: "POST", headers: { Authorization: `Bearer ${token}` }, body: upload });
        const uploadData = (await uploadResponse.json()) as { error?: string };
        if (!uploadResponse.ok) throw new Error(`La hoja fue creada, pero el adjunto falló: ${uploadData.error || "revisa el archivo"}.`);
      }
      succeed(data.item.code);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No se pudo registrar la hoja de ruta.");
    } finally {
      setSubmitting(false);
    }
  }

  return <div className="modalBackdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) close(); }}>
    {mode === "success" ? <section className="routeModal successModal" role="dialog" aria-modal="true" aria-labelledby="success-title"><div className="successMark">✓</div><h2 id="success-title">Hoja de ruta registrada</h2><p>Se creó el expediente <strong>{createdCode}</strong> en {options?.units.find((unit) => unit.id === options.registrar?.unitId)?.name ?? "la oficina de registro"}. Quedó <b>listo para derivar</b> después de la revisión y orden del alcalde o del Secretario Municipal.</p><button className="primaryAction" onClick={close}>Ver pendientes de derivar</button></section>
      : <form className="routeModal" onSubmit={submit} role="dialog" aria-modal="true" aria-labelledby="route-title">
        <header className="modalHeader"><div><span>SECRETARÍA GENERAL · REGISTRO</span><h2 id="route-title">Nueva hoja de ruta</h2><p>Primero selecciona el tipo de documento. El formulario y la visibilidad se configuran automáticamente.</p></div><button type="button" onClick={close} aria-label="Cerrar">×</button></header>

        {optionsError && <p className="formError">{optionsError}</p>}
        <label>Proceso<select value={purpose} onChange={(event) => { const value = event.target.value as RoutePurpose; setPurpose(value); if (value !== "general") setRequestType("comunicacion_interna"); }}><option value="general">Trámite general</option>{options?.registrar?.office === "rpa" && <option value="contratacion">Inicio de contratación</option>}{options?.registrar?.office === "gabinete" && <option value="pago">Solicitud de pago vinculada</option>}</select></label>
        {purpose !== "general" && <div className="routeProcessRegistration">{purpose === "contratacion" ? <><label>Unidad solicitante<select value={requestingUnitId} onChange={(event) => setRequestingUnitId(event.target.value)} required><option value="">Selecciona una unidad</option>{options?.units.map((unit) => <option value={unit.id} key={unit.id}>{unit.name}</option>)}</select></label><label>Proceso en Contrataciones (opcional)<select name="procurementId" key={requestingUnitId}><option value="">Vincular después</option>{options?.procurements.filter((item) => item.unitId === requestingUnitId).map((item) => <option value={item.id} key={item.id}>{item.code} · {item.title}</option>)}</select></label></> : <label>Código HR de contratación de origen<input name="parentRouteCode" required maxLength={24} placeholder="HR-2026-00001" /><small>La unidad solicitante se toma del origen. Debe tener conformidad registrada.</small></label>}<label>{purpose === "contratacion" ? "Certificación presupuestaria" : "Referencia de la solicitud de pago"}<textarea name="reference" required minLength={5} maxLength={2000} rows={2} placeholder="Número, fecha y referencia del documento" /></label></div>}
        <fieldset className="routeTypePicker" hidden={purpose !== "general"}>
          <legend>Tipo de solicitud</legend>
          <div>
            <div className={`routeTypeOption ${requestType === "solicitud_externa" ? "selected" : ""}`}><input id="route-type-external" type="radio" name="tipo" value="solicitud_externa" checked={requestType === "solicitud_externa"} onChange={() => setRequestType("solicitud_externa")} /><label htmlFor="route-type-external"><strong>Solicitud externa</strong><small>Trámite presentado por una persona o institución</small></label></div>
            <div className={`routeTypeOption ${requestType === "solicitud_audiencia" ? "selected" : ""}`}><input id="route-type-audience" type="radio" name="tipo" value="solicitud_audiencia" checked={requestType === "solicitud_audiencia"} onChange={() => setRequestType("solicitud_audiencia")} /><label htmlFor="route-type-audience"><strong>Solicitud de audiencia</strong><small>Pedido de reunión o atención con una autoridad</small></label></div>
            <div className={`routeTypeOption ${requestType === "comunicacion_interna" ? "selected" : ""}`}><input id="route-type-internal" type="radio" name="tipo" value="comunicacion_interna" checked={requestType === "comunicacion_interna"} onChange={() => setRequestType("comunicacion_interna")} /><label htmlFor="route-type-internal"><strong>Comunicación interna</strong><small>Documento exclusivo para servidores públicos del GAMCC</small></label></div>
          </div>
        </fieldset>

        <p className={`routeVisibilityNotice ${isInternalCommunication ? "internal" : "public"}`}>
          <UiIcon name={isInternalCommunication ? "lock" : "external"} size={17} />
          <span>{isInternalCommunication ? <><strong>Uso interno.</strong> No aparecerá en el seguimiento público y sus documentos permanecerán restringidos a usuarios autorizados del GAMCC.</> : <><strong>Seguimiento ciudadano automático.</strong> El trámite y su documento inicial podrán consultarse mediante el código de seguimiento.</>}</span>
        </p>

        <label>{isInternalCommunication ? "Unidad o servidor remitente" : "Remitente"}<input name="remitente" required maxLength={220} placeholder={isInternalCommunication ? "Nombre del área o servidor público" : "Nombre de la persona o institución"} /></label>
        {!isInternalCommunication && <div className="formGrid"><label>Número de teléfono<input name="telefono" required maxLength={40} inputMode="tel" placeholder="Teléfono o celular" /></label><label>Correo electrónico (opcional)<input name="email" type="email" maxLength={180} placeholder="correo@ejemplo.com" /></label></div>}
        <label>Consignatario<input name="consignatario" required maxLength={220} placeholder="Ej.: Alcalde Municipal o Secretario Municipal" /><small className="fieldHelp">Indica a quién está dirigido el documento; esto no genera una derivación.</small></label>
        <label>Asunto<input name="asunto" required maxLength={300} placeholder="Resumen principal del trámite" /></label>
        <label>Prioridad<select name="prioridad" defaultValue="normal"><option value="baja">Baja</option><option value="normal">Normal</option><option value="alta">Alta</option><option value="urgente">Urgente</option></select></label>
        <label>Documento inicial (opcional)<input name="file" type="file" accept=".pdf,.doc,.docx,.xls,.xlsx,.jpg,.jpeg,.png" /></label>
        <p className="routeRegistrationNote">Se registrará en {options?.units.find((unit) => unit.id === options.registrar?.unitId)?.name ?? "tu oficina"}. La primera derivación se realiza desde <strong>En gestión</strong>.</p>
        {error && <p className="formError" role="alert">{error}</p>}{createdItem && <p>La hoja {createdItem.code} ya está registrada. Puedes continuar y adjuntar el documento desde su expediente.</p>}
        <div className="modalActions"><button type="button" onClick={close}>Cancelar</button><button className="primaryAction" type="submit" disabled={submitting || !options?.registrar}>{submitting ? "Registrando…" : createdItem ? "Continuar al expediente" : "Registrar hoja de ruta →"}</button></div>
      </form>}
  </div>;
}
