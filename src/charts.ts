import { counter, type Row } from "./api.ts";
import {
  n,
  accent,
  muted,
  ink,
  line,
  text,
  label,
  space,
  row,
  column,
  icon,
  button,
} from "./controls.ts";
import { type Traffic } from "./data.ts";
import { bytes, count, calendar, localTime, offset, t } from "./format.ts";
import { store as s, navigate } from "./state.ts";

export const period = (v = s.period) => (v === 1 ? t("24h", "24小时") : t(v + "d", v + "天"));
export const tone = (value: number) => (value >= 0.8 ? accent : muted);
const pct = (value?: number, total?: number) =>
  value !== undefined && total ? ((value / total) * 100).toFixed(2) + "%" : "—";
export const pointTime = (d: Traffic, i: number) =>
  d.period === 1 ? localTime(d.times[i]) : calendar(d.times[i]);
export function chart(
  data: Traffic,
  height = 82,
  points = data.primary?.points,
  name = t("Requests", "请求量"),
  transfer = false,
  color = accent,
) {
  if (!points) return;
  return n("Chart", {
    type: "area",
    height,
    fillWidth: true,
    axes: false,
    grid: false,
    appear: false,
    hover: true,
    strokeWidth: 2,
    series: [
      {
        name,
        color,
        fill: { from: 0.22, to: 0.01 },
        points: points.map((y, x) => ({
          x,
          y,
          label: pointTime(data, x) + (data.period === 1 ? " " + offset(data.times[x]) : ""),
          valueLabel: transfer ? bytes(y) : String(y),
        })),
      },
    ],
  });
}
export function metrics(d: Traffic, web: boolean) {
  const v = d.vitals;
  return web
    ? [
        [t("Page views", "浏览量"), count(d.hits?.total)],
        ["LCP p75", v && +v.lcp > 0 ? (+v.lcp / 1e6).toFixed(2) + " s" : "—"],
        ["INP p75", v && +v.inp > 0 ? Math.round(+v.inp / 1000) + " ms" : "—"],
      ]
    : [
        [t("Transfer", "传输量"), bytes(d.transfer?.total)],
        ["4xx", pct(d.clientErrors?.total, d.hits?.total)],
        ["5xx", pct(d.errors?.total, d.hits?.total)],
      ];
}
export function track(fraction: number, color: string) {
  const clamped = Number.isFinite(fraction) ? Math.max(0, Math.min(1, fraction)) : 0;
  const widthPercent = Math.max(1, Math.round(clamped * 100));
  return n(
    "Row",
    { height: 4, radius: 2, background: line, fillWidth: true },
    clamped > 0 && n("Box", { height: 4, radius: 2, widthPercent, background: color }),
  );
}
export function rank(title: string, list?: Row[], kind = "") {
  const value = (r: Row) => counter(kind === "worker" || kind === "object" ? r.requests : r.hits);
  const max = Math.max(0, ...(list ?? []).map((r) => value(r) ?? 0));
  return column(
    7,
    row(
      label(title),
      space(),
      label(
        kind === "web"
          ? t("Views", "浏览量")
          : kind === "zone" && s.metric === "errors"
            ? "5xx"
            : t("Requests", "请求量"),
      ),
    ),
    ...(list?.length
      ? list.map((r, i) => {
          const id = String(r.label);
          const amount = value(r);
          let name = id;
          if (kind === "zone") name = s.dir.zones.find((z) => z.id === id)?.name ?? id.slice(0, 8);
          if (kind === "object") {
            const obj = s.dir.namespaces?.find((o) => o.id === id);
            name = obj?.class ? obj.script + " / " + obj.class : id.slice(0, 10);
          }
          if (kind === "web") name = id.split(/[?#]/)[0] || t("Direct", "直接访问");
          const content = column(
            5,
            row(
              text(name, 13, ink, 400, { tooltipTruncated: true }),
              space(),
              text(count(amount), 13, ink, 500, {
                shrink: 0,
                ...(amount !== undefined && count(amount) !== String(amount)
                  ? { tooltip: String(amount) }
                  : {}),
              }),
              kind === "zone" && icon("ri:arrow-right-s-line", muted, 13),
            ),
            track(
              max > 0 && amount !== undefined ? amount / max : 0,
              i === 0 ? accent : accent + "99",
            ),
          );
          return kind === "zone"
            ? button("zone-" + i, name, () => navigate("zone", id), content, {
                fillWidth: true,
                height: 36,
              })
            : content;
        })
      : [label(list ? t("No activity", "暂无数据") : t("Unavailable", "暂不可用"))]),
  );
}
