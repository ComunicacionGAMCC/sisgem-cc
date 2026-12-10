"use client";

import QRCode from "qrcode";
import { useRouteDialog } from "./use-route-dialog";
import { RouteCreateButton, RouteTrackingPanel, useRouteRegistration } from "./route-process";
import type { getRouteProcess } from "../db/route-processes";
import { availableRouteActions, routeBelongsInTray } from "../lib/route-workflow";
import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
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
  externalTrackingEnabled: boolean;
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
  openRouteModal, filter, setFilter, search, setSearch, visibleRoutes, allRoutes, loading, refresh, loadError = false, requestedRouteId, onRouteOpened,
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
  requestedRouteId?: string;
  onRouteOpened?: () => void;
  refresh: () => void;
}) {
  const access = useAccess();
  const [detailTab, setDetailTab] = useState<"recorrido" | "documentos" | "historial">("recorrido");
  const [selected, setSelected] = useState<RouteDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [requestedAction, setAction] = useState("act");
  const [submitting, setSubmitting] = useState(false);
  const [generatedQr, setGeneratedQr] = useState<{ code: string; dataUrl: string } | null>(null);
  const detailRequest = useRef(0);
  const detailDialog = useRef<HTMLElement>(null);
  const closeDetail = useCallback(() => setSelected(null), []);
  useRouteDialog(detailDialog, !!selected, closeDetail, submitting);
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

  const openDetail = useCallback(async (id?: string) => {
    if (!id || submitting) return;
    const requestId = ++detailRequest.current;
    setSelected(null);
    setDetailTab("recorrido");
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
  }, [access.hasPermission, submitting, token]);

  useEffect(() => {
    if (!requestedRouteId) return;
    const timer = setTimeout(() => { void openDetail(requestedRouteId); onRouteOpened?.(); }, 0);
    return () => clearTimeout(timer);
  }, [requestedRouteId, onRouteOpened, openDetail]);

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
  const allowedActions = hasCurrentUnitAccess ? availableRouteActions(state, access.hasPermission) : [];
  const action = allowedActions.some((item) => item.value === requestedAction) ? requestedAction : allowedActions[0]?.value ?? "";
  const descriptionRequired = ["derive", "act", "observe", "close", "reopen"].includes(action);
  const isInitialReview = state === "recibido" && selected?.derivations.length === 0;
  const actionTitle = allowedActions.find((item) => item.value === action)?.label ?? "Gestionar expediente";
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
    <div className="moduleTitle"><div><h2>Hojas de ruta</h2></div><RouteCreateButton onClick={openRouteModal} /></div>

    <div className="routeWorkspace">
    <nav className="routeInboxTabs" aria-label="Bandejas de hojas de ruta">
      <button aria-pressed={filter === "recibir"} className={filter === "recibir" ? "selected" : ""} onClick={() => changeFilter("recibir")}><span className="routeTabIcon"><RoutePanelIcon kind="incoming" /></span><span><strong>Por recibir</strong></span><b>{porRecibir}</b></button>
      <button aria-pressed={filter === "derivar"} className={filter === "derivar" ? "selected" : ""} onClick={() => changeFilter("derivar")}><span className="routeTabIcon"><RoutePanelIcon kind="working" /></span><span><strong>En gestión</strong></span><b>{porDerivar}</b></button>
      <button aria-pressed={filter === "historial"} className={filter === "historial" ? "selected" : ""} onClick={() => changeFilter("historial")}><span className="routeTabIcon"><RoutePanelIcon kind="archive" /></span><span><strong>Historial</strong></span><b>{allRoutes.length}</b></button>
    </nav>

    <div className="routeControls"><div className="routeSearchBar"><span><UiIcon name="search" size={19} /></span><input aria-label="Buscar por código, asunto o remitente" placeholder="Buscar expediente…" value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} />{search ? <button onClick={() => setSearch("")}>Limpiar</button> : null}</div>
    <div className="routeListToolbar"><div>{filter === "historial" && <label><span className="routeSrOnly">Estado</span><select value={statusFilter} onChange={(event) => { setStatusFilter(event.target.value); setPage(1); }}><option value="todos">Todos los estados</option><option value="recibido">Recibido</option><option value="derivado">Por recibir</option><option value="en_proceso">En proceso</option><option value="observado">Observado</option><option value="finalizado">Finalizado</option><option value="archivado">Archivado</option></select></label>}<label><span className="routeSrOnly">Orden</span><select value={sortOrder} onChange={(event) => { setSortOrder(event.target.value); setPage(1); }}><option value="priority">Prioridad y plazo</option><option value="oldest">Más antiguos</option><option value="newest">Más recientes</option></select></label><button className="routeRefreshButton" type="button" onClick={refresh} disabled={loading} aria-label="Actualizar bandeja" title="Actualizar bandeja"><svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 7v5h-5M4 17v-5h5" /><path d="M6 7a7 7 0 0 1 12-1l2 6M4 12l2 6a7 7 0 0 0 12-1" /></svg></button></div></div></div>
    {error && !selected && <p className="formError" role="alert">{error}</p>}
    <section className="panel routeInboxPanel" aria-live="polite">{loading ? <p className="loadingState">Actualizando hojas de ruta…</p> : loadError ? <div className="routeEmpty" role="alert"><h3>No se pudo cargar la bandeja</h3><p>Comprueba tu conexión e inténtalo nuevamente.</p><button type="button" onClick={refresh}>Reintentar</button></div> : <div className="routeInboxList">{pageRoutes.length ? pageRoutes.map((route) => {
      const isReceive = route.state === "derivado";
      const isDerive = activeForDerivation.has(route.state ?? "");
      return <article className="routeInboxRow" key={route.code}>
        <span className={`routeStateGlyph ${isReceive ? "incoming" : isDerive ? "outgoing" : "history"}`}><RoutePanelIcon kind={isReceive ? "incoming" : isDerive ? "working" : "archive"} size={22} /></span>
        <div className="routeInboxIdentity"><div><b>{route.code}</b>{["alta", "urgente"].includes(route.priority ?? "") && <span className={`routePriority ${route.priority}`}>{route.priority}</span>}</div><strong>{route.title}</strong><small>{route.sender}</small></div>
        <div className="routeInboxUnit"><strong>{route.unit}</strong></div>
        <div className="routeInboxStatus"><span className={route.tone}>{isReceive ? "Pendiente de recibir" : route.status}</span>{route.dueAt && <small>{route.due}</small>}</div>
        <button className="routeRowAction" onClick={() => openDetail(route.id)}>{route.assignedToCurrentUnit === false ? "Seguimiento" : isReceive && access.hasPermission("sigem.routes.receive") ? "Recibir" : isDerive && availableRouteActions(route.state ?? "", access.hasPermission).length ? "Gestionar" : "Ver detalle"}<UiIcon name="chevron" size={15} /></button>
      </article>;
    }) : <div className="routeEmpty"><div className="routeEmptyArt"><svg width="100" height="100" viewBox="0 0 100 100" fill="none" aria-hidden="true"><circle cx="50" cy="50" r="45" fill="#f1f5f1" /><rect x="25" y="22" width="43" height="57" rx="7" transform="rotate(-9 25 22)" fill="#e3ece4" /><rect x="32" y="19" width="43" height="58" rx="7" fill="white" stroke="#b7cbbd" strokeWidth="1.3" /><path d="M43 34h20M43 43h20M43 52h12" stroke="#b7cbbd" strokeWidth="2" strokeLinecap="round" /><circle cx="72" cy="71" r="15" fill="#315d43" /><path d="m65 71 5 5 9-10" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg></div><h3>{search || scopedStatus !== "todos" ? "Sin coincidencias" : filter === "recibir" ? "Todo recibido" : "Todo al día"}</h3><p>{search || scopedStatus !== "todos" ? "Prueba otro texto o cambia el filtro de estado." : emptyMessage}</p></div>}</div>}</section>

    {!loading && !loadError && pageCount > 1 && <nav className="routePagination" aria-label="Páginas de expedientes"><button disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)}>Anterior</button><span>Página {currentPage} de {pageCount}</span><button disabled={currentPage === pageCount} onClick={() => setPage(currentPage + 1)}>Siguiente</button></nav>}

    </div>

    {detailLoading && <div className="modalBackdrop"><section className="routeModal"><p className="loadingState">Abriendo expediente…</p></section></div>}
    {selected && <div className="modalBackdrop routeDetailBackdrop no-print" role="presentation" onMouseDown={(event) => { if (!submitting && event.target === event.currentTarget) setSelected(null); }}><section ref={detailDialog} className="routeDetail" role="dialog" aria-modal="true" aria-labelledby="route-detail-title">
      <header className="routeDetailHeader"><div><span className="routeDetailCode">{selected.code}</span><h2 id="route-detail-title">{selected.title}</h2><p>{selected.sender}</p></div><div className="routeDetailHeaderActions"><button className="routePrintButton" onClick={() => window.print()} disabled={!selectedIsInternal && !qrDataUrl}><UiIcon name="document" size={17} />{selectedIsInternal || qrDataUrl ? "Imprimir hoja" : "Preparando QR…"}</button><button disabled={submitting} onClick={() => setSelected(null)} aria-label="Cerrar expediente">×</button></div></header>
      <div className="routeCustodyBar"><span className="routeCustodyIcon"><UiIcon name="route" size={21} /></span><div><small>UNIDAD ACTUAL</small><strong>{currentUnit}</strong></div><span className={"routeCustodyStatus " + selected.tone}>{state === "derivado" ? "Por recibir" : selected.status}</span></div>
      <details className="routeDetailMetadata"><summary>Datos del expediente<UiIcon name="chevron" size={14} /></summary>      <div className="routeSummary"><span className={selected.tone}>{selected.status}</span><div><small>Dirigido a</small><strong>{selected.consignee || "No consignado"}</strong></div><div><small>Plazo</small><strong>{selected.due}</strong></div><div><small>Prioridad</small><strong>{selected.priority || "Normal"}</strong></div><div><small>Registrado</small><strong>{prettyDate(selected.createdAt)}</strong></div></div></details>
      {selected.description && <p className="routeDescription">{selected.description}</p>}
      {notice && <p className="formSuccess" role="status">{notice}</p>}
      {error && <p className="formError" role="alert">{error}</p>}
      <div className="routeDetailGrid">
        <div>

          <nav className="routeDetailTabs" aria-label="Contenido del expediente">{([{ id: "recorrido", label: "Recorrido" }, { id: "documentos", label: "Documentos" }, { id: "historial", label: "Historial" }] as const).map((tab) => <button type="button" key={tab.id} aria-pressed={detailTab === tab.id} onClick={() => setDetailTab(tab.id)}>{tab.label}{tab.id === "documentos" && selected.attachments.length > 0 && <span>{selected.attachments.length}</span>}</button>)}</nav>
          {detailTab === "recorrido" && <section className="routeSection"><div className="routeSectionTitle"><div><span>RECORRIDO</span><h3>Recepciones y derivaciones</h3></div><b>{selected.derivations.length} movimiento{selected.derivations.length === 1 ? "" : "s"}</b></div>{selected.derivations.length ? <div className="routeHandoffs">{selected.derivations.map((movement, index) => <article key={movement.id}><span>{selected.derivations.length - index}</span><div><strong>{movement.originUnit || "Secretaría General"} <b>→</b> {movement.destinationUnit}</strong><small>Derivada: {prettyDate(movement.derivedAt)}{movement.receivedAt ? ` · Recibida: ${prettyDate(movement.receivedAt)}` : ""}</small>{movement.note && <p>{movement.note}</p>}</div><em className={movement.state}>{derivationStateLabel(movement.state)}</em></article>)}</div> : <p className="emptyState">Pendiente de revisión y primera derivación desde la oficina de registro.</p>}</section>}

          {detailTab === "historial" && <section className="routeSection"><h3>Historial del trámite</h3><div className="routeTimeline">{selected.events.map((item) => <article key={item.id}><i /><div><strong>{item.title}</strong><span>{prettyDate(item.createdAt)}{item.actorName ? ` · ${item.actorName}` : ""}</span>{item.description && <p>{item.description}</p>}<small>{item.unit || "Sistema"} · {item.public ? "Visible al ciudadano" : "Uso interno"}</small></div></article>)}</div></section>}
          {detailTab === "documentos" && <section className="routeSection"><h3>Documentos adjuntos</h3>{selected.attachments.length ? <div className="attachmentList">{selected.attachments.map((file) => <button key={file.id} onClick={() => downloadAttachment(file)}><span><UiIcon name="document" size={18} /></span><div><strong>{file.name}</strong><small>{Math.ceil(file.size / 1024)} KB · {file.public ? "Público" : "Interno"}</small></div><b>Descargar</b></button>)}</div> : <p className="emptyState">Aún no hay documentos adjuntos.</p>}{canWork && access.hasPermission("sigem.routes.update") ? <form className="attachmentForm" onSubmit={uploadAttachment}><input type="file" name="file" required accept=".pdf,.doc,.docx,.xls,.xlsx,.jpg,.jpeg,.png" />{!selectedIsInternal && <label><input type="checkbox" name="public" /> Visible en seguimiento ciudadano</label>}<button className="primaryAction" disabled={submitting}>Adjuntar</button></form> : null}</section>}
          <RouteTrackingPanel key={selected.id} route={selected} onOpen={(id) => void openDetail(id)} />
        </div>
        <aside className="routeActions"><div className="routeActionHeading"><span>SIGUIENTE PASO</span><h3>{allowedActions.length ? actionTitle : "Consulta del expediente"}</h3><p hidden={!allowedActions.length}>{action === "receive" ? "Confirma que tu unidad tiene físicamente la documentación." : action === "derive" ? isInitialReview ? "Revisa la solicitud e indica el destino y la instrucción de la primera derivación." : "Selecciona el siguiente destino e indica la instrucción." : "Registra la actuación realizada sobre el trámite."}</p></div>{allowedActions.length ? <form key={`${selected.id}-${action}`} onSubmit={submitAction}><fieldset disabled={submitting}>{allowedActions.length > 1 && <label>Acción<select value={action} onChange={(event) => setAction(event.target.value)}>{allowedActions.map((item) => <option value={item.value} key={item.value}>{item.label}</option>)}</select></label>}{action === "derive" && <label>Unidad de destino<select name="destinationUnitId" required defaultValue=""><option value="" disabled>Selecciona una unidad</option>{selected.units.filter((unit) => unit.id !== selected.currentUnitId).map((unit) => <option value={unit.id} key={unit.id}>{unit.name}</option>)}</select></label>}{action === "deadline" && <label>Nueva fecha límite<input name="dueAt" type="date" required /></label>}<label>{action === "derive" ? "Instrucción" : action === "receive" ? "Nota de recepción" : "Detalle"}<textarea name="description" rows={3} required={descriptionRequired} minLength={descriptionRequired ? 5 : undefined} placeholder={action === "derive" ? "Ej.: Proceder, emitir informe y seguir trámite" : action === "receive" ? "Estado de la documentación recibida" : "Describe la actuación, instrucción o resultado"} /></label>{!selectedIsInternal && !["receive", "derive", "deadline", "archive", "reopen"].includes(action) && <label className="inlineCheck"><input type="checkbox" name="public" defaultChecked={action === "close"} /> Mostrar este movimiento al ciudadano</label>}<button className="primaryAction routeSubmitAction" disabled={submitting}>{submitting ? "Guardando…" : action === "receive" ? "Confirmar recepción" : action === "derive" ? isInitialReview ? "Derivar expediente" : "Derivar expediente" : "Guardar"}</button></fieldset></form> : <p className="emptyState">{hasCurrentUnitAccess ? "No hay acciones disponibles para este estado." : "Este expediente ya está en otra unidad. Puedes consultar su historial, pero solamente la unidad actual puede modificarlo."}</p>}<div className="routeContact"><h4>{selectedIsInternal ? "Origen interno" : "Datos del remitente"}</h4><span>{selected.sender}</span>{selected.senderPhone && <span>Teléfono: {selected.senderPhone}</span>}{selected.senderEmail && <span>{selected.senderEmail}</span>}</div></aside>
      </div>
      <RoutePrintSheet route={selected} qrDataUrl={qrDataUrl} />
    </section></div>}
  </section>;
}

