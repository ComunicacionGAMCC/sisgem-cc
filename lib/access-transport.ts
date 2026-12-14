export const accessTransportPrefix = "/api/access/transport";

export function needsCompatibleAccess(userAgent: string, search: string) {
  return /Windows NT 6\.[123](?:[;)\s]|$)/i.test(userAgent) || new URLSearchParams(search).get("compat") === "1";
}

export function compatibleAccessFetch(baseUrl: string, siteOrigin: string, fetcher: typeof fetch): typeof fetch {
  const upstreamOrigin = new URL(baseUrl).origin;
  return (input, init) => {
    const url = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url);
    if (url.origin !== upstreamOrigin) return fetcher(input, init);
    const target = `${siteOrigin}${accessTransportPrefix}${url.pathname}${url.search}`;
    return fetcher(typeof input === "string" || input instanceof URL ? target : new Request(target, input), { ...init, cache: "no-store", credentials: "omit" });
  };
}

const publicAuthPaths = new Map([
  ["auth/v1/health", "GET"], ["auth/v1/token", "POST"], ["auth/v1/recover", "POST"],
]);
const protectedAuthPaths = new Map([
  ["auth/v1/user", ["GET", "PUT"]], ["auth/v1/logout", ["POST"]], ["auth/v1/factors", ["GET", "POST"]],
]);
const browserRpcs = new Set(["access_my_context", "access_roles_catalog", "access_list_users", "health_register_patient"]);
const factorPath = /^auth\/v1\/factors\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}(?:\/(?:challenge|verify))?$/i;

export function accessTransportTarget(method: string, parts: string[], query: URLSearchParams, siteOrigin: string) {
  const path = parts.join("/");
  if (parts.some((part) => !part || part.includes("/") || part.includes("\\") || part === "." || part === "..")) return null;
  const publicAccess = publicAuthPaths.get(path) === method;
  let allowed = publicAccess || protectedAuthPaths.get(path)?.includes(method);
  if (factorPath.test(path)) allowed = path.endsWith("/challenge") || path.endsWith("/verify") ? method === "POST" : method === "DELETE";
  if (path.startsWith("rest/v1/rpc/")) allowed = parts.length === 4 && browserRpcs.has(parts[3]) && method === "POST";
  if (!allowed) return null;
  const search = new URLSearchParams();
  for (const [key, value] of query) {
    if (path === "auth/v1/token" && key === "grant_type" && ["password", "refresh_token", "pkce"].includes(value)) search.set(key, value);
    else if (path === "auth/v1/logout" && key === "scope" && ["local", "global", "others"].includes(value)) search.set(key, value);
    else if (path === "auth/v1/recover" && key === "redirect_to") {
      try { if (new URL(value).origin !== siteOrigin) return null; } catch { return null; }
      search.set(key, value);
    } else return null;
  }
  if (path === "auth/v1/token" && !search.has("grant_type")) return null;
  return { path: `/${path}`, search: search.toString(), publicAccess };
}
