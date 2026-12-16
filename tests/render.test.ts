import assert from "node:assert/strict";
import { test, vi } from "vite-plus/test";
import { track } from "../src/charts.ts";
import { periodEnd } from "../src/data.ts";
import { localTime, notchMoney } from "../src/format.ts";
import { save } from "../src/inbox.ts";
import { event, render, scheduled } from "../src/index.ts";
import {
  configure,
  logout,
  refresh,
  report,
  selectAccount,
  store,
  syncInbox,
} from "../src/state.ts";
import { mockHost } from "./host.ts";

test("setup, paid dashboard, readonly Inbox, Chinese and sign-out", async () => {
  const { host, mem } = mockHost();
  const inputs = { clientId: "client" };
  host.system = async () => "en-US";
  await event("lifecycle", { type: "start" });
  assert.match(JSON.stringify(render()), /Set up connection/);
  host.system = async () => "zh-Hans";
  await event("lifecycle", { type: "start" });
  mem.set("cloudflare:a", JSON.stringify({ plan: "paid", anchor: 3, box: "box" }));
  vi.stubGlobal("fetch", async (url: string, opts: { body: string }) => {
    if (url.endsWith("token")) return Response.json({ access_token: "ok", expires_in: 3600 });
    if (url.endsWith("/sql")) {
      const { query } = JSON.parse(opts.body);
      return Response.json({
        data: query.includes("Invocations")
          ? [{ label: "api", cpu: 1000, requests: 14000000, hits: 14000000 }]
          : [],
      });
    }
    if (url.includes("durable_objects")) return new Response("", { status: 403 });
    return Response.json({ result: [{ id: "a", name: "Demo" }] });
  });
  await scheduled({ inputs });
  const snapshot = render({ inputs });
  assert.match(JSON.stringify(snapshot.panel), /用量与成本/);
  assert.equal(snapshot.tray.title, "");
  assert.doesNotMatch(JSON.stringify(snapshot), /≈|预估|超额费|\$[0-9]/);
  assert.equal(store.dir.namespaces, undefined);
  assert.equal(report("account")?.hits?.total, undefined);
  assert.equal(store.boxes.length, 1);
  const click = (key: string) => {
    type Element = typeof snapshot.panel;
    function find(node: Element): Element | undefined {
      if (node.props.key === key) return node;
      for (const child of node.children) {
        const target = find(child);
        if (target) return target;
      }
    }
    const target = find(render({ inputs }).panel);
    assert.ok(target && typeof target.props.onClick === "function", key);
    target.props.onClick();
  };
  click("settings");
  click("anchor");
  assert.match(JSON.stringify(render({ inputs }).panel), /"option-31"/);
  click("option-31");
  assert.equal(store.config.anchor, 31);
  assert.doesNotMatch(JSON.stringify(render({ inputs }).panel), /"option-31"/);
  click("signout");
  click("cancel-signout");
  assert.equal(store.phase, "ready");
  assert.ok(host.secret());
  await vi.waitFor(() => assert.ok(!store.busy));
  configure({ box: "" });
  await syncInbox();
  assert.deepEqual(store.alerts, []);
  host.platform = "linux";
  assert.equal(render({ inputs }).notch, undefined);
  await selectAccount("b");
  assert.equal(store.config.plan, "unknown");
  assert.equal(store.usage?.plan, "unknown");
  await logout();
  assert.equal(store.id, "");
  assert.equal(store.traffic.size, 0);
  assert.equal(host.secret(), "");
  assert.ok(!JSON.stringify([...mem]).includes("Alert"));
});
test("stale reads survive failure, recover and cannot overwrite a different account", async () => {
  mockHost();
  const inputs = { clientId: "client" };
  render();
  render({ inputs });
  let offline = false;
  let waiting = false;
  let release!: () => void;
  let signal!: () => void;
  const pending = new Promise<void>((resolve) => {
    release = resolve;
  });
  const started = new Promise<void>((resolve) => {
    signal = resolve;
  });
  let hits = 42;
  vi.stubGlobal("fetch", async (url: string, options: { body: string }) => {
    if (url.endsWith("/token")) return Response.json({ access_token: "temp", expires_in: 3600 });
    if (!url.endsWith("/sql"))
      return Response.json({
        result: [
          { id: "a", name: "A" },
          { id: "b", name: "B" },
        ],
      });
    if (offline) throw new Error("offline");
    const { query, params, scope } = JSON.parse(options.body);
    if (!query.includes("GROUP BY bucket"))
      return Response.json({ data: [{ requests: 5, cpu: 1000 }] });
    if (waiting && scope.accountTag === "a") {
      signal();
      await pending;
    }
    return Response.json({
      data: [
        {
          bucket: (Date.parse(params.until) - 3600000) / 1000,
          hits: scope.accountTag === "a" ? hits : 99,
        },
      ],
    });
  });
  await scheduled({ inputs });
  assert.equal(report("account")?.hits?.total, 42);
  offline = true;
  await refresh(true);
  assert.ok(store.problem);
  assert.equal(report("account")?.hits?.total, 42);
  offline = false;
  hits = 46;
  await refresh(true);
  assert.equal(store.problem, "");
  assert.equal(report("account")?.hits?.total, 46);
  waiting = true;
  const stale = refresh(true);
  await started;
  await selectAccount("b");
  release();
  await stale;
  assert.equal(report("account")?.hits?.total, 99);
  assert.equal(store.id, "b");
});