export function RouteCreateModal({ mode, close, succeed, createdCode, onOpenAgenda }: { mode: "form" | "success"; close: () => void; succeed: (code: string, id?: string) => void; createdCode: string; onOpenAgenda?: () => void }) {
  const access = useAccess();
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const { options, error: optionsError } = useRouteRegistration();
  const [requestingUnitId, setRequestingUnitId] = useState("");
  const dialogRef = useRef<HTMLFormElement>(null);
  const [attachmentName, setAttachmentName] = useState("");
  useRouteDialog(dialogRef, mode === "form", close, submitting);
  const [createdItem, setCreatedItem] = useState<{ id: string; code: string } | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (createdItem) { succeed(createdItem.code, createdItem.id); return; }
    const chosenFile = new FormData(event.currentTarget).get("file");
    if (chosenFile instanceof File && chosenFile.size > 3 * 1024 * 1024) { setError("El documento debe pesar como máximo 3 MB."); return; }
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
          asunto: form.get("asunto"), prioridad: form.get("prioridad"),
          requestingUnitId: requestingUnitId || undefined, parentRouteCode: form.get("parentRouteCode") || undefined,
        }),
      });
      const data = (await response.json()) as { item?: { id: string; code: string }; error?: string };
      if (!response.ok || !data.item) throw new Error(data.error || "No se pudo registrar la hoja de ruta.");
      setCreatedItem(data.item);
      const file = form.get("file");
      if (file instanceof File && file.size > 0) {
        const upload = new FormData();
        upload.set("file", file);
        const uploadResponse = await fetch(`/api/hojas-ruta/${data.item.id}/adjuntos`, { method: "POST", headers: { Authorization: `Bearer ${token}` }, body: upload });
        const uploadData = (await uploadResponse.json()) as { error?: string };
        if (!uploadResponse.ok) throw new Error(`La hoja fue creada, pero el adjunto falló: ${uploadData.error || "revisa el archivo"}.`);
      }
      succeed(data.item.code, data.item.id);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No se pudo registrar la hoja de ruta.");
    } finally {
      setSubmitting(false);
    }
  }

  return <div className="modalBackdrop routeCreateBackdrop" role="presentation" onMouseDown={(event) => { if (!submitting && event.target === event.currentTarget) close(); }}>
    {mode === "success" ? <section className="routeModal successModal" role="dialog" aria-modal="true" aria-labelledby="success-title"><div className="successMark">✓</div><h2 id="success-title">Hoja registrada</h2><p>{createdCode}</p><button className="primaryAction" onClick={close}>Volver a la bandeja</button></section>
      : <form ref={dialogRef} className="routeModal routeCreateDialog" onSubmit={submit} role="dialog" aria-modal="true" aria-labelledby="route-title">
        <header className="routeCreateHeader"><div><span>GESTIÓN DOCUMENTAL</span><h2 id="route-title">Nueva hoja de ruta</h2></div><button type="button" onClick={close} disabled={submitting} aria-label="Cerrar registro">×</button></header>
        <div className="routeCreateBody">
          {optionsError && <p className="formError" role="alert">{optionsError}</p>}
          <label className="routeSubjectLabel">Asunto<textarea data-initial-focus name="asunto" required maxLength={300} rows={2} placeholder="¿Qué se solicita?" disabled={submitting} /></label>
          <div className="routeCreateGrid"><label>Remitente<input name="remitente" required maxLength={220} placeholder="Unidad o persona" disabled={submitting} /></label><label>Dirigido a<input name="consignatario" required maxLength={220} placeholder="Autoridad o destinatario" disabled={submitting} /></label></div>
          <details className="routeAdditionalFields"><summary><span>Información adicional</span><small>Prioridad, unidad y documentos</small><UiIcon name="chevron" size={16} /></summary><div>
            <div className="routeCreateGrid"><label>Unidad solicitante<select value={requestingUnitId} onChange={(event) => setRequestingUnitId(event.target.value)} disabled={submitting}><option value="">Sin unidad asociada</option>{options?.units.map((unit) => <option value={unit.id} key={unit.id}>{unit.name}</option>)}</select></label><label>Prioridad<select name="prioridad" defaultValue="normal" disabled={submitting}><option value="baja">Baja</option><option value="normal">Normal</option><option value="alta">Alta</option><option value="urgente">Urgente</option></select></label></div>
            <label>Hoja relacionada<input name="parentRouteCode" maxLength={24} placeholder="Código HR, si corresponde" disabled={submitting} /></label>
            <label className="routeFilePicker"><UiIcon name="document" size={22} /><span><strong>{attachmentName || "Adjuntar documento"}</strong><small>PDF, Word, Excel o imagen · Hasta 3 MB</small></span><input name="file" type="file" disabled={submitting} aria-label="Adjuntar documento inicial" accept=".pdf,.doc,.docx,.xls,.xlsx,.jpg,.jpeg,.png" onChange={(event) => { const file = event.target.files?.[0]; setAttachmentName(file?.name ?? ""); setError(file && file.size > 3 * 1024 * 1024 ? "El documento debe pesar como máximo 3 MB." : ""); }} /></label>
          </div></details>
          {onOpenAgenda && <button type="button" className="routeAgendaLink" onClick={onOpenAgenda} disabled={submitting}><UiIcon name="calendar" size={16} />Invitaciones y audiencias <span>Abrir agenda ↗</span></button>}
          {error && <p className="formError" role="alert">{error}</p>}{createdItem && <p className="routeSharingHelp">La hoja {createdItem.code} ya fue registrada. Continúa para abrirla.</p>}
        </div>
        <footer className="routeCreateFooter"><span>Código generado automáticamente</span><div><button type="button" onClick={close} disabled={submitting}>Cancelar</button><button className="primaryAction" type="submit" disabled={submitting || !options?.registrar}>{submitting ? "Registrando…" : createdItem ? "Abrir hoja" : "Registrar hoja"}<UiIcon name="chevron" size={16} /></button></div></footer>
      </form>}
  </div>;
}
