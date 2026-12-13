import { type Api, counter, optional } from "./api.ts";
import { day } from "./data.ts";

// Standard published allowances. Custom plans show observed usage only.
export const allowances = {
  unknown: { workerRequests: 0, cpuMs: 0, objectRequests: 0, deployments: 0 },
  free: { workerRequests: 100_000, cpuMs: 0, objectRequests: 100_000, deployments: 100 },
  paid: {
    workerRequests: 10_000_000,
    cpuMs: 30_000_000,
    objectRequests: 1_000_000,
    deployments: 500,
  },
};
export type Plan = keyof typeof allowances;

export function cycle(now: number, anchor: number) {
  const d = new Date(now);
  const date = (m: number) => {
    const y = d.getUTCFullYear();
    return Date.UTC(y, m, Math.min(anchor, new Date(Date.UTC(y, m + 1, 0)).getUTCDate()));
  };
  const m = d.getUTCMonth() - (date(d.getUTCMonth()) > now ? 1 : 0);
  return [date(m), date(m + 1)];
}

export async function usage(api: Api, id: string, plan: Plan, anchor: number) {
  const at = Date.now();
  const today = Math.floor(at / day) * day;
  const [from, to] = plan === "paid" ? cycle(at, anchor) : [today, today + day];
  const query = (kind: "workers" | "objects", ranking = false) => {
    const workers = kind === "workers";
    const field = workers ? "scriptName" : "namespaceId";
    const condition = workers
      ? "invocationType = 'fetch'"
      : "invocationType = 'http' OR invocationType = 'jsrpc' OR invocationType = 'alarm'";
    return optional(
      api.sql(
        { accountTag: id },
        workers ? "workersInvocations" : "durableObjectsInvocations",
        (ranking ? field + " AS label, " : "") +
          "countIf(" +
          condition +
          ") AS requests" +
          (workers && !ranking ? ", SUM(cpuTimeUs) AS cpu" : ""),
        from,
        at,
        ranking ? "GROUP BY label ORDER BY requests DESC LIMIT 5" : "",
        "isPreview = 0",
      ),
    );
  };
  const [workers, objects, topWorkers, topObjects] = await Promise.all([
    query("workers"),
    query("objects"),
    query("workers", true),
    query("objects", true),
  ]);
  const cpu = counter(workers?.[0]?.cpu);
  return {
    workerRequests: counter(workers?.[0]?.requests),
    objectRequests: counter(objects?.[0]?.requests),
    cpuMs: cpu === undefined ? undefined : cpu / 1000,
    topWorkers,
    topObjects,
    from,
    to,
    plan,
    at,
  };
}
export type Usage = Awaited<ReturnType<typeof usage>>;

export function quotaLevel(data: Usage) {
  const limits = allowances[data.plan];
  let highest = 0;
  for (const key of ["workerRequests", "objectRequests", "cpuMs"] as const) {
    const used = data[key];
    if (limits[key] && used !== undefined) highest = Math.max(highest, used / limits[key]);
  }
  return highest >= 1 ? 2 : highest >= 0.8 ? 1 : 0;
}
