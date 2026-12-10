import type { RouteDetail } from "./hojas-ruta";

function registrationDate(value?: string) {
  return value ? new Intl.DateTimeFormat("es-BO", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "America/La_Paz" }).format(new Date(value)) : "Sin fecha";
}

export function RoutePrintSheet({ route }: { route: RouteDetail }) {
  const compact = route.title.length > 180 || route.sender.length > 100 || (route.process?.requestingUnitName?.length ?? 0) > 90;
  return <article className={`routePrintSheet${compact ? " routePrintCompact" : ""}`} aria-hidden="true">
    <header className="routePrintHeader">
      <img className="routePrintBrand" src="/marca-cuatro-canadas.png" width={1765} height={891} alt="Cuatro Cañadas · Capital Soyera de Bolivia" />
      <div className="routePrintTitle"><span>GOBIERNO AUTÓNOMO MUNICIPAL</span><h1>Hoja de ruta</h1><strong>{route.code}</strong><small>Registro · {registrationDate(route.createdAt)}</small></div>
    </header>
    <section className="routePrintData">
      <div className="routePrintConsignee"><small>DESTINATARIO</small><strong>{route.consignee || "JOHAN BERGEN FRIESEN ALCALDE MUNICIPAL"}</strong></div>
      <div className="routePrintSender"><small>REMITENTE</small><strong>{route.sender}</strong></div>
      <div className="routePrintUnit"><small>UNIDAD SOLICITANTE</small><strong>{route.process?.requestingUnitName || "—"}</strong></div>
      <div className="routePrintSubject"><small>ASUNTO</small><strong>{route.title}</strong></div>
      {route.process?.parent && <div className="routePrintLinked"><small>HOJA VINCULADA</small><strong>{route.process.parent.code}</strong></div>}
    </section>
    <section className="routePrintMovements">
      <div className="routePrintSectionTitle">RECORRIDO INSTITUCIONAL</div>
      {Array.from({ length: 4 }, (_, index) => <div className="routePrintRow" key={index}>
        <section className="routePrintReception">
          <h2><b>{String(index + 1).padStart(2, "0")}</b> Recepción</h2>
          <div className="routePrintWriting"><span>Unidad</span><i /></div>
          <div className="routePrintDateTime"><span>Fecha <i /></span><span>Hora <i /></span></div>
          <div className="routePrintStamp"><span>Sello y firma de recepción</span></div>
        </section>
        <section className="routePrintDestination">
          <h2>Derivación</h2>
          <div className="routePrintWriting"><span>A</span><i /></div>
          <div className="routePrintInstruction"><span>Instrucción</span><div>{["Proceder", "Emitir informe", "Seguir trámite", "Otro"].map((instruction) => <span key={instruction}><i />{instruction}</span>)}</div><i className="routePrintInstructionLine" /></div>
          <div className="routePrintDeriveBottom"><div className="routePrintDateTime"><span>Fecha <i /></span><span>Hora <i /></span></div><div className="routePrintStamp"><span>Sello y firma</span></div></div>
        </section>
      </div>)}
    </section>
    <footer className="routePrintFooter"><span>{route.code}</span><span>GAMCC · Gestión documental</span></footer>
  </article>;
}
