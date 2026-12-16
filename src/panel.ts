import {
  n,
  media,
  accent,
  muted,
  bg,
  ink,
  hover,
  text,
  label,
  note,
  space,
  row,
  icon,
  mark,
  button,
  action,
  command,
  select,
} from "./controls.ts";
import { tabs } from "./data.ts";
import { localTime, offset, t } from "./format.ts";
import { names, settings, alerts } from "./preferences.ts";
import {
  store as s,
  report,
  refresh,
  navigate,
  selectAccount,
  openSettings,
  usingToken,
  connect,
  paint,
} from "./state.ts";
import { analysis } from "./traffic-view.ts";
import { usagePage } from "./usage-view.ts";

export function panel() {
  const ready = s.phase === "ready",
    setup = s.phase === "setup",
    invalidToken = usingToken() && s.phase === "expired";
  const heading = row(
    icon(mark, accent, 22),
    text("Cloudflare", 15, ink, 600),
    space(),
    ready && s.accounts.length > 1
      ? select("account", s.accounts, s.id, (id) => void selectAccount(id))
      : ready && label(s.accounts.find((a) => a.id === s.id)?.name || ""),
    ready &&
      s.boxes.some((b) => b.id === s.config.box) &&
      action(
        "alerts",
        t("Alerts", "告警"),
        "notification-3-line",
        () => navigate("alerts"),
        s.alerts.some((a) => !a.read),
      ),
    ready &&
      action(
        "refresh",
        s.busy ? t("Refreshing…", "刷新中…") : t("Refresh", "刷新"),
        "refresh-line",
        () => void refresh(true),
        false,
        { disabled: s.busy, spin: s.busy },
      ),
    action("settings", t("Settings", "设置"), "settings-3-line", () =>
      ready ? navigate(s.page === "settings" ? s.config.defaultTab : "settings") : openSettings(),
    ),
  );
  const stamp = s.page === "usage" ? (s.usage?.at ?? s.billing?.at) : report(s.page)?.at;
  const body = ready
    ? [
        n(
          "Row",
          { gap: 3, background: hover, padding: 3, radius: 8, shrink: 0 },
          ...names().map((name, i) =>
            button(
              "tab-" + tabs[i],
              name,
              () => navigate(tabs[i]),
              text(name, 12, s.page === tabs[i] ? ink : muted, 550),
              { background: s.page === tabs[i] ? bg : "#00000000", grow: i === 3 ? 1.5 : 1 },
            ),
          ),
        ),
        n(
          "Scroll",
          { key: s.page, fillWidth: true, grow: 1, minHeight: 0 },
          s.page === "settings"
            ? settings()
            : s.page === "alerts"
              ? alerts()
              : s.page === "usage"
                ? usagePage()
                : analysis(),
        ),
        stamp || s.problem || s.busy
          ? row(
              label(
                s.busy
                  ? t("Refreshing…", "刷新中…")
                  : s.problem ||
                      (s.page === "usage"
                        ? t("Last updated", "更新于")
                        : t("Sampled data", "采样数据")),
              ),
              space(),
              stamp ? label(localTime(stamp) + " " + offset(stamp)) : null,
            )
          : null,
      ]
    : [
        space(),
        text(t("Cloudflare Analytics", "Cloudflare 分析"), 21, ink, 550),
        note(
          s.problem ||
            (setup
              ? t(
                  "Enter an API token for analytics and billing, or an OAuth Client ID for analytics only.",
                  "填写 API 令牌可查看分析和账单，使用 OAuth 客户端 ID 可查看分析。",
                )
              : invalidToken
                ? t(
                    "API token rejected. Replace it or clear it to use OAuth.",
                    "API 令牌无效，请更换令牌或清空后使用 OAuth。",
                  )
                : s.phase === "expired"
                  ? t("Authorization expired or cancelled.", "授权已过期或取消。")
                  : t(
                      "Read traffic, performance and usage for your account.",
                      "查看账户流量、网站性能和计算用量。",
                    )),
        ),
        space(),
        command(
          "connect",
          s.busy
            ? t("Connecting…", "连接中…")
            : setup
              ? t("Set up connection", "配置连接")
              : invalidToken
                ? t("Edit API token", "修改 API 令牌")
                : s.phase === "error" || usingToken()
                  ? t("Retry", "重试")
                  : t("Sign in with Cloudflare", "使用 Cloudflare 登录"),
          () => (setup || invalidToken ? openSettings() : void connect(s.phase !== "error")),
          "primary",
          s.busy,
        ),
      ];
  return n(
    "Themed",
    {
      theme: media?.matches ? "vantablack" : "white",
      preferredWidth: 400,
      preferredHeight: ready ? 584 : 230,
      fill: true,
      fontSize: 13,
      background: bg,
      textColor: ink,
      shortcuts: ready
        ? {
            "CmdOrCtrl+R": () => void refresh(true),
            Escape: () => {
              if (s.expanded) {
                s.expanded = "";
                paint();
                return;
              }
              navigate(s.config.defaultTab);
            },
            ...Object.fromEntries(
              tabs.map((page, i) => ["CmdOrCtrl+" + (i + 1), () => navigate(page)]),
            ),
          }
        : {},
    },
    n(
      "Column",
      { safeArea: true, fill: true, minHeight: 0, padding: [11, 16, 12, 16], gap: 12 },
      heading,
      ...body,
    ),
  );
}
