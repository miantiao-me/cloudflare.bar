import { counter } from "./api.ts";
import { period, chart, metrics } from "./charts.ts";
import { n, theme, accent, text, space, row, icon, mark } from "./controls.ts";
import { bytes, clockTime, count, notchMoney, notchNumber, t } from "./format.ts";
import { panel } from "./panel.ts";
import { store as s, report } from "./state.ts";
import { summary } from "./usage-view.ts";

function trayMetric() {
  const empty = { title: "", prefix: "", value: "CF" };
  const number = (n?: number) =>
    n !== undefined && Number.isFinite(n)
      ? { title: count(n), prefix: "", value: notchNumber(BigInt(Math.round(n))) }
      : empty;
  if (s.phase !== "ready") return empty;
  const u = s.usage;
  switch (s.inputs.tray) {
    case "icon":
      return empty;
    case "workers":
      return number(u?.workerRequests);
    case "visits":
      return number(report("web")?.primary?.total);
    case "traffic":
      return number(report("account")?.hits?.total);
  }
  const amount = s.billing?.bill?.amount;
  if (amount) return { title: amount, prefix: "$", value: notchMoney(amount) };
  return number(report("account")?.hits?.total);
}
function widget(size: "small" | "medium" | "large") {
  const windows = $metrix.platform === "windows";
  const square = size === (windows ? "medium" : "small"),
    large = size === "large";
  const wt = (value: string, fontSize = 12, color = "primary", fontWeight = 500) =>
    n("Text", { text: value, fontSize, color, fontWeight, maxLines: 1 });
  const d = report("account");
  const stamp = d
    ? (s.problem ? t("Stale", "未更新") : period()) + " · " + clockTime(d.at)
    : period();
  const heading = n(
    "Row",
    { gap: 5, alignItems: "center" },
    wt("Cloudflare", 13, accent, 600),
    space(),
    wt(stamp, 11, "secondary"),
  );
  if (!d)
    return n(
      "Column",
      { gap: 6 },
      heading,
      space(),
      wt(
        s.billing?.bill
          ? summary()
          : s.phase === "expired"
            ? t("Sign in again", "重新登录")
            : s.problem ||
              (s.phase === "ready" ? t("No data", "暂无数据") : t("Connect account", "连接账户")),
      ),
      space(),
    );
  const trend =
    d.hits &&
    n("Chart", {
      type: "area",
      height: square ? 30 : large ? 66 : 42,
      strokeWidth: 1.6,
      series: [{ color: accent, points: d.hits.points }],
    });
  const primary = n(
    "Column",
    { gap: 2 },
    wt(t("Requests", "请求量"), 11, "secondary"),
    wt(count(d.hits?.total), square ? 23 : 26, "primary", 600),
  );
  return n(
    "Column",
    { gap: large ? 12 : 5 },
    heading,
    square ? primary : n("Row", { gap: 10, alignItems: "center" }, primary, trend),
    square && trend,
    s.billing?.bill || (large && s.usage && s.config.plan !== "unknown")
      ? wt(summary(), 11, "secondary")
      : !d.hits
        ? wt(t("No data", "暂无数据"), 11, "secondary")
        : !large && wt(bytes(d.transfer?.total), 11, "secondary"),
    large &&
      n(
        "Grid",
        { columns: 3, gap: 6 },
        ...metrics(d, false).map(([k, v]) =>
          n("Column", { gap: 4 }, wt(k, 11, "secondary"), wt(v, 14)),
        ),
      ),
    large && n("Divider"),
    ...(large
      ? (d.ranks ?? [])
          .slice(0, 3)
          .map((r) =>
            n(
              "Row",
              { gap: 4 },
              wt(s.dir.zones.find((z) => z.id === r.label)?.name ?? String(r.label).slice(0, 8)),
              space(),
              wt(count(counter(r.hits))),
            ),
          )
      : []),
  );
}
export function view() {
  theme();
  const data = report("account");
  const metric = trayMetric();
  const hot = s.activity > Date.now();
  const { prefix, value } = hot ? { prefix: "", value: "!" } : metric;
  const wide = value.length >= 5 || /[万亿]/.test(value);
  const size = value.length === 5 && /[万亿]/.test(value) ? 9 : wide ? 10 : 12;
  const cloud = icon(mark, "#ff974e", 16);
  return {
    panel: panel(),
    tray: { icon: mark, title: metric.title },
    widget: { small: widget("small"), medium: widget("medium"), large: widget("large") },
    notch:
      $metrix.platform === "linux"
        ? undefined
        : {
            minimal: cloud,
            compact: {
              leading: prefix
                ? n(
                    "Row",
                    { gap: 3, alignItems: "center" },
                    cloud,
                    text(prefix, 11, "#ffffff", 550),
                  )
                : cloud,
              trailing: text(value, size, hot ? "#ff974e" : "#ffffff", 550),
            },
            expanded: n(
              "Column",
              { padding: 14, fillWidth: true, gap: 10 },
              row(
                cloud,
                text("Cloudflare", 14, "#ffffff", 600),
                space(),
                text(period(), 12, "#b5b5bd"),
              ),
              hot && text(t("New service alert", "新服务告警"), 13, "#ff974e"),
              data?.hits
                ? row(
                    text(count(data.hits.total) + " " + t("requests", "次请求"), 17, "#ffffff"),
                    space(),
                    text(bytes(data.transfer?.total), 14, "#dddde0"),
                  )
                : text(t("Open Cloudflare", "打开 Cloudflare"), 13, "#dddde0"),
              data && chart(data, 62, undefined, undefined, false, "#ff974e"),
              (s.billing?.bill || (s.usage && s.usage.plan !== "unknown")) &&
                text(summary(), 12, "#ff974e"),
            ),
            ...(hot ? { activity: { id: String(s.activity), expiresAt: s.activity } } : {}),
          },
  };
}
