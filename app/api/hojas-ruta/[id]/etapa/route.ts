import { NextRequest, NextResponse } from "next/server";
import { AccessDeniedError, authorizeRequest, scopedMunicipalUnitIds } from "../../../../../db/access-control";
import { advanceRouteProcess, linkRouteProcurement } from "../../../../../db/route-processes";
import { obtenerDetalleHojaRuta } from "../../../../../db/hojas-ruta";
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { context } = await authorizeRequest(request, "sigem.routes.update");
    const { id } = await params;
    if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "Expediente no válido." }, { status: 400 });
    const body = await request.json();
    if (body.kind === "link") {
      if (typeof body.code !== "string" || body.code.length > 24) return NextResponse.json({ error: "Código de contratación no válido." }, { status: 400 });
      const scope = scopedMunicipalUnitIds(context);
      await linkRouteProcurement(id, body.code, { userId: context.profile.id, name: context.profile.fullName }, scope);
      return NextResponse.json({ item: await obtenerDetalleHojaRuta(id, scope) });
    }
    if (![body.stage, body.expectedStage, body.reference].every((item) => typeof item === "string") || body.reference.length > 2000) return NextResponse.json({ error: "Completa la etapa y referencia documental." }, { status: 400 });
    const scope = scopedMunicipalUnitIds(context);
    await advanceRouteProcess(id, body, { userId: context.profile.id, name: context.profile.fullName }, scope);
    return NextResponse.json({ item: await obtenerDetalleHojaRuta(id, scope) });
  } catch (error) {
    if (error instanceof AccessDeniedError) return NextResponse.json({ error: error.message }, { status: error.status });
    const message = error instanceof Error ? error.message : "No se pudo registrar la etapa.";
    const known = /expediente|etapa|recepci|referencia|proceso|completa|unidad/i.test(message) && !/query:|select |insert |update /i.test(message);
    if (!known) console.error("Error de etapa documental", error);
    return NextResponse.json({ error: known ? message : "No se pudo registrar la etapa." }, { status: known ? 409 : 500 });
  }
}
