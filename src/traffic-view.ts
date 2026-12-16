import { period, pointTime, chart, metrics, rank } from "./charts.ts";
import {
  n,
  accent,
  muted,
  ink,
  hover,
  text,
  label,
  note,
  space,
  row,
  column,
  icon,
  button,
  select,
} from "./controls.ts";
import { type Period } from "./data.ts";
import { bytes, count, t } from "./format.ts";
import { store as s, report, navigate, setPeriod, paint } from "./state.ts";
import { summary } from "./usage-view.ts";

function banner() {
  const alert = s.alerts.find((a) => a.state === "active");
  const caption = alert ? t("Active alert", "告警中") + " · " + alert.title : summary();
  return button(
    "summary",
    caption,
    () =>
      navigate(
        alert ? "alerts" : !s.billing?.bill && s.config.plan === "unknown" ? "settings" : "usage",
      ),
    row(
      text(caption, 12, accent, 550, { tooltipTruncated: true }),
      space(),
      icon("ri:arrow-right-s-line", accent, 14),
    ),
    { fillWidth: true, height: 34, background: accent + "13", padding: [0, 10] },
  );
}
function emptyMessage(hasReport: boolean) {
  if (s.busy) return t("Loading…", "加载中…");
  if (s.problem) return s.problem;
  if (hasReport)
    return t("No data for this metric in the selected period.", "所选时段内暂无此指标的数据。");
  if (s.page === "web")
    return t(
      "No Web Analytics site found in the past week.",
      "近一周没有 Web Analytics 站点数据。",
    );
  if (s.page === "zone" && s.dir.zonesUnavailable)
    return t(
      "Cannot list zones. Check Zone Read and refresh.",
      "无法获取区域列表，请检查区域读取权限并刷新。",
    );
  return t("No data for this period.", "所选时段暂无数据。");
}
export function analysis() {
  const p = s.page,
    web = p === "web",
    zone = p === "zone",
    d = report(p);
  const items = web ? s.sites : s.dir.zones;
  const choices: { id: typeof s.metric; name: string }[] = web
    ? [
        { id: "primary", name: t("Visits", "访问次数") },
        { id: "hits", name: t("Page views", "浏览量") },
      ]
    : [
        { id: "primary", name: t("Requests", "请求量") },
        { id: "transfer", name: t("Transfer", "传输量") },
        { id: "errors", name: t("5xx errors", "5xx 错误") },
        { id: "clientErrors", name: t("4xx errors", "4xx 错误") },
      ];
  const metric = s.metric;
  const title = choices.find((item) => item.id === metric)?.name ?? "";
  const series = d?.[metric];
  const delta =
    metric === "primary" && d?.previous && series
      ? (series.total / d.previous - 1) * 100
      : undefined;
  const range = n(
    "Row",
    { gap: 2, alignItems: "center" },
    ...([1, 7, 30] as Period[]).map((v) =>
      button(
        "range-" + v,
        period(v),
        () => setPeriod(v),
        text(period(v), 12, s.period === v ? accent : muted, 500),
        { background: s.period === v ? hover : "#00000000", width: v === 1 ? 56 : 42, height: 26 },
      ),
    ),
  );
  return column(
    13,
    p === "account" && banner(),
    (zone || web) && items.length > 0
      ? select("resource", items, web ? s.config.site : s.config.zone, (id) => navigate(p, id))
      : null,
    row(
      select("metric", choices, metric, (id) => {
        s.metric = id as typeof s.metric;
        paint();
      }),
      space(),
      range,
    ),
    !d || !series
      ? column(
          12,
          text("—", 34),
          n("Box", { height: 88, background: hover, radius: 6 }),
          note(emptyMessage(!!d)),
        )
      : column(
          10,
          row(
            text(metric === "transfer" ? bytes(series.total) : count(series.total), 34, ink, 550, {
              letterSpacing: -1,
            }),
            delta !== undefined && text((delta > 0 ? "+" : "") + delta.toFixed(1) + "%", 13, muted),
            space(),
            web &&
              d.vitals &&
              d.vitals.cls != null &&
              Number.isFinite(+d.vitals.cls) &&
              label("CLS p75  " + Number(d.vitals.cls).toFixed(3)),
          ),
          chart(d, 82, series.points, title, metric === "transfer"),
          row(label(pointTime(d, 0)), space(), label(pointTime(d, d.times.length - 1))),
          n(
            "Grid",
            { columns: 3, gap: 10 },
            ...metrics(d, web).map(([k, v]) => column(4, label(k), text(v, 16, ink, 550))),
          ),
        ),
    d &&
      rank(
        web ? t("Top pages", "热门页面") : zone ? t("Hostnames", "主机名") : t("Zones", "区域"),
        metric === "errors" && !zone ? d.other : d.ranks,
        web ? "web" : zone ? "host" : "zone",
      ),
    d &&
      (zone || web) &&
      rank(
        web ? t("Referrers", "引荐来源") : t("Status codes", "状态码"),
        d.other,
        web ? "web" : "status",
      ),
  );
}
