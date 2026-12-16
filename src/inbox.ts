export type Alert = {
  key: string;
  ts: number;
  title: string;
  detail?: string;
  kind: "service" | "mail" | "info" | "test";
  state: "active" | "resolved" | "event";
  zone?: string;
  read: boolean;
};
type Envelope = {
  text?: string;
  name?: string;
  ts?: number;
  alert_event?: string;
  alert_correlation_id?: string;
  policy_name?: string;
  policy_id?: string;
  alert_type?: string;
  account_id?: string;
  data?: { account_tag?: string; zone_tag?: string };
};
function hash(s: string) {
  let n = 0;
  for (const c of s) n = (Math.imul(n, 31) + c.charCodeAt(0)) | 0;
  return String(n);
}
export function parseAlert(raw: string, account: string, time: number): Alert | undefined {
  let a: Envelope;
  try {
    a = JSON.parse(raw);
  } catch {
    return;
  }
  if (!a || typeof a.text !== "string") return;
  const id = a.account_id || a.data?.account_tag;
  if (id && id !== account) return;
  if (!id && !a.alert_type && !a.name && !a.policy_id) {
    if (!a.text.includes("test message sent from https://cloudflare.com")) return;
    return { kind: "test", title: "", key: "test", state: "event", ts: time, read: true };
  }
  const ts =
    Number.isSafeInteger(a.ts) && Number(a.ts) > 0 && Number(a.ts) < 1e11 ? Number(a.ts) : time;
  const key = String(
    a.alert_correlation_id ||
      hash([a.policy_id, a.alert_type, a.text, Math.floor(ts / 300)].join("/")),
  );
  const state =
    !id || !a.alert_correlation_id
      ? "event"
      : a.alert_event === "ALERT_STATE_EVENT_END"
        ? "resolved"
        : a.alert_event === "ALERT_STATE_EVENT_START"
          ? "active"
          : "event";
  return {
    key: (id ? "event-" : "info-") + hash(key),
    detail: a.text.slice(0, 1000),
    ts,
    kind: id ? "service" : "info",
    state,
    zone: id ? a.data?.zone_tag : undefined,
    title: String(a.policy_name || a.name || a.alert_type || a.text).slice(0, 140),
    read: false,
  };
}
export function mergeAlerts(items: Alert[], next: Alert) {
  const index = items.findIndex((a) => a.key === next.key);
  if (index !== -1) {
    const old = items[index];
    if (
      old.ts > next.ts ||
      (old.ts === next.ts && (old.state === "resolved" || old.state === next.state))
    )
      return false;
    if (old.state === next.state) next.read = old.read;
    items.splice(index, 1, next);
    return old.state !== next.state;
  }
  items.push(next);
  return true;
}
export function readPref<T>(key: string, fallback: T): T {
  try {
    return JSON.parse(localStorage.getItem(key) ?? "null") ?? fallback;
  } catch {
    return fallback;
  }
}
export function save(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {}
}
export function removePref(key: string) {
  try {
    localStorage.removeItem(key);
  } catch {}
}
export async function messages(account: string, box: string, prior: Alert[], cursor: number) {
  const list = [...prior];
  let high = Math.max(0, cursor),
    before: number | undefined;
  const changed = new Map<string, number>();
  for (;;) {
    const rows = await $metrix.inbox.list(box, { limit: 30, before });
    if (!rows.length) break;
    high = Math.max(high, rows[0].seq);
    for (const row of rows) {
      if (row.seq <= cursor) break;
      let alert: Alert | undefined;
      if (row.source === "email") {
        alert = {
          kind: "mail",
          title: (row.subject || "").slice(0, 140),
          key: "email-" + row.seq,
          ts: row.received_at,
          state: "event",
          read: false,
        };
      } else if (row.source === "webhook" && row.size <= 128 * 1024) {
        const bytes = await $metrix.inbox.read(box, row.seq);
        alert = parseAlert(new TextDecoder().decode(bytes), account, row.received_at);
      }
      if (alert && mergeAlerts(list, alert)) changed.set(alert.key, row.seq);
    }
    before = rows.at(-1)!.seq;
    if (cursor <= 0 || before <= cursor || rows.length < 30) break;
  }
  const recent = list.sort((a, b) => b.ts - a.ts).slice(0, 30);
  return {
    list: recent,
    cursor: high,
    highFor: (a: Alert) => changed.get(a.key) ?? -1,
    notify: recent.find(
      (a) => changed.has(a.key) && a.kind === "service" && a.state !== "resolved" && !a.read,
    ),
  };
}
