import { NextRequest, NextResponse } from "next/server";
import { AccessDeniedError, authorizeRequest, scopedMunicipalUnitIds } from "../../../../../db/access-control";
import { obtenerDetalleHojaRuta, HojaRutaAccessError } from "../../../../../db/hojas-ruta";
import { routeRegistrar } from "../../../../../db/route-processes";
import { issueRouteTracking, revokeRouteTracking } from "../../../../../db/route-tracking";
async function manage(request: NextRequest, params: Promise<{ id: string }>, revoke: boolean) {
  try {
    const { context } = await authorizeRequest(request, "sigem.routes.read");
    if (!await routeRegistrar(context.profile.id)) throw new AccessDeniedError("Solo Secretaría puede habilitar o retirar códigos de consulta.");
    const { id } = await params;
    if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "Expediente no válido." }, { status: 400 });
    await obtenerDetalleHojaRuta(id, scopedMunicipalUnitIds(context));
    const actor = { userId: context.profile.id, name: context.profile.fullName };
    if (revoke) { await revokeRouteTracking(id, actor); return NextResponse.json({ active: false }); }
    const code = await issueRouteTracking(id, actor);
    return NextResponse.json({ code, active: true }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof AccessDeniedError) return NextResponse.json({ error: error.message }, { status: error.status });
    if (error instanceof HojaRutaAccessError) return NextResponse.json({ error: error.message }, { status: 403 });
    console.error("Error al administrar consulta externa", error);
    return NextResponse.json({ error: "No se pudo actualizar el código de consulta." }, { status: 503 });
  }
}
export const POST = (request: NextRequest, { params }: { params: Promise<{ id: string }> }) => manage(request, params, false);
export const DELETE = (request: NextRequest, { params }: { params: Promise<{ id: string }> }) => manage(request, params, true);
