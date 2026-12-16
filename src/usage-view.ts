import { tone, track, rank } from "./charts.ts";
import {
  accent,
  ink,
  text,
  label,
  note,
  space,
  row,
  column,
  divider,
  icon,
  button,
  command,
} from "./controls.ts";
import { count, calendar, localTime, offset, t } from "./format.ts";
import { store as s, navigate, openSettings, usingToken } from "./state.ts";
import { allowances } from "./usage.ts";

export function summary() {
  const amount = s.billing?.bill?.amount;
  if (amount) return t("Account usage charges · ", "账户用量费 · ") + amount;
  if (s.config.plan === "unknown") return t("Set Workers plan", "设置 Workers 套餐");
  const usage = s.usage;
  if (usage?.workerRequests !== undefined)
    return t("Workers fetches · ", "Workers 请求 · ") + count(usage.workerRequests);
  if (usage?.objectRequests !== undefined)
    return t("DO calls · ", "DO 调用 · ") + count(usage.objectRequests);
  return s.busy ? t("Loading usage…", "加载用量中…") : t("Usage unavailable", "用量暂不可用");
}
function meter(name: string, value: number | undefined, limit: number, unit = "") {
  if (value === undefined) return row(label(name), space(), label("—"));
  const fraction = limit ? value / limit : 0;
  return column(
    6,
    row(
      text(name),
      space(),
      text(count(value) + (limit ? " / " + count(limit) : "") + unit, 12, ink, 500),
    ),
    !!limit && track(fraction, tone(fraction)),
  );
}
function billingMessage() {
  if (!usingToken())
    return t(
      "OAuth cannot read billing data. To see charges, use an API token with Billing Read.",
      "OAuth 不支持读取账单。查看用量费需配置含 Billing Read 权限的 API 令牌。",
    );
  switch (s.billing?.status) {
    case "denied":
      return t(
        "Billing access denied. Check Billing Read and account access.",
        "无法读取账单，请检查令牌的 Billing Read 权限和账户范围。",
      );
    case "empty":
      return t(
        "Cloudflare has not reported usage charges for this period.",
        "Cloudflare 尚未返回本期用量费。",
      );
    case "unavailable":
      return t(
        "Usage charges unavailable. Check your Cloudflare bill.",
        "用量费暂不可用，请在 Cloudflare 核对账单。",
      );
    default:
      return t("Loading usage charges…", "正在读取用量费…");
  }
}
export function usagePage() {
  const u = s.usage,
    paid = s.config.plan === "paid",
    free = s.config.plan === "free";
  const limits = allowances[s.config.plan];
  const bill = s.billing?.bill;

  return column(
    14,
    button(
      "plan",
      t("Workers plan", "Workers 套餐"),
      () => navigate("settings"),
      row(
        text(
          paid
            ? t("Workers Paid", "Workers 付费版")
            : free
              ? t("Workers Free", "Workers 免费版")
              : t("Set Workers plan", "设置 Workers 套餐"),
          13,
          accent,
          550,
        ),
        space(),
        u &&
          label(
            (paid
              ? calendar(u.from, true) + " – " + calendar(u.to - 1, true)
              : calendar(u.from, true)) + " UTC",
          ),
        icon("ri:arrow-right-s-line"),
      ),
      { fillWidth: true },
    ),
    bill &&
      column(
        6,
        row(
          label(t("Account usage charges", "账户用量费")),
          space(),
          label(calendar(bill.from, true) + " – " + calendar(bill.through - 1, true) + " UTC"),
        ),
        text(bill.amount, 32, ink, 550),
        ...bill.products.map((item) =>
          row(label(item.name), space(), text(item.amount, 13, ink, 500, { shrink: 0 })),
        ),
        note(
          t(
            "Cloudflare Billable Usage · Excludes subscriptions and taxes.",
            "来自 Cloudflare 计费用量，不含固定订阅费和税费。",
          ),
        ),
        divider(),
      ),
    !bill && note(billingMessage()),
    (!usingToken() || s.billing?.status === "denied") &&
      command(
        "billing-token",
        usingToken()
          ? t("Edit API token", "修改 API 令牌")
          : t("Set up API token", "设置 API 令牌"),
        () => openSettings(),
      ),
    command("billing", t("View Cloudflare billing ↗", "查看 Cloudflare 账单 ↗"), () =>
      $metrix.openURL("https://dash.cloudflare.com/" + encodeURIComponent(s.id) + "/billing"),
    ),
    u && label(t("Compute usage · Cloudflare Analytics", "计算用量 · Cloudflare 分析")),
    u &&
      note(
        t(
          "Analytics may be sampled. Limits reflect the selected plan. DO calls exclude WebSocket messages.",
          "分析数据可能经过采样。额度按所选套餐展示，DO 调用不含 WebSocket 消息。",
        ),
      ),
    u && meter(t("Workers fetches", "Workers 请求"), u.workerRequests, limits.workerRequests),
    u && meter("Workers CPU", u.cpuMs, limits.cpuMs, " ms"),
    u &&
      meter(
        t("DO · HTTP, RPC, alarms", "DO · HTTP、RPC、闹钟"),
        u.objectRequests,
        limits.objectRequests,
      ),
    free && u && label(t("Next reset · ", "下次重置 · ") + localTime(u.to) + " " + offset(u.to)),
    divider(),
    label(t("Deployment limits", "部署配额")),
    meter("Workers", s.dir.workers, limits.deployments),
    meter(t("DO classes", "DO 类"), s.dir.classes, limits.deployments),
    u && rank("Workers", u.topWorkers, "worker"),
    u && rank("Durable Objects", u.topObjects, "object"),
    (free || paid) &&
      column(
        9,
        divider(),
        label(t("Additional DO allowances · usage unavailable", "其他 DO 额度 · 暂无用量")),
        row(
          text(t("Duration", "时长")),
          space(),
          label(
            paid
              ? t("400K GB·s / month", "40 万 GB·s / 月")
              : t("13K GB·s / day", "1.3 万 GB·s / 日"),
          ),
        ),
        row(
          text(t("SQLite reads / writes", "SQLite 读取 / 写入")),
          space(),
          label(
            paid
              ? t("25B / 50M monthly", "250 亿 / 5000 万行每月")
              : t("5M / 100K daily", "500 万 / 10 万行每日"),
          ),
        ),
        row(
          text(t("SQLite storage", "SQLite 存储")),
          space(),
          label(paid ? t("5 GB-month", "5 GB·月") : "5 GB"),
        ),
      ),
  );
}