test("default tab persists per account and panel reopen respects notification targets", async () => {
  const { host, mem } = mockHost();
  const inputs = { clientId: "client" };
  render();
  mem.set("cloudflare:a", JSON.stringify({ anchor: 19, plan: "paid" }));
  mem.set("cloudflare:b", JSON.stringify({ defaultTab: "invalid" }));
  vi.stubGlobal("fetch", async (url: string, opts: { body: string }) => {
    if (url.endsWith("token")) return Response.json({ access_token: "token", expires_in: 3600 });
    if (!url.endsWith("/sql"))
      return Response.json({
        result: [
          { id: "a", name: "A" },
          { id: "b", name: "B" },
        ],
      });
    const { query } = JSON.parse(opts.body);
    return Response.json({
      data: query.includes("Invocations")
        ? [{ requests: 0, cpu: 0 }]
        : query.includes("GROUP BY siteTag")
          ? [{ siteTag: "site", requestHost: "example.com" }]
          : query.includes("GROUP BY bucket")
            ? [{ bucket: periodEnd(Date.now(), 1) / 1000 - 3600, hits: 10, visits: 5 }]
            : [],
    });
  });
  await scheduled({ inputs });
  assert.equal(store.page, "account");
  type Element = ReturnType<typeof render>["panel"];
  function find(node: Element, key: string): Element | undefined {
    if (node.props.key === key) return node;
    for (const child of node.children) {
      const result = find(child, key);
      if (result) return result;
    }
  }
  const invoke = (key: string, handler = "onClick", value?: string) => {
    const fn = find(render({ inputs }).panel, key)?.props[handler];
    assert.ok(typeof fn === "function", key);
    fn(value);
  };
  invoke("settings");
  invoke("default-tab", "onChange", "web");
  assert.equal(store.page, "settings");
  assert.equal(JSON.parse(mem.get("cloudflare:a")!).anchor, 19);
  invoke("settings");
  await vi.waitFor(() => assert.ok(!store.busy));
  assert.equal(store.page, "web");
  assert.equal(store.config.site, "site");
  invoke("tab-zone");
  await vi.waitFor(() => assert.ok(!store.busy));
  assert.equal(store.page, "zone");
  await event("lifecycle", { type: "collapse" });
  await event("lifecycle", { type: "expand" });
  await vi.waitFor(() => assert.ok(!store.busy));
  assert.equal(store.page, "web");
  await event("lifecycle", { type: "collapse" });
  await event("system", { type: "notification.click", tag: "cloudflare-quota" });
  await event("lifecycle", { type: "expand" });
  assert.equal(store.page, "usage");
  assert.equal(host.panel.open.mock.calls.length, 1);
  await selectAccount("b");
  assert.equal(store.page, "account");
  configure({ defaultTab: "usage" });
  await selectAccount("a");
  assert.equal(store.page, "web");
  assert.equal(store.config.plan, "paid");
  assert.ok(report("web"));
  const series = JSON.stringify(render({ inputs }).panel);
  assert.ok(series.includes(localTime(report("web")!.times[0])));
  assert.ok(series.includes(localTime(report("web")!.times[23])));
  await selectAccount("b");
  assert.equal(store.page, "usage");
});

