import { Api, ApiError, type Resource } from "./api.ts";
import { Auth, LoginRequired, abortAllRequests, saved } from "./auth.ts";
import { billing, type Billing } from "./billing.ts";
import {
  analytics,
  sites,
  directory,
  resolveZones,
  periodEnd,
  tabs,
  type Tab,
  type Traffic,
  type Period,
  type Page,
  type Directory,
} from "./data.ts";
import { t } from "./format.ts";
import { messages, readPref, removePref, save, type Alert } from "./inbox.ts";
import { allowances, usage, quotaLevel, type Plan, type Usage } from "./usage.ts";
type Config = {
  defaultTab: Tab;
  plan: Plan;
  anchor: number;
  zone: string;
  site: string;
  box: string;
};
type Inputs = { clientId?: string; tray?: string; alerts?: string };
type Refresh = "idle" | "running" | "queued" | "manual";
type Phase =
  | "pending"
  | "setup"
  | "login"
  | "connecting"
  | "ready"
  | "expired"
  | "error"
  | "logout";
const defaults: Config = {
  defaultTab: "account",
  plan: "unknown",
  anchor: 1,
  zone: "",
  site: "",
  box: "",
};
export const paint = () => $metrix.invalidate();
export const store = {
  inputs: {} as Inputs,
  phase: "setup" as Phase,
  accounts: [] as Resource[],
  id: "",
  page: "account" as Page,
  period: 1 as Period,
  metric: "primary" as "primary" | "hits" | "errors" | "clientErrors" | "transfer",
  config: { ...defaults },
  dir: { zones: [] } as Directory,
  sites: [] as Resource[],
  boxes: [] as Awaited<ReturnType<typeof $metrix.inbox.boxes>>,
  usage: undefined as Usage | undefined,
  billing: undefined as Billing | undefined,
  traffic: new Map<string, Traffic>(),
  refresh: "idle" as Refresh,
  get busy() {
    return this.phase === "connecting" || this.phase === "logout" || this.refresh !== "idle";
  },
  problem: "",
  alerts: [] as Alert[],
  expanded: "",
  inboxError: false,
  activity: 0,
};
const s = store;
let api: Api;
let generation = 0,
  inboxRun = 0,
  cursor = -1;
const key = () => "cloudflare:" + s.id;
const inboxKey = () => key() + ":inbox:" + s.config.box;
const trafficKey = (page: Page, period = s.period) =>
  [page, period, page === "zone" ? s.config.zone : page === "web" ? s.config.site : ""].join("/");
export const report = (page: Page) => s.traffic.get(trafficKey(page));
export const openSettings = (section: "inputs" | "inbox" = "inputs") =>
  void $metrix.settings.open({ section }).catch(() => {});
