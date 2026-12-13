import assert from "node:assert/strict";
import { test } from "vite-plus/test";
import { mockHost } from "./host.ts";
import { mergeAlerts, parseAlert, messages, type Alert } from "../src/inbox.ts";

const hook = (alert_event: string, ts: number) =>
  JSON.stringify({
    account_id: "a",
    alert_correlation_id: "id",
    alert_event,
    ts,
    text: "Alert",
    policy_name: "Origin",
  });
test("events remain account-bound, idempotent and resolved after out-of-order delivery", () => {
  const list: Alert[] = [];
  const start = hook("ALERT_STATE_EVENT_START", 100);
  const end = hook("ALERT_STATE_EVENT_END", 200);
  assert.equal(parseAlert(start, "b", 100), undefined);
  assert.equal(parseAlert("not JSON", "a", 100), undefined);
  assert.equal(
    parseAlert('{"text":"test message sent from https://cloudflare.com"}', "a", 1)?.kind,
    "test",
  );
  assert.ok(mergeAlerts(list, parseAlert(start, "a", 100)!));
  assert.ok(!mergeAlerts(list, parseAlert(start, "a", 100)!));
  assert.ok(mergeAlerts(list, parseAlert(end, "a", 200)!));
  assert.ok(!mergeAlerts(list, parseAlert(start, "a", 100)!));
  assert.equal(list.length, 1);
  assert.equal(list[0].state, "resolved");
});
test("empty inbox establishes a baseline, first real alert is delivered once", async () => {
  const { host } = mockHost();
  const empty = await messages("a", "box", [], -1);
  assert.equal(empty.cursor, 0);
  Object.assign(host.inbox, {
    list: async () => [{ seq: 2, source: "webhook", size: 100, received_at: 100 }],
    read: async () => new TextEncoder().encode(hook("ALERT_STATE_EVENT_START", 100)),
  });
  const first = await messages("a", "box", [], empty.cursor);
  assert.equal(first.notify?.state, "active");
  assert.equal((await messages("a", "box", first.list, first.cursor)).notify, undefined);
});
