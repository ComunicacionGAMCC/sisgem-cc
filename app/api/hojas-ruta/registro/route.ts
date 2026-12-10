import { NextRequest, NextResponse } from "next/server";
import { AccessDeniedError, authorizeRequest, scopedMunicipalUnitIds } from "../../../../db/access-control";
import { routeRegistrationOptions } from "../../../../db/route-processes";
export const dynamic = "force-dynamic";
export async function GET(request: NextRequest) {
  try {
    const { context } = await authorizeRequest(request, "sigem.routes.read");
    const data = await routeRegistrationOptions(context.profile.id, scopedMunicipalUnitIds(context));
    return NextResponse.json(data, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof AccessDeniedError) return NextResponse.json({ error: error.message }, { status: error.status });
    console.error("No se pudo cargar el registro de hojas", error);
    return NextResponse.json({ error: "No se pudo cargar la configuración de registro." }, { status: 503 });
  }
}
