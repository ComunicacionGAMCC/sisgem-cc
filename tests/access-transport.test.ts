import assert from "node:assert/strict";
import test from "node:test";
import { compatibleAccessFetch, needsCompatibleAccess } from "../lib/access-transport";
import { forwardAccessRequest } from "../lib/access-transport-server";
const site = "https://sigem.test", upstreamUrl = "https://auth.test", publishableKey = "sb_publishable_fixture", token = "Bearer user.payload.signature";
const req = (path: string, method = "POST", body: unknown = {}, headers: Record<string, string> = {}) => new Request(`${site}/api/access/transport/${path}`, { method, headers: { "Content-Type": "application/json", Origin: site, ...headers }, ...(!["GET", "HEAD"].includes(method) ? { body: JSON.stringify(body) } : {}) });
test("only legacy Windows or an explicit compatibility link uses the compatible transport", () => {
  assert(needsCompatibleAccess("Mozilla/5.0 (Windows NT 6.3; Win64; x64)", ""));
  assert(!needsCompatibleAccess("Mozilla/5.0 (Windows NT 10.0; Win64; x64)", ""));
  assert(needsCompatibleAccess("modern", "?access=1&compat=1"));
});
test("rewrites only the configured service and preserves the request without cookies or caching", async () => {
  const calls: Array<[RequestInfo | URL, RequestInit | undefined]> = [];
  const fetcher: typeof fetch = async (input, options) => { calls.push([input, options]); return Response.json({ ok: true }); };
  const transport = compatibleAccessFetch(upstreamUrl, site, fetcher);
  await transport(`${upstreamUrl}/auth/v1/token?grant_type=password`, { method: "POST", body: "{}", headers: { Authorization: token } });
  assert.equal(calls[0][0], `${site}/api/access/transport/auth/v1/token?grant_type=password`);
  assert.equal(calls[0][1]?.credentials, "omit");assert.equal(calls[0][1]?.cache, "no-store");
  await transport("https://other.test/health");assert.equal(calls[1][0], "https://other.test/health");
});
test("login forwards to the fixed Auth service using only the configured public key", async () => {
  let called = false;
  const response = await forwardAccessRequest(req("auth/v1/token?grant_type=password", "POST", { email: "example@example.invalid", password: "fixture" }, { Cookie: "private=value", apikey: "injected", Authorization: "Bearer sb_secret_injected" }), ["auth", "v1", "token"], {
    upstreamUrl, publishableKey, fetcher: async (input, options) => {
      called = true;assert.equal(String(input), `${upstreamUrl}/auth/v1/token?grant_type=password`);
      const h = new Headers(options?.headers);assert.equal(h.get("apikey"), publishableKey);assert.equal(h.get("Cookie"), null);assert.equal(h.get("Authorization"), null);
      assert.equal(options?.redirect, "manual");assert.equal(options?.cache, "no-store");
      assert.equal(JSON.parse(new TextDecoder().decode(options?.body as Uint8Array)).password, "fixture");
      return Response.json({ error_code: "invalid_credentials", msg: "Invalid credentials" }, { status: 400, headers: { "Set-Cookie": "unsafe" } });
    },
  });
  assert(called);assert.equal(response.status, 400);assert.equal(response.headers.get("Set-Cookie"), null);assert.match(response.headers.get("Cache-Control")!, /no-store/);
  assert.equal((await response.json()).error_code, "invalid_credentials");
});
test("blocks administrative endpoints, arbitrary RPCs, traversal and external recovery redirects", async () => {
  for (const path of ["auth/v1/admin/users", "rest/v1/user_profiles", "rest/v1/rpc/access_bootstrap_super_admin", "auth/v1/../admin"]) {
    const response = await forwardAccessRequest(req(path), path.split("/"), { upstreamUrl, publishableKey, fetcher: async () => { throw new Error("Must not forward"); } });
    assert.equal(response.status, 403);
  }
  const response = await forwardAccessRequest(req("auth/v1/recover?redirect_to=https://evil.test"), ["auth", "v1", "recover"], { upstreamUrl, publishableKey });assert.equal(response.status, 403);
});
test("protected operations require a user token and preserve authorization rejections", async () => {
  const parts = ["rest", "v1", "rpc", "access_my_context"];
  assert.equal((await forwardAccessRequest(req(parts.join("/")), parts, { upstreamUrl, publishableKey })).status, 401);
  const response = await forwardAccessRequest(req(parts.join("/"), "POST", {}, { Authorization: token }), parts, { upstreamUrl, publishableKey, fetcher: async (_, options) => {
    assert.equal(new Headers(options?.headers).get("Authorization"), token);
    return Response.json({ message: "No permission" }, { status: 403 });
  } });assert.equal(response.status, 403);
});
test("rejects cross-origin calls, excessive bodies and a server secret used as a public key", async () => {
  const parts = ["auth", "v1", "token"], path = "auth/v1/token?grant_type=password";
  assert.equal((await forwardAccessRequest(req(path, "POST", {}, { Origin: "https://evil.test" }), parts, { upstreamUrl, publishableKey })).status, 403);
  assert.equal((await forwardAccessRequest(req(path, "POST", { data: "x".repeat(17000) }), parts, { upstreamUrl, publishableKey })).status, 413);
  assert.equal((await forwardAccessRequest(req(path), parts, { upstreamUrl, publishableKey: "sb_secret_forbidden" })).status, 503);
  const legacySecret = `a.${Buffer.from(JSON.stringify({ role: "service_role" })).toString("base64url")}.c`;
  assert.equal((await forwardAccessRequest(req(path), parts, { upstreamUrl, publishableKey: legacySecret })).status, 503);
});
test("handles empty logout responses and hides connection failure details", async () => {
  const response = await forwardAccessRequest(req("auth/v1/logout?scope=local", "POST", {}, { Authorization: token }), ["auth", "v1", "logout"], { upstreamUrl, publishableKey, fetcher: async () => new Response(null, { status: 204 }) });
  assert.equal(response.status, 204);assert.equal(await response.text(), "");
  const failed = await forwardAccessRequest(req("auth/v1/health", "GET"), ["auth", "v1", "health"], { upstreamUrl, publishableKey, fetcher: async () => { throw new Error("sensitive-internal-detail"); } });
  assert.equal(failed.status, 503);assert.doesNotMatch(await failed.text(), /sensitive-internal-detail/);
});
