import assert from "node:assert/strict";
import { afterEach, test, vi } from "vite-plus/test";
import { Api } from "../src/api.ts";
import { Auth } from "../src/auth.ts";
import { billing, parseBill } from "../src/billing.ts";
import { syncLanguage } from "../src/format.ts";
import { render, scheduled } from "../src/index.ts";
import { navigate, store } from "../src/state.ts";

const now = Date.UTC(2026, 11, 13, 12);
const line = {
  BillingAccountId: "a",
  BillingCurrency: "USD",
  BillingPeriodStart: "2026-12-05T00:00:00Z",
  ChargePeriodEnd: "2026-12-12T00:00:00Z",
  ChargeCategory: "Usage",
  BilledCost: "0.004",
  CumulatedContractedCost: 25,
  ServiceFamilyName: "Workers",
};
const body = (result: unknown[]) => JSON.stringify({ success: true, result });
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});
test("billable costs sum daily charges once, keeping precision through credits and sub-cent amounts", () => {
  const json = body([
    line,
    { ...line, BilledCost: 0.004 },
    { ...line, BilledCost: "0.012", ServiceFamilyName: "R2" },
    { ...line, BilledCost: "-1e-3" },
  ]);
  assert.deepEqual(parseBill(json, "a", now), {
    amount: "$0.02",
    from: Date.UTC(2026, 11, 5),
    through: Date.UTC(2026, 11, 12),
    products: [
      { name: "R2", amount: "$0.01" },
      { name: "Workers", amount: "$0.01" },
    ],
  });
  assert.equal(parseBill(body([line]), "a", now)?.amount, "<$0.01");
  assert.equal(parseBill(body([{ ...line, BilledCost: "-0.001" }]), "a", now)?.amount, ">-$0.01");
  assert.equal(parseBill(body([{ ...line, BilledCost: 0 }]), "a", now)?.amount, "$0.00");
  assert.equal(
    parseBill(body([line]).replace('"0.004"', "10000000000000000.005"), "a", now)?.amount,
    "$10000000000000000.01",
  );
});
test("missing, partial or mixed billing data cannot turn into a zero balance", () => {
  assert.equal(parseBill(body([]), "a", now), undefined);
  for (const item of [
    { BillingAccountId: "b" },
    { BillingCurrency: "EUR" },
    { BillingPeriodStart: "2026-12-04T00:00:00Z" },
    { BillingPeriodEnd: "invalid" },
    { BillingPeriodEnd: "2026-12-09T00:00:00Z" },
    { BilledCost: null },
    { BilledCost: undefined },
  ]) {
    assert.throws(() => parseBill(body([line, { ...line, ...item }]), "a", now));
  }
  assert.throws(() =>
    parseBill(
      JSON.stringify({ success: true, result: [line], result_info: { total_pages: 2 } }),
      "a",
      now,
    ),
  );
});
test("permission errors fall back to the read-only v2 cost query", async () => {
  vi.useFakeTimers();
  vi.setSystemTime(now);
  const api = new Api(new Auth("", "read-only"));
  const get = vi.fn<(url: string, opts: RequestInit) => Promise<Response>>(
    async () => new Response("", { status: 403 }),
  );
  vi.stubGlobal("fetch", get);
  assert.equal((await billing(api, "a", 5)).status, "denied");
  assert.equal(get.mock.calls.length, 2);
  for (const [url, opts] of get.mock.calls) {
    assert.ok(url.startsWith("https://api.cloudflare.com/client/v4/accounts/a/billable"));
    assert.equal(new Headers(opts.headers).get("Authorization"), "Bearer read-only");
    assert.equal(opts.redirect, "manual");
  }
  const [[, v1], [url, v2]] = get.mock.calls;
  assert.equal(v1.method, "GET");
  assert.ok(url.endsWith("/billable/usage"));
  assert.equal(v2.method, "POST");
  assert.equal(new Headers(v2.headers).get("Content-Type"), "application/json");
  assert.ok(typeof v2.body === "string");
  assert.deepEqual(JSON.parse(v2.body), {
    Metric: "cost",
    TimePeriod: { From: "2026-12-05T00:00:00.000Z", To: new Date(now).toISOString() },
  });
  const row = {
    ...line,
    BillingPeriodEnd: "2027-01-05T00:00:00Z",
    ServiceFamilyName: undefined,
    x_ProductFamilyName: "Workers",
    BilledCost: "0.25",
  };
  get
    .mockResolvedValueOnce(new Response("", { status: 403 }))
    .mockResolvedValueOnce(Response.json({ success: true, result: [row] }));
  assert.equal((await billing(api, "a", 5)).bill?.amount, "$0.25");
  get
    .mockResolvedValueOnce(new Response("", { status: 403 }))
    .mockResolvedValueOnce(Response.json({ success: true, result: [row] }));
  assert.equal((await billing(api, "a", 7)).status, "unavailable");
});
test("account usage charges appear on all surfaces, without leaking billing data across accounts", async () => {
  vi.useFakeTimers();
  vi.setSystemTime(now);
  let token = "  demo-token  ";
  const host = {
    secret: (name: string) => (name === "apiToken" ? token : undefined),
    invalidate: () => {},
    caniuse: async (cap: string) => cap === "app.locale",
    system: async () => "en-US",
    platform: "darwin",
    openURL: vi.fn<(url: string) => void>(),
    timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
  };
  vi.stubGlobal("$metrix", host);
  await syncLanguage();
  vi.stubGlobal("localStorage", {
    getItem: (k: string) =>
      k === "cloudflare:a"
        ? JSON.stringify({ plan: "paid", anchor: 5, defaultTab: "usage" })
        : null,
    setItem: () => {},
    removeItem: () => {},
  });
  let charges = body([{ ...line, BilledCost: "1.26" }]);
  const sent: string[] = [];
  vi.stubGlobal("fetch", async (url: string, o: RequestInit) => {
    sent.push(url);
    const isBill = url.endsWith("/billable-usage");
    assert.equal(new Headers(o.headers).get("Authorization"), "Bearer demo-token");
    if (isBill) return new Response(charges);
    if (url.endsWith("/sql"))
      return Response.json({
        data:
          typeof o.body === "string" && o.body.includes("Invocations")
            ? [{ requests: 14000000, cpu: 1000 }]
            : typeof o.body === "string" && o.body.includes("GROUP BY bucket")
              ? [{ bucket: Date.parse(JSON.parse(o.body).params.until) / 1000 - 3600, hits: 123 }]
              : [],
      });
    return Response.json({ result: [{ id: "a", name: "Demo" }] });
  });
  const inputs = {};
  await scheduled({ inputs });
  const result = render({ inputs });
  assert.equal(result.tray.title, "$1.26");
  host.platform = "windows";
  const windows = render({ inputs }).widget;
  assert.deepEqual(windows.small, result.widget.medium);
  assert.deepEqual(windows.medium, result.widget.small);
  assert.deepEqual(windows.large, result.widget.large);
  host.platform = "darwin";
  for (const surface of [result.panel, result.notch, ...Object.values(result.widget)]) {
    assert.match(JSON.stringify(surface), /\$1\.26/);
    assert.doesNotMatch(JSON.stringify(surface), /\$3\.15|demo-token/);
  }
  const findButton = (node: typeof result.panel): typeof result.panel | undefined => {
    if (node.props.key === "billing") return node;
    for (const child of node.children) {
      const button = findButton(child);
      if (button) return button;
    }
  };
  const open = findButton(result.panel)?.props.onClick;
  assert.ok(typeof open === "function");
  assert.equal(host.openURL.mock.calls.length, 0);
  open();
  assert.deepEqual(host.openURL.mock.calls, [["https://dash.cloudflare.com/a/billing"]]);
  charges = body([]);
  await scheduled({ inputs, reason: "manual" });
  const empty = render({ inputs });
  assert.equal(store.billing?.status, "empty");
  assert.equal(empty.tray.title, "123");
  assert.doesNotMatch(JSON.stringify(empty), /≈|\$[0-9]|overage/i);
  assert.match(JSON.stringify(empty.panel), /has not reported/);
  charges = body([{ ...line, BilledCost: 0 }]);
  await scheduled({ inputs, reason: "manual" });
  assert.equal(render({ inputs }).tray.title, "$0.00");
  charges = "invalid";
  await scheduled({ inputs, reason: "manual" });
  assert.equal(store.billing?.status, "unavailable");
  assert.doesNotMatch(JSON.stringify(render({ inputs })), /≈|\$[0-9]|overage/i);
  charges = body([{ ...line, BilledCost: "1.26" }]);
  await scheduled({ inputs, reason: "manual" });
  const callsBeforeNavigation = sent.length;
  navigate("account");
  assert.match(JSON.stringify(render({ inputs }).panel), /\$1\.26/);
  assert.equal(sent.length, callsBeforeNavigation);
  token = "";
  render();
  assert.equal(store.billing, undefined);
  assert.equal(store.phase, "setup");
});
