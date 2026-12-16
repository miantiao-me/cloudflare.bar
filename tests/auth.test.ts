import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { test, vi } from "vite-plus/test";
import { Api } from "../src/api.ts";
import { Auth, FETCH_TIMEOUT_MS, LoginRequired } from "../src/auth.ts";
import { event, render, scheduled } from "../src/index.ts";
import { store } from "../src/state.ts";
import { mockHost } from "./host.ts";

test("PKCE, refresh token rotation, one refresh for concurrent requests and revocation", async () => {
  const { host } = mockHost();
  const calls: URLSearchParams[] = [];
  vi.stubGlobal("fetch", async (_: string, o: { body: string }) => {
    const p = new URLSearchParams(o.body);
    calls.push(p);
    assert.equal(p.has("client_secret"), false);
    return Response.json({
      access_token: "access-" + calls.length,
      expires_in: 3600,
      refresh_token: "refresh-" + calls.length,
    });
  });
  const a = new Auth("client");
  await a.login();
  const { url } = host.auth.authorize.mock.calls[0][0];
  assert.ok(url.includes("{{redirect_uri}}&state={{state}}"));
  assert.equal(
    new URL(url).searchParams.get("code_challenge"),
    createHash("sha256").update(calls[0].get("code_verifier")!).digest("base64url"),
  );
  assert.equal(calls[0].get("redirect_uri"), "metrixbar://auth/callback");
  assert.ok(!host.secret().includes("access-"));
  assert.equal(await a.access(), "access-1");
  assert.deepEqual(await Promise.all([a.access("access-1"), a.access("access-1")]), [
    "access-2",
    "access-2",
  ]);
  assert.equal(calls[1].get("refresh_token"), "refresh-1");
  await a.logout();
  assert.equal(calls[2].get("token"), "refresh-2");
  assert.equal(host.secret(), "");
  await assert.rejects(a.access(), LoginRequired);
});

test("token overrides OAuth, isolates failures and resumes the saved session when cleared", async () => {
  const { host, mem } = mockHost();
  const inputs = { clientId: "client" };
  const session = host.secret();
  let token = "first";
  host.secret = (key) => (key === "apiToken" ? token : session);
  const requests: [string, string][] = [];
  vi.stubGlobal("fetch", async (url: string, options: RequestInit) => {
    const auth = new Headers(options.headers).get("Authorization") ?? "";
    requests.push([url, auth]);
    if (url.endsWith("/token"))
      return Response.json({ access_token: "oauth-only", expires_in: 3600 });
    if (auth === "Bearer bad") return new Response("", { status: 401 });
    if (url.includes("/billable")) return new Response("", { status: 403 });
    if (url.endsWith("/sql")) return Response.json({ data: [{ requests: 100, cpu: 1000 }] });
    return Response.json({ result: [{ id: "a", name: "Example" }] });
  });
  mem.set("cloudflare:a", JSON.stringify({ defaultTab: "usage", plan: "paid" }));
  await scheduled({ inputs });
  assert.equal(store.billing?.status, "denied");
  assert.ok(requests.every(([, auth]) => auth === "Bearer first"));
  assert.match(JSON.stringify(render({ inputs }).panel), /Billing Read/);
  assert.doesNotMatch(JSON.stringify(render({ inputs })), /≈|\$[0-9]|overage|预估/i);
  assert.doesNotMatch(JSON.stringify(render({ inputs }).panel), /OAuth/);
  assert.ok(!JSON.stringify([...mem]).includes("first"));
  requests.length = 0;
  token = "bad";
  await scheduled({ inputs });
  assert.equal(requests.length, 1);
  assert.equal(requests[0][1], "Bearer bad");
  assert.equal(store.phase, "expired");
  assert.equal(store.accounts.length, 0);
  assert.equal(store.traffic.size, 0);
  assert.equal(store.billing, undefined);
  assert.match(JSON.stringify(render({ inputs }).panel), /Edit API token|修改 API 令牌/);
  token = " ";
  requests.length = 0;
  await scheduled({ inputs });
  assert.equal(store.phase, "ready");
  assert.equal(store.page, "usage");
  assert.equal(host.secret(), session);
  assert.equal(host.auth.authorize.mock.calls.length, 0);
  assert.ok(requests.some(([, auth]) => auth === "Bearer oauth-only"));
  assert.ok(!requests.some(([url]) => url.includes("billable")));
  assert.match(JSON.stringify(render({ inputs }).panel), /OAuth.*Billing Read/);
  render();
});

test("auth blocks 3xx redirects and fetch timeouts cover stalled responses and body reads", async () => {
  mockHost();
  const seenRedirects: RequestInit["redirect"][] = [];
  vi.stubGlobal("fetch", async (_url: string, init: RequestInit) => {
    seenRedirects.push(init.redirect);
    return new Response(null, { status: 302, headers: { Location: "https://evil.example" } });
  });
  const auth = new Auth("client");
  await assert.rejects(auth.access(), /redirect/);
  assert.equal(seenRedirects[0], "manual");
  assert.equal(await auth.logout(), false);
  assert.equal(seenRedirects[1], "manual");

  vi.useFakeTimers();
  let aborted = false;
  vi.stubGlobal(
    "fetch",
    (_url: string, init: RequestInit) =>
      new Promise<Response>((resolve) => {
        init.signal?.addEventListener("abort", () => {
          aborted = true;
        });
        resolve({
          ok: true,
          status: 200,
          type: "basic",
          headers: new Headers(),
          json: () => new Promise(() => {}),
        } as unknown as Response);
      }),
  );
  const api = new Api(new Auth("", "tok"));
  const bodyTimeout = api.list("/accounts");
  const bodyTimeoutAssertion = assert.rejects(bodyTimeout, /aborted/);
  await vi.advanceTimersByTimeAsync(FETCH_TIMEOUT_MS + 10);
  await bodyTimeoutAssertion;
  assert.equal(aborted, true);

  let stopAborted = false;
  let fetchStarted!: () => void;
  const started = new Promise<void>((resolve) => {
    fetchStarted = resolve;
  });
  vi.stubGlobal(
    "fetch",
    (_url: string, init: RequestInit) =>
      new Promise<Response>((_resolve, reject) => {
        fetchStarted();
        init.signal?.addEventListener("abort", () => {
          stopAborted = true;
          reject(new Error("aborted"));
        });
      }),
  );
  const inflight = api.list("/accounts");
  const inflightAssertion = assert.rejects(inflight, /aborted/);
  await started;
  await event("lifecycle", { type: "stop" });
  await inflightAssertion;
  assert.equal(stopAborted, true);
});