test("compact notch keeps reported currency apart from the numeric value and gives alerts priority", () => {
  mockHost();
  const inputs = { clientId: "notch" };
  render({ inputs });
  store.phase = "ready";
  store.billing = {
    status: "ok",
    at: 1,
    bill: { from: 0, through: 1, amount: "$0.01", products: [] },
  };
  const snapshot = render({ inputs });
  assert.equal(snapshot.tray.title, "$0.01");
  assert.match(JSON.stringify(snapshot.notch?.compact.leading), /\$/);
  assert.equal(snapshot.notch?.compact.trailing.props.text, "0.01");
  assert.equal(notchMoney("-$9.99"), "−9.99");
  assert.equal(notchMoney("$12.34"), "12.34");
  assert.equal(notchMoney("$999.99"), "1K");
  assert.equal(notchMoney("$987654321.76"), "988M");
  store.activity = Date.now() + 30000;
  const hot = render({ inputs }).notch?.compact;
  assert.equal(hot?.trailing.props.text, "!");
  assert.doesNotMatch(JSON.stringify(hot?.leading), /\$/);
  render();
});

test("manual refresh recovers the directory and resolves unlisted zones for the active account only", async () => {
  mockHost();
  render();
  const inputs = { clientId: "client" };
  const listed = "1".repeat(32),
    pages = "2".repeat(32),
    foreign = "3".repeat(32),
    denied = "4".repeat(32);
  let available = false;
  let pagesOnly = false;
  const details: string[] = [];
  vi.stubGlobal("fetch", async (url: string, options: RequestInit) => {
    if (url.endsWith("/token")) return Response.json({ access_token: "test", expires_in: 3600 });
    if (url.includes("/accounts?")) return Response.json({ result: [{ id: "a", name: "Demo" }] });
    if (url.includes("/zones?"))
      return available
        ? Response.json({ result: pagesOnly ? [] : [{ id: listed, name: "example.org" }] })
        : new Response("", { status: 403 });
    if (url.includes("/zones/")) {
      const id = url.split("/").at(-1)!;
      details.push(id);
      if (id === denied) return new Response("", { status: 403 });
      return Response.json({
        result: { id, name: "demo.pages.dev", account: { id: id === foreign ? "other" : "a" } },
      });
    }
    if (url.includes("durable_objects"))
      return available
        ? Response.json({ result: [{ script: "worker", class: "Counter" }] })
        : new Response("", { status: 403 });
    if (url.endsWith("/sql")) {
      const sql = typeof options.body === "string" ? options.body : "";
      return Response.json({
        data: sql.includes("zoneTag AS label")
          ? [listed, pages, foreign, denied].map((label) => ({ label, hits: 7 }))
          : sql.includes("Invocations")
            ? [{ requests: 1, cpu: 1 }]
            : [],
      });
    }
    return Response.json({ result: [] });
  });
  await scheduled({ inputs });
  assert.equal(store.dir.zones.length, 0);
  assert.equal(store.dir.classes, undefined);
  assert.equal(details.length, 0);
  available = true;
  await scheduled({ inputs, reason: "manual" });
  assert.equal(store.dir.classes, 1);
  assert.deepEqual(
    store.dir.zones.map((z) => z.id),
    [listed, pages],
  );
  assert.deepEqual(details, [pages, foreign, denied]);
  const view = render({ inputs });
  assert.match(JSON.stringify(view.panel), /demo\.pages\.dev/);
  const nodes = (node: typeof view.panel): (typeof view.panel)[] => [
    node,
    ...node.children.flatMap(nodes),
  ];
  const panel = nodes(view.panel);
  const tips = panel.filter((n) => n.props.tooltip);
  assert.deepEqual(
    tips.map((n) => n.props.key),
    ["refresh", "settings"],
  );
  assert.ok(panel.find((n) => n.props.key === "zone-1")?.props.label);
  assert.equal(panel.find((n) => n.props.text === "demo.pages.dev")?.props.tooltipTruncated, true);
  assert.match(JSON.stringify(view.widget.large), /demo\.pages\.dev/);
  configure({ zone: pages });
  await refresh(true);
  assert.equal(store.config.zone, pages);
  assert.equal(details.filter((id) => id === pages).length, 2);
  pagesOnly = true;
  await refresh(true);
  assert.equal(store.config.zone, pages);
  assert.equal(store.dir.zones[0].id, pages);
  render();
});

