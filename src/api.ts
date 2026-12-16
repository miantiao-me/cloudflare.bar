import { Auth, LoginRequired, withTimeout } from "./auth.ts";
export type Resource = { id: string; name: string; class?: string; script?: string };
export type Row = Record<string, string | number>;
export function counter(value: unknown) {
  if (typeof value !== "number" && (typeof value !== "string" || !value.trim())) return;
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? n : undefined;
}
export type Scope = { accountTag: string } | { zoneTag: string };
export type Table =
  | "httpRequests"
  | "rumPageloadEvents"
  | "rumWebvitalsEvents"
  | "workersInvocations"
  | "durableObjectsInvocations";
export class ApiError extends Error {
  constructor(readonly status: number) {
    super(String(status));
  }
}
export class Api {
  private retryAt = 0;
  private catalog?: Set<string>;
  constructor(readonly auth: Auth) {}
  async request(path: string, body?: unknown, signal?: AbortSignal) {
    if (this.retryAt > Date.now()) throw new ApiError(429);
    const send = (token: string, reqSignal: AbortSignal) =>
      fetch("https://api.cloudflare.com/client/v4" + path, {
        redirect: "manual",
        signal: reqSignal,
        method: body ? "POST" : "GET",
        headers: {
          Authorization: "Bearer " + token,
          ...(body ? { "Content-Type": "application/json" } : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
      });
    const run = async (reqSignal: AbortSignal) => {
      const token = await this.auth.access();
      let res = await send(token, reqSignal);
      if (res.status === 401 && !this.auth.usesToken)
        res = await send(await this.auth.access(token), reqSignal);
      return res;
    };
    return signal ? run(signal) : withTimeout(run);
  }
  private async call<T = Resource[]>(path: string, body?: unknown) {
    return withTimeout(async (signal) => {
      const res = await this.request(path, body, signal);
      if (res.status === 401) throw new LoginRequired();
      if (!res.ok) {
        const retry = res.headers.get("Retry-After");
        if (retry)
          this.retryAt = Number.isFinite(+retry)
            ? Date.now() + Number(retry) * 1000
            : Date.parse(retry);
        throw new ApiError(res.status);
      }
      return (await res.json()) as {
        result?: T;
        result_info?: { total_pages?: number; total_count?: number };
        data?: Row[];
        datasets?: { name: string }[];
      };
    });
  }
  async list(path: string) {
    const rows: Resource[] = [];
    for (let page = 1; ; page++) {
      const { result, result_info: info } = await this.call(
        path + (page > 1 ? (path.includes("?") ? "&" : "?") + "page=" + page : ""),
      );
      if (!Array.isArray(result)) throw new ApiError(502);
      rows.push(...result);
      if (
        !info ||
        (info.total_count != null
          ? rows.length >= info.total_count
          : page >= (info.total_pages ?? 1))
      )
        return rows;
      if (!result.length || page >= 200) throw new ApiError(502);
    }
  }
  async zone(account: string, id: string): Promise<Resource | undefined> {
    const { result } = await this.call<Resource & { account?: { id: string } }>("/zones/" + id);
    if (result?.id === id && result.account?.id === account && result.name)
      return { id, name: result.name };
  }
  async inspect(id: string) {
    const { datasets } = await this.call(
      "/analytics/sql/introspection?account_tag=" + id + "&include_wae=false&include_lex=false",
    );
    this.catalog = new Set(datasets?.map((d) => d.name));
  }
  async sql(
    scope: Scope,
    table: Table,
    fields: string,
    from: number,
    to: number,
    clause = "",
    filter = "",
    params: Record<string, string> = {},
  ) {
    const name = "events." + table;
    if (this.catalog?.size && !this.catalog.has(name)) throw new ApiError(404);
    const query =
      "SELECT " +
      fields +
      " FROM " +
      name +
      " WHERE timestamp >= $since AND timestamp < $until" +
      (filter ? " AND " + filter : "") +
      (clause ? " " + clause : "") +
      " FORMAT JSON";
    const date = (d: number) => new Date(d).toISOString().replace(/\.\d+Z$/, "Z");
    const { data } = await this.call("/analytics/sql", {
      query,
      scope,
      params: { since: date(from), until: date(to), ...params },
    });
    if (!Array.isArray(data)) throw new ApiError(502);
    return data;
  }
}
export async function optional<T>(promise: Promise<T>) {
  try {
    return await promise;
  } catch (e) {
    if (e instanceof LoginRequired) throw e;
    return undefined;
  }
}
