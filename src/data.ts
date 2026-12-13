import { Api, counter, optional, type Row, type Resource, type Scope } from "./api.ts";
export const day = 86400000;
export type Period = 1 | 7 | 30;
export const tabs = ["account", "zone", "web", "usage"] as const;
export type Tab = (typeof tabs)[number];
export type Page = Tab | "alerts" | "settings";
const hour = day / 24;
export function periodEnd(now: number, period: Period) {
  const d = new Date(now);
  // Subtract elapsed minutes to keep the second occurrence of a repeated hour.
  return period === 1
    ? now - (d.getMinutes() * 60000 + d.getSeconds() * 1000 + d.getMilliseconds())
    : new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}
export function bucketTime(end: number, period: Period, back: number) {
  if (period === 1) return end - back * hour;
  const d = new Date(end);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() - back).getTime();
}
export function aggregate(rows: Row[], period: Period, end: number, web = false) {
  const n = period === 1 ? 24 : period;
  const times = Array.from({ length: n }, (_, i) => bucketTime(end, period, n - i));
  const since = bucketTime(end, period, period === 30 ? n : 2 * n);
  const current = new Map<number, Row>();
  let previous: number | undefined = 0;
  for (const row of rows) {
    const time = Number(row.bucket) * 1000;
    if (!Number.isFinite(time)) throw new Error("Invalid time series");
    if (time >= end || time < since) continue;
    if (time < times[0]) {
      const value = counter(web ? row.visits : row.hits);
      previous = previous !== undefined && value !== undefined ? previous + value : undefined;
      continue;
    }
    if (!times.includes(time) || current.has(time)) throw new Error("Unexpected bucket");
    current.set(time, row);
  }
  // GROUP BY omits quiet intervals. A missing field in a returned row is unavailable.
  function series(field: string) {
    if (!current.size) return;
    const points: number[] = [];
    for (const time of times) {
      const row = current.get(time);
      const value = row ? counter(row[field]) : 0;
      if (value === undefined) return;
      points.push(value);
    }
    return { points, total: points.reduce((sum, value) => sum + value, 0) };
  }
  const hits = series("hits");
  return {
    times,
    previous,
    primary: web ? series("visits") : hits,
    hits,
    transfer: web ? undefined : series("transfer"),
    errors: web ? undefined : series("errors"),
    clientErrors: web ? undefined : series("clientErrors"),
  };
}
export async function sites(api: Api, id: string) {
  const end = Date.now();
  const data = await api.sql(
    { accountTag: id },
    "rumPageloadEvents",
    "siteTag, requestHost, COUNT(*) AS hits",
    end - 7 * day,
    end,
    "GROUP BY siteTag, requestHost ORDER BY hits DESC LIMIT 500",
  );
  const names = new Map<string, string>();
  for (const r of data)
    if (r.siteTag && !names.has(String(r.siteTag)))
      names.set(String(r.siteTag), String(r.requestHost));
  return Array.from(names, ([id, name]) => ({ id, name }));
}
export async function analytics(api: Api, account: string, period: Period, zone = "", site = "") {
  const web = !!site;
  const scope: Scope = zone ? { zoneTag: zone } : { accountTag: account };
  const table = web ? "rumPageloadEvents" : "httpRequests";
  const to = periodEnd(Date.now(), period);
  const n = period === 1 ? 24 : period;
  const from = bucketTime(to, period, n);
  // Cloudflare requires a literal timezone. Epoch seconds disambiguate DST folds.
  const tz = $metrix.timeZone || "UTC";
  if (!/^[a-zA-Z0-9_+/-]+$/.test(tz)) throw new Error("Invalid host time zone");
  const unit = period === 1 ? "HOUR" : "DAY";
  const filter = web ? "siteTag = $site" : "requestSource = 'eyeball'";
  const params: Record<string, string> = web ? { site } : {};
  const fields = web
    ? "countIf(refererHost != requestHost OR refererHost = '') AS visits"
    : "SUM(edgeResponseBytes) AS transfer, countIf(edgeResponseStatus >= 500) AS errors, countIf(edgeResponseStatus >= 400 AND edgeResponseStatus < 500) AS clientErrors";
  const trend = api.sql(
    scope,
    table,
    `toUnixTimestamp(toStartOfInterval(timestamp, INTERVAL '1' ${unit}, '${tz}')) AS bucket, COUNT(*) AS hits, ` +
      fields,
    period === 30 ? from : bucketTime(from, period, n),
    to,
    "GROUP BY bucket ORDER BY bucket LIMIT 64",
    filter,
    params,
  );
  const rank = (key: string) =>
    api.sql(
      scope,
      table,
      key + " AS label, COUNT(*) AS hits",
      from,
      to,
      "GROUP BY label ORDER BY hits DESC LIMIT 10",
      filter,
      params,
    );
  const primary = web ? "requestPath" : zone ? "clientRequestHttpHost" : "zoneTag";
  const [series, ranks, other, vital] = await Promise.all([
    trend,
    optional(rank(primary)),
    web || zone
      ? optional(rank(web ? "refererHost" : "edgeResponseStatus"))
      : optional(
          api.sql(
            scope,
            table,
            "zoneTag AS label, COUNT(*) AS hits",
            from,
            to,
            "GROUP BY label ORDER BY hits DESC LIMIT 10",
            filter + " AND edgeResponseStatus >= 500",
          ),
        ),
    web
      ? optional(
          api.sql(
            scope,
            "rumWebvitalsEvents",
            "quantileWeighted(0.75, largestContentfulPaintUs, if(largestContentfulPaintUs > 0, sampleInterval, 0)) AS lcp, quantileWeighted(0.75, interactionToNextPaintUs, if(interactionToNextPaintUs > 0, sampleInterval, 0)) AS inp, quantileWeighted(0.75, cumulativeLayoutShift, sampleInterval) AS cls, COUNT(*) AS hits",
            from,
            to,
            "",
            filter,
            params,
          ),
        )
      : undefined,
  ]);
  return {
    ...aggregate(series, period, to, web),
    period,
    to,
    ranks,
    other,
    vitals: Number(vital?.[0]?.hits) > 0 ? vital?.[0] : undefined,
    at: Date.now(),
  };
}
export type Traffic = Awaited<ReturnType<typeof analytics>>;
export type Directory = {
  zones: Resource[];
  zonesUnavailable?: boolean;
  workers?: number;
  classes?: number;
  namespaces?: Resource[];
};
// Some Pages zones appear in analytics and zone details but not in the account list.
export async function resolveZones(api: Api, account: string, dir: Directory, ids: string[]) {
  if (dir.zonesUnavailable) return;
  const missing = [...new Set(ids)].filter(
    (id) => /^[a-f0-9]{32}$/.test(id) && !dir.zones.some((z) => z.id === id),
  );
  const details = await Promise.all(missing.map((id) => optional(api.zone(account, id))));
  for (const zone of details) if (zone) dir.zones.push(zone);
}
export async function directory(api: Api, id: string): Promise<Directory> {
  const root = "/accounts/" + id + "/workers/";
  const [zones, workers, namespaces] = await Promise.all([
    optional(api.list("/zones?account.id=" + id + "&per_page=50")),
    optional(api.list(root + "scripts")),
    optional(api.list(root + "durable_objects/namespaces?per_page=100")),
    optional(api.inspect(id)),
  ]);
  const classes = namespaces?.every((n) => n.script && n.class)
    ? new Set(namespaces.map((n) => n.script + "/" + n.class)).size
    : undefined;
  return {
    zones: zones ?? [],
    zonesUnavailable: !zones,
    workers: workers?.length,
    classes,
    namespaces,
  };
}
