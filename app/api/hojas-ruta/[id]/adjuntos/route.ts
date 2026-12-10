import { NextRequest, NextResponse } from "next/server";
import { AccessDeniedError, authorizeRequest } from "../../../../../db/access-control";

export async function POST(request: NextRequest) {
  try {
    await authorizeRequest(request, "sigem.routes.update");
    return NextResponse.json({ error: "La carga de documentos no está habilitada en esta etapa de SIGEM." }, { status: 403 });
  } catch (error) {
    if (error instanceof AccessDeniedError) return NextResponse.json({ error: error.message }, { status: error.status });
    return NextResponse.json({ error: "No se pudo verificar el acceso." }, { status: 503 });
  }
}
