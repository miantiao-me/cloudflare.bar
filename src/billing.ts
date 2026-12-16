import type { Api } from "./api.ts";
import { withTimeout } from "./auth.ts";
import { cycle } from "./usage.ts";

type Charge = {
  BillingAccountId: string;
  BillingCurrency: string;
  BillingPeriodStart: string;
  BillingPeriodEnd?: string;
  ChargePeriodEnd: string;
  ChargeCategory: string;
  BilledCost: string;
  ServiceFamilyName?: string;
  x_ProductFamilyName?: string;
};
export type Bill = {
  from: number;
  through: number;
  amount: string;
  products: { name: string; amount: string }[];
};
export type Billing =
  | { status: "ok"; at: number; bill: Bill }
  | { status: "denied" | "empty" | "unavailable"; at: number; bill?: never };

// Keep decimal charge lines exact until the combined amount is rounded to cents.
function units(value: string) {
  const m = /^(-?)(\d+)(?:\.(\d+))?(?:[eE]([+-]?\d+))?$/.exec(value);
  if (!m) throw new Error("Invalid cost");
  const precision = 18 + Number(m[4] ?? 0) - (m[3]?.length ?? 0);
  if (precision < 0 || precision > 36) throw new Error("Unsupported precision");
  return BigInt(m[1] + m[2] + (m[3] ?? "")) * 10n ** BigInt(precision);
}
function display(value: bigint) {
  const cents = ((value < 0n ? -value : value) + 5n * 10n ** 15n) / 10n ** 16n;
  if (cents === 0n && value !== 0n) return value < 0n ? ">-$0.01" : "<$0.01";
  return (value < 0n ? "-$" : "$") + cents / 100n + "." + String(cents % 100n).padStart(2, "0");
}

export function parseBill(raw: string, id: string, now: number): Bill | undefined {
  const body = JSON.parse(
    raw.replace(/("BilledCost"\s*:\s*)(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)/g, '$1"$2"'),
  );
  const rows: Charge[] = body.result;
  if (
    !body.success ||
    !Array.isArray(rows) ||
    body.result_info?.total_count > rows.length ||
    body.result_info?.total_pages > 1
  )
    throw new Error("Incomplete charges");
  const products = new Map<string, bigint>();
  let total = 0n,
    from = 0,
    through = 0;
  for (const r of rows) {
    const start = Date.parse(r.BillingPeriodStart);
    const end = Date.parse(r.ChargePeriodEnd);
    if (r.BillingPeriodEnd) {
      const periodEnd = Date.parse(r.BillingPeriodEnd);
      if (!Number.isFinite(periodEnd) || periodEnd <= start || end > periodEnd)
        throw new Error("Invalid billing period");
      if (periodEnd <= now) continue;
    }
    if (
      r.BillingAccountId !== id ||
      r.ChargeCategory !== "Usage" ||
      r.BillingCurrency !== "USD" ||
      !(start <= now && end > start) ||
      typeof r.BilledCost !== "string" ||
      (from && start !== from)
    )
      throw new Error("Incompatible charges");
    from = start;
    through = Math.max(through, end);
    const amount = units(r.BilledCost);
    const name = r.ServiceFamilyName || r.x_ProductFamilyName || "Cloudflare";
    products.set(name, (products.get(name) ?? 0n) + amount);
    total += amount;
  }
  if (!products.size) return;
  return {
    from,
    through,
    amount: display(total),
    products: [...products]
      .filter(([, v]) => v !== 0n)
      .sort((a, b) => (a[1] === b[1] ? 0 : a[1] > b[1] ? -1 : 1))
      .map(([name, value]) => ({ name, amount: display(value) })),
  };
}

export async function billing(api: Api, id: string, anchor: number): Promise<Billing> {
  const at = Date.now();
  const base = "/accounts/" + id;
  try {
    return await withTimeout(async (signal) => {
      let response = await api.request(base + "/billable-usage", undefined, signal);
      const fallback = [401, 403, 404].includes(response.status);
      const [from] = cycle(at, anchor);
      if (fallback) {
        response = await api.request(
          base + "/billable/usage",
          {
            Metric: "cost",
            TimePeriod: { From: new Date(from).toISOString(), To: new Date(at).toISOString() },
          },
          signal,
        );
      }
      if (!response.ok)
        return { at, status: [401, 403].includes(response.status) ? "denied" : "unavailable" };
      const bill = parseBill(await response.text(), id, at);
      if (!bill) return { at, status: "empty" };
      // V2 filters consumption dates. Never label a partial query as the complete period.
      if (fallback && bill.from < from) return { at, status: "unavailable" };
      return { at, bill, status: "ok" };
    });
  } catch {
    return { at, status: "unavailable" };
  }
}
