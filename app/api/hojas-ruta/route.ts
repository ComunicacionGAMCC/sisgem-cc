import { normalizeRouteRegistration } from "../../../lib/route-registration";
import { NextRequest, NextResponse } from "next/server";
import { routeRegistrar } from "../../../db/route-processes";
import {
  crearHojaDeRuta,
  listarHojasDeRuta,
  type FiltroHojas,
} from "../../../db/hojas-ruta";
import {
  AccessDeniedError,
  authorizeRequest,
  scopedMunicipalUnitIds,
} from "../../../db/access-control";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const { context } = await authorizeRequest(request, "sigem.routes.read");
    const buscar = request.nextUrl.searchParams.get("buscar") ?? "";
    const filtroParam = request.nextUrl.searchParams.get("filtro") ?? "todos";
    const filtro: FiltroHojas = ["todos", "pendientes", "finalizados"].includes(filtroParam)
      ? (filtroParam as FiltroHojas)
      : "todos";
    const items = await listarHojasDeRuta({
      buscar,
      filtro,
      unidadIds: scopedMunicipalUnitIds(context),
    });
    return NextResponse.json({ items });
  } catch (error) {
    if (error instanceof AccessDeniedError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("No se pudieron listar las hojas de ruta", error);
    return NextResponse.json({ error: "Base de datos no disponible." }, { status: 503 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const { context } = await authorizeRequest(request, "sigem.routes.create");
    const registration = await routeRegistrar(context.profile.id);
    if (!registration) return NextResponse.json({ error: "Solo las dos secretarias habilitadas pueden registrar hojas de ruta." }, { status: 403 });
    const body = normalizeRouteRegistration(await request.json());
    const item = await crearHojaDeRuta(body, {
      userId: context.profile.id,
      name: context.profile.fullName,
    }, { unitId: registration.unitId, office: registration.office });

    return NextResponse.json({ item }, { status: 201 });
  } catch (error) {
    if (error instanceof AccessDeniedError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("No se pudo crear la hoja de ruta", error);
    const message = error instanceof Error ? error.message : "No se pudo registrar la hoja de ruta.";
    const known = /^(El |La |Selecciona |Registra |Solo |La oficina|Remitente)/.test(message) && !/query:|insert |select |update /i.test(message);
    return NextResponse.json(
      { error: known ? message : "No se pudo registrar la hoja de ruta." },
      { status: known ? 400 : 500 },
    );
  }
}
