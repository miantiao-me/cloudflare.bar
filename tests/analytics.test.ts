import assert from "node:assert/strict";
import { test, vi } from "vite-plus/test";
import { Api, ApiError } from "../src/api.ts";
import { Auth } from "../src/auth.ts";
import { periodEnd, bucketTime, aggregate, analytics, day } from "../src/data.ts";
import { notchNumber, count, localTime, offset, calendar, bytes } from "../src/format.ts";
import { event } from "../src/index.ts";
import { usage } from "../src/usage.ts";
import { mockHost } from "./host.ts";

test("daily and hourly buckets preserve gaps, previous totals and legitimate zeroes", () => {
  const end = new Date(2026, 1, 1).getTime();
  const result = aggregate(
    [
      { bucket: (end - day - 3600000) / 1000, hits: "32" },
      { bucket: (end - day + 3600000) / 1000, hits: "0" },
      { bucket: (end - 3600000) / 1000, hits: "48", errors: 4 },
      { bucket: end / 1000, hits: "70" },
    ],
    1,
    end,
  );
  assert.equal(result.previous, 32);
  assert.equal(result.transfer, undefined);
  assert.equal(result.errors, undefined);
  const onlyViews = aggregate([{ bucket: (end - 3600000) / 1000, hits: 9 }], 1, end, true);
  assert.equal(onlyViews.primary, undefined);
  assert.equal(onlyViews.hits?.total, 9);
  assert.equal(aggregate([], 1, end).hits, undefined);
  assert.equal(aggregate([{ bucket: (end - 3600000) / 1000, hits: 0 }], 1, end).hits?.total, 0);
  assert.equal(result.hits?.total, 48);
  assert.equal(result.primary?.points.length, 24);
  assert.equal(result.primary?.points[23], 48);
  assert.deepEqual(
    aggregate([{ bucket: bucketTime(end, 7, 1) / 1000, visits: "7", hits: "9" }], 7, end, true)
      .primary?.points,
    [0, 0, 0, 0, 0, 0, 7],
  );
});
test("scopes are mutually exclusive, RUM site is parameterized, 30 days never requests 60 days", async () => {
  const { host } = mockHost();
  const api = new Api(new Auth("client"));
  const site = "x' OR 1=1";
  const log: Array<{
    query: string;
    params: Record<string, string>;
    scope: Record<string, string>;
  }> = [];
  vi.stubGlobal("fetch", async (url: string, opts: { body: string }) => {
    if (url.endsWith("token")) return Response.json({ access_token: "ok", expires_in: 3600 });
    log.push(JSON.parse(opts.body));
    return Response.json({ data: [] });
  });
  await analytics(api, "a", 30, "z");
  await analytics(api, "a", 1, "", site);
  assert.deepEqual(log[0].scope, { zoneTag: "z" });
  const end = periodEnd(Date.now(), 30);
  assert.equal(Date.parse(log[0].params.until), end);
  assert.equal(Date.parse(log[0].params.since), bucketTime(end, 30, 30));
  assert.ok(log[0].query.includes("INTERVAL '1' DAY, '" + host.timeZone + "'"));
  assert.ok(log[3].query.includes("INTERVAL '1' HOUR, '" + host.timeZone + "'"));
  for (const req of log.slice(3)) {
    assert.deepEqual(req.scope, { accountTag: "a" });
    assert.equal(req.params.site, site);
    assert.ok(!req.query.includes(site));
  }
  assert.match(log.at(-1)!.query, /quantileWeighted/);
  assert.ok(host.secret());
});
test("429 respects retry-after and missing counters stay unavailable", async () => {
  mockHost();
  const api = new Api(new Auth("client"));
  const fetcher = vi.fn<(url: string) => Promise<Response>>(async (url: string) =>
    url.endsWith("token")
      ? Response.json({ access_token: "ok", expires_in: 3600 })
      : new Response("", { status: 429, headers: { "Retry-After": "60" } }),
  );
  vi.stubGlobal("fetch", fetcher);
  await assert.rejects(api.list("/accounts"), ApiError);
  assert.equal((await usage(api, "a", "paid", 1)).workerRequests, undefined);
  assert.equal(fetcher.mock.calls.length, 2);
});

test("local calendar days cover both clock changes and leave UTC billing dates intact", async () => {
  const { host } = mockHost();
  for (const month of [2, 10]) {
    const end = periodEnd(new Date(2026, month, 11, 17, 34).getTime(), 7);
    const times = Array.from({ length: 14 }, (_, i) =>
      new Date(2026, month, 11 - 14 + i).getTime(),
    );
    const series = aggregate(
      times.map((ms, i) => ({ bucket: ms / 1000, hits: i + 1 })),
      7,
      end,
    );
    assert.deepEqual(series.times, times.slice(7));
    assert.deepEqual(series.primary?.points, [8, 9, 10, 11, 12, 13, 14]);
    assert.equal(series.previous, 28);
  }
  const d = new Date(2026, 11, 31, 23, 46, 15);
  const end = periodEnd(d.getTime(), 1);
  assert.equal(end, new Date(2026, 11, 31, 23).getTime());
  assert.equal(
    periodEnd(Date.parse("2026-11-01T06:35:00Z"), 1),
    Date.parse("2026-11-01T06:35:00Z") - new Date("2026-11-01T06:35:00Z").getMinutes() * 60000,
  );
  host.system = async () => "zh_CN";
  await event("lifecycle", { type: "start" });
  assert.equal(localTime(end), "12月31日 23:00");
  assert.equal(calendar(Date.UTC(2026, 11, 31, 23), true), "12月31日");
  assert.equal(count(100000000), "1亿");
  assert.equal(count(12000), "1.2万");
  assert.equal(notchNumber(2470000n), "247万");
  assert.equal(notchNumber(99999999n), "1亿");
  assert.equal(notchNumber(999999999999n), "1T");
  assert.equal(bytes(512), "512 B");
  assert.equal(bytes(1e12), "1.0 TB");
  if (host.timeZone === "Asia/Kathmandu") assert.equal(offset(end), "UTC+5:45");
  if (host.timeZone === "America/New_York") assert.equal(offset(end), "UTC−5");
  host.system = async () => "en-GB";
  await event("lifecycle", { type: "start" });
  assert.equal(localTime(end), "Dec 31 23:00");
  assert.equal(count(100000000), "100M");
  assert.equal(notchNumber(2470000n), "2.5M");
  assert.equal(notchNumber(999999n), "1M");
});