test("a burst of refreshes queues one manual directory reload", async () => {
  mockHost();
  render();
  let loads = 0;
  let release!: () => void;
  const pending = new Promise<void>((resolve) => {
    release = resolve;
  });
  vi.stubGlobal("fetch", async (url: string) => {
    if (url.endsWith("/token")) return Response.json({ access_token: "test", expires_in: 3600 });
    if (url.includes("/accounts?"))
      return Response.json({ result: [{ id: "a", name: "Example" }] });
    if (url.includes("/zones?") && ++loads === 2) await pending;
    return Response.json({ result: [], data: [] });
  });
  await scheduled({ inputs: { clientId: "client" } });
  const first = refresh(true);
  await Promise.all([refresh(), refresh(true), refresh()]);
  release();
  await first;
  await vi.waitFor(() => assert.equal(store.busy, false));
  assert.equal(loads, 3);
});

test("storage errors are tolerated, busy refresh disables hover/pressed, Escape unwinds overlays first, and track uses widthPercent", async () => {
  mockHost();
  const throwingStorage = {
    getItem: () => {
      throw new Error("denied");
    },
    setItem: () => {
      throw new Error("quota");
    },
    removeItem: () => {
      throw new Error("denied");
    },
  };
  vi.stubGlobal("localStorage", throwingStorage);
  assert.doesNotThrow(() => save("k", { ok: true }));

  const inputs = { clientId: "client" };
  let release!: () => void;
  let started!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const began = new Promise<void>((resolve) => {
    started = resolve;
  });
  let slow = false;
  vi.stubGlobal("fetch", async (url: string, opts: { body?: string }) => {
    if (url.endsWith("/token")) return Response.json({ access_token: "ok", expires_in: 3600 });
    if (url.includes("/accounts?")) return Response.json({ result: [{ id: "a", name: "Demo" }] });
    if (url.includes("/zones?") && slow) {
      started();
      await gate;
    }
    if (url.endsWith("/sql") && opts.body?.includes("GROUP BY bucket")) {
      const { params } = JSON.parse(opts.body);
      return Response.json({
        data: [{ bucket: Date.parse(params.until) / 1000 - 3600, hits: 12 }],
      });
    }
    return Response.json({ result: [], data: [] });
  });

  await scheduled({ inputs });
  assert.doesNotThrow(() => configure({ box: "missing", plan: "paid" }));
  await syncInbox();

  // Track uses widthPercent instead of hardcoded pixel width.
  const bar = track(0.5, "#ff974e");
  const fill = bar.children[0];
  assert.equal(fill.props.widthPercent, 50);
  assert.equal(fill.props.width, undefined);

  // Stale widget shows snapshot state when problem is set.
  store.problem = "Refresh failed";
  const staleWidget = JSON.stringify(render({ inputs }).widget.small);
  assert.match(staleWidget, /Stale|未更新/);
  store.problem = "";

  // Busy refresh button is disabled with no hover/pressed and visible busy state.
  slow = true;
  const inFlight = refresh(true);
  await began;
  const busyPanel = render({ inputs }).panel;
  type Element = typeof busyPanel;
  const find = (node: Element, key: string): Element | undefined => {
    if (node.props.key === key) return node;
    for (const child of node.children) {
      const hit = find(child, key);
      if (hit) return hit;
    }
  };
  const refreshBtn = find(busyPanel, "refresh");
  assert.ok(refreshBtn);
  assert.equal(refreshBtn.props.disabled, true);
  assert.equal(refreshBtn.props.hover, undefined);
  assert.equal(refreshBtn.props.pressed, undefined);
  assert.match(String(refreshBtn.props.label), /Refreshing|刷新中/);
  release();
  await inFlight;

  // Escape dismisses open PopoverBase or signout confirmation before returning to defaultTab.
  const shortcuts = () => render({ inputs }).panel.props.shortcuts as Record<string, () => void>;
  (find(render({ inputs }).panel, "settings")!.props.onClick as () => void)();
  assert.equal(store.page, "settings");
  (find(render({ inputs }).panel, "anchor")!.props.onClick as () => void)();
  assert.equal(store.expanded, "picker-anchor");
  shortcuts().Escape();
  assert.equal(store.expanded, "");
  assert.equal(store.page, "settings");

  (find(render({ inputs }).panel, "signout")!.props.onClick as () => void)();
  assert.equal(store.expanded, "signout");
  shortcuts().Escape();
  assert.equal(store.expanded, "");
  assert.equal(store.page, "settings");

  shortcuts().Escape();
  assert.equal(store.page, store.config.defaultTab);
  await vi.waitFor(() => assert.equal(store.busy, false));

  // Logout tolerates throwing localStorage.
  await logout();
  assert.equal(store.phase, "login");
});