function clear() {
  s.refresh = "idle";
  nextDirectoryRefresh = 0;
  generation++;
  inboxRun++;
  cursor = -1;
  s.id = "";
  s.metric = "primary";
  s.period = 1;
  s.config = { ...defaults };
  s.traffic.clear();
  s.dir = { zones: [] };
  s.usage = undefined;
  s.billing = undefined;
  s.sites = [];
  s.alerts = [];
  s.expanded = "";
  s.boxes = [];
  s.inboxError = false;
  s.activity = 0;
  s.page = defaults.defaultTab;
  s.problem = "";
}
export function dispose() {
  generation++;
  inboxRun++;
  s.refresh = "idle";
  abortAllRequests();
}
export function usingToken() {
  return api.auth.usesToken;
}
export function init(inputs: Inputs = {}) {
  const id = inputs.clientId?.trim() || "";
  let token = "";
  try {
    token = $metrix.secret("apiToken")?.trim() ?? "";
  } catch {
    // Metrix.Bar throws when an optional secret has never been set.
  }
  if (!api || !api.auth.matches(id, token)) {
    clear();
    s.accounts = [];
    api = new Api(new Auth(id, token));
    s.phase = token || saved(id) ? "pending" : id ? "login" : "setup";
  }
  s.inputs = { clientId: id, tray: inputs.tray, alerts: inputs.alerts };
}
function failure(e: unknown) {
  if (e instanceof LoginRequired) {
    clear();
    s.accounts = [];
    s.phase = "expired";
    return;
  }
  if (!s.id) s.phase = usingToken() || saved(s.inputs.clientId ?? "") ? "error" : "login";
  s.problem =
    e instanceof ApiError && e.status === 403
      ? t("Read permission required", "缺少读取权限")
      : e instanceof ApiError && e.status === 429
        ? t("Query limit reached. Try a shorter range.", "查询受限，请缩短时段")
        : t("Could not refresh. Retry.", "刷新失败，请重试");
}
export async function connect(login = false) {
  if (s.busy) return;
  const seq = ++generation;
  s.phase = "connecting";
  s.problem = "";
  paint();
  try {
    if (login && !usingToken()) await api.auth.login();
    if (seq !== generation) return;
    const accounts = await api.list("/accounts?per_page=50");
    if (seq !== generation) return;
    s.accounts = accounts;
    if (!accounts.length) {
      s.phase = "error";
      s.problem = t("No accessible accounts", "没有可访问的账户");
      return;
    }
    const id = readPref("active", "");
    await selectAccount(accounts.find((a) => a.id === id)?.id ?? accounts[0].id);
  } catch (e) {
    if (seq === generation) failure(e);
  } finally {
    if (seq === generation) paint();
  }
}
export async function logout() {
  if (s.busy || usingToken()) return;
  const auth = api.auth;
  for (const { id } of s.accounts) {
    const prefix = "cloudflare:" + id;
    const box = readPref(prefix, defaults).box;
    for (const suffix of ["", ":inbox:" + box, ":level:free", ":level:paid"])
      removePref(prefix + suffix);
  }
  removePref("active");
  clear();
  s.accounts = [];
  s.phase = "logout";
  paint();
  const seq = generation;
  const revoked = await auth.logout().catch(() => false);
  if (seq !== generation) return;
  if (!revoked) s.problem = t("Check access in Cloudflare", "请在 Cloudflare 核对授权");
  api = new Api(new Auth(s.inputs.clientId ?? ""));
  s.phase = "login";
  paint();
}
export async function selectAccount(id: string) {
  clear();
  s.id = id;
  s.config = { ...defaults, ...readPref(key(), {}) };
  if (!Object.hasOwn(allowances, s.config.plan)) s.config.plan = defaults.plan;
  if (!tabs.includes(s.config.defaultTab)) s.config.defaultTab = defaults.defaultTab;
  returnHome();
  save("active", id);
  s.phase = "ready";
  api = new Api(api.auth);
  await Promise.all([refresh(true), syncInbox()]);
}
export function configure(patch: Partial<Config>) {
  if (patch.box !== undefined && patch.box !== s.config.box) {
    removePref(inboxKey());
    s.alerts = [];
    s.expanded = "";
    cursor = -1;
    inboxRun++;
  }
  s.config = { ...s.config, ...patch };
  save(key(), s.config);
  if (patch.box !== undefined) void syncInbox();
  if (patch.plan || patch.anchor) {
    s.usage = undefined;
    if (patch.anchor) s.billing = undefined;
    void refresh();
  }
  paint();
}
function notify(kind: "service" | "quota") {
  if (![kind, "all"].includes(s.inputs.alerts ?? "off")) return;
  const open = () => {
    navigate(kind === "quota" ? "usage" : "alerts");
    void $metrix.panel.open().catch(() => {});
  };
  try {
    const notification = new Notification("Cloudflare", {
      body:
        kind === "quota"
          ? t("Review compute usage", "请查看计算用量")
          : t("New account alert", "收到新的账户告警"),
      tag: "cloudflare-" + kind,
    });
    notification.onclick = open;
  } catch {}
  if (kind === "service" && $metrix.platform !== "linux") {
    s.activity = Date.now() + 30000;
    void $metrix.notch?.setState("expanded", { durationMs: 6000 }).catch(() => {});
  }
}
export async function syncInbox() {
  if (!s.id) return;
  const seq = ++inboxRun;
  try {
    if (!(await $metrix.caniuse("inbox.boxes"))) {
      if (seq === inboxRun) {
        s.boxes = [];
        s.alerts = [];
        s.expanded = "";
      }
      return;
    }
    const boxes = await $metrix.inbox.boxes();
    if (seq !== inboxRun) return;
    s.boxes = boxes;
    s.inboxError = false;
    const box = boxes.find((b) => b.id === s.config.box);
    if (!box) {
      s.alerts = [];
      s.expanded = "";
      cursor = -1;
      removePref(inboxKey());
      return;
    }
    const next = await messages(s.id, box.id, s.alerts, cursor);
    if (seq !== inboxRun) return;
    const meta = readPref<{ high: number; read: string[] }>(inboxKey(), { high: -1, read: [] });
    s.alerts = next.list.map((a) => ({ ...a, read: a.read || meta.read.includes(a.key + a.ts) }));
    cursor = next.cursor;
    persistInbox();
    if (next.notify && meta.high >= 0 && next.highFor(next.notify) > meta.high) {
      notify("service");
      void refresh(true);
    }
  } catch {
    if (seq === inboxRun) s.inboxError = true;
  } finally {
    if (seq === inboxRun) paint();
  }
}
function persistInbox() {
  save(inboxKey(), { high: cursor, read: s.alerts.filter((a) => a.read).map((a) => a.key + a.ts) });
}
export function readAlert(a: Alert) {
  a.read = true;
  persistInbox();
  s.expanded = s.expanded === a.key ? "" : a.key;
  paint();
}
export function returnHome() {
  s.page = s.config.defaultTab;
  s.expanded = "";
  s.metric = "primary";
}
export function navigate(page: Page, id?: string) {
  if (s.phase !== "ready") return;
  if (s.page !== page) s.metric = "primary";
  s.page = page;
  s.expanded = "";
  if (id) configure(page === "zone" ? { zone: id } : { site: id });
  paint();
  if (page === "alerts" || page === "settings") void syncInbox();
  else void refresh();
}
function recordUsage(data: Usage) {
  const { plan, from, workerRequests, objectRequests, cpuMs } = data;
  if (workerRequests === undefined && objectRequests === undefined && cpuMs === undefined) {
    if (s.usage && data.at >= s.usage.to) s.usage = undefined;
    throw new Error("usage");
  }
  s.usage = data;
  if (plan === "unknown") return;
  const level = quotaLevel(data);
  const stamp = key() + ":level:" + plan;
  const prev = readPref(stamp, { from: 0, level: 0 });
  if (level > (prev.from === from ? prev.level : 0)) notify("quota");
  if (
    level > 0 ||
    (workerRequests !== undefined &&
      objectRequests !== undefined &&
      (plan !== "paid" || cpuMs !== undefined))
  )
    save(stamp, { from, level });
}
let nextDirectoryRefresh = 0;
export async function refresh(force = false) {
  if (!s.id || s.phase !== "ready") return;
  if (s.refresh !== "idle") {
    if (force) s.refresh = "manual";
    else if (s.refresh === "running") s.refresh = "queued";
    return;
  }
  s.refresh = "running";
  const seq = generation;
  const { page, period, config, id } = s;
  const now = Date.now();
  if (force) s.problem = "";
  paint();
  try {
    if (force || now >= nextDirectoryRefresh) {
      const dir = await directory(api, id);
      if (seq !== generation) return;
      if (s.config.zone) await resolveZones(api, id, dir, [s.config.zone]);
      if (seq !== generation) return;
      s.dir = dir;
      const incomplete = dir.zonesUnavailable || dir.workers === undefined || !dir.namespaces;
      nextDirectoryRefresh = now + (incomplete ? 300000 : 3600000);
      if (dir.zones.length && !dir.zones.some((z) => z.id === s.config.zone))
        s.config.zone = dir.zones[0].id;
    }
    const tasks: Promise<void>[] = [];
    const load = async (p: "account" | "zone" | "web") => {
      if (p === "web" && (!s.sites.length || force)) {
        const data = await sites(api, id);
        if (seq !== generation) return;
        s.sites = data;
        if (!data.some((r) => r.id === s.config.site)) s.config.site = data[0]?.id ?? "";
      }
      const zone = p === "zone" ? s.config.zone : "";
      const site = p === "web" ? s.config.site : "";
      if ((p === "zone" && !zone) || (p === "web" && !site)) return;
      const k = trafficKey(p, period);
      const cached = s.traffic.get(k);
      if (!force && cached && now - cached.at < 300000 && cached.to === periodEnd(now, period))
        return;
      const result = await analytics(api, id, period, zone, site);
      if (seq !== generation) return;
      s.traffic.set(k, result);
      if (p === "account") {
        const ranks = [...(result.ranks ?? []), ...(result.other ?? [])];
        await resolveZones(
          api,
          id,
          s.dir,
          ranks.map((r) => String(r.label)),
        );
      }
    };
    tasks.push(load("account"));
    if (page === "zone") tasks.push(load("zone"));
    if (page === "web" || s.inputs.tray === "visits") tasks.push(load("web"));
    if (
      usingToken() &&
      (!s.billing || force || now - s.billing.at >= 3600000 || now >= (s.usage?.to ?? Infinity))
    ) {
      tasks.push(
        billing(api, id, config.anchor).then((result) => {
          if (seq === generation && config.anchor === s.config.anchor) s.billing = result;
        }),
      );
    }
    if (force || !s.usage || now - s.usage.at >= 900000 || now >= s.usage.to)
      tasks.push(
        usage(api, id, config.plan, config.anchor).then((data) => {
          if (
            seq !== generation ||
            config.plan !== s.config.plan ||
            config.anchor !== s.config.anchor
          )
            return;
          recordUsage(data);
        }),
      );
    const results = await Promise.allSettled(tasks);
    const failed =
      results.find((r) => r.status === "rejected" && r.reason instanceof LoginRequired) ??
      results.find((r) => r.status === "rejected");
    if (failed?.status === "rejected") throw failed.reason;
    if (seq === generation) s.problem = "";
  } catch (e) {
    if (seq === generation) failure(e);
  } finally {
    if (seq === generation) finishRefresh();
  }
}
function finishRefresh() {
  const pending = s.refresh;
  s.refresh = "idle";
  if (pending === "queued" || pending === "manual") void refresh(pending === "manual");
  else paint();
}
export function setPeriod(p: Period) {
  s.period = p;
  void refresh();
}
