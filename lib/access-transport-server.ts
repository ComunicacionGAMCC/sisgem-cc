import { accessTransportTarget } from "./access-transport";

type TransportOptions = { upstreamUrl: string; publishableKey: string; fetcher?: typeof fetch };
const noStore = { "Cache-Control": "private, no-store, max-age=0", Pragma: "no-cache" };
function isPublicKey(key: string) {
  if (key.startsWith("sb_publishable_")) return true;
  try { return JSON.parse(Buffer.from(key.split(".")[1], "base64url").toString("utf8")).role === "anon"; } catch { return false; }
}
function errorResponse(message: string, status: number) {
  return Response.json({ message, error: message }, { status, headers: noStore });
}

export async function forwardAccessRequest(request: Request, path: string[], options: TransportOptions) {
  const siteOrigin = new URL(request.url).origin;
  const sourceOrigin = request.headers.get("Origin");
  if ((sourceOrigin && sourceOrigin !== siteOrigin) || request.headers.get("Sec-Fetch-Site") === "cross-site") return errorResponse("Origen no permitido.", 403);
  const target = accessTransportTarget(request.method, path, new URL(request.url).searchParams, siteOrigin);
  if (!target) return errorResponse("Esta operación de acceso no está habilitada.", 403);
  const bearer = request.headers.get("Authorization");
  const userBearer = bearer && /^Bearer [A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/i.test(bearer) ? bearer : null;
  if (!target.publicAccess && !userBearer) return errorResponse("Debes iniciar sesión.", 401);
  if (!isPublicKey(options.publishableKey)) return errorResponse("El servicio de acceso no está configurado.", 503);
  let body: Uint8Array | undefined;
  if (!["GET", "HEAD"].includes(request.method) && request.body) {
    if (!request.headers.get("Content-Type")?.toLowerCase().startsWith("application/json")) return errorResponse("Envía los datos en formato JSON.", 415);
    const reader = request.body.getReader();
    const chunks: Uint8Array[] = [];
    let length = 0;
    while (true) {
      const next = await reader.read();
      if (next.done) break;
      length += next.value.byteLength;
      if (length > 16384) { await reader.cancel(); return errorResponse("La solicitud es demasiado grande.", 413); }
      chunks.push(next.value);
    }
    body = new Uint8Array(length);
    let offset = 0;
    for (const chunk of chunks) { body.set(chunk, offset); offset += chunk.byteLength; }
  }
  const headers = new Headers({ apikey: options.publishableKey, "Content-Type": "application/json", "X-Client-Info": "sigem-compatible-access" });
  if (userBearer) headers.set("Authorization", userBearer);
  const apiVersion = request.headers.get("X-Supabase-Api-Version");
  if (apiVersion && /^\d{4}-\d{2}-\d{2}$/.test(apiVersion)) headers.set("X-Supabase-Api-Version", apiVersion);
  const upstream = new URL(options.upstreamUrl);
  if (upstream.protocol !== "https:") return errorResponse("El servicio requiere una conexión segura.", 503);
  const url = new URL(target.path, upstream.origin);
  url.search = target.search;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 20000);
  try {
    const response = await (options.fetcher ?? fetch)(url, { method: request.method, headers, body: body as BodyInit | undefined, cache: "no-store", redirect: "manual", signal: controller.signal });
    if (response.status >= 300 && response.status < 400) return errorResponse("No se pudo conectar con el servicio de acceso.", 502);
    const responseHeaders = new Headers(noStore);
    for (const key of ["Content-Type", "Retry-After", "X-Supabase-Api-Version"]) {
      const value = response.headers.get(key);
      if (value) responseHeaders.set(key, value);
    }
    return new Response([204, 205].includes(response.status) ? null : await response.arrayBuffer(), { status: response.status, headers: responseHeaders });
  } catch {
    return errorResponse("El servicio de acceso no respondió. Vuelve a intentarlo.", 503);
  } finally { clearTimeout(timeout); }
}
