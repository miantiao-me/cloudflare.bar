import {
  accent,
  muted,
  ink,
  text,
  label,
  note,
  space,
  row,
  column,
  divider,
  button,
  action,
  command,
  select,
} from "./controls.ts";
import { tabs, type Tab } from "./data.ts";
import { localTime, offset, t } from "./format.ts";
import {
  store as s,
  navigate,
  readAlert,
  openSettings,
  usingToken,
  logout,
  configure,
  paint,
} from "./state.ts";
import { type Plan } from "./usage.ts";

export const names = () => [
  t("Account", "账户"),
  t("Zones", "区域"),
  "Web",
  t("Usage & cost", "用量与成本"),
];
export function settings() {
  const c = s.config;
  return column(
    14,
    text(t("Account settings", "账户设置"), 19, ink, 550),
    column(
      6,
      label(t("Default tab", "默认标签页")),
      select(
        "default-tab",
        tabs.map((id, i) => ({ id, name: names()[i] })),
        c.defaultTab,
        (v) => configure({ defaultTab: v as Tab }),
      ),
    ),
    column(
      6,
      label(t("Workers plan", "Workers 套餐")),
      select(
        "plan",
        [
          { id: "unknown", name: t("Usage only", "仅查看用量") },
          { id: "free", name: t("Free", "免费版") },
          { id: "paid", name: t("Paid · Standard", "付费版 · 标准计费") },
        ],
        c.plan,
        (v) => configure({ plan: v as Plan }),
      ),
    ),
    c.plan === "paid" &&
      column(
        6,
        label(t("Billing day of month (UTC)", "账期起始日（UTC）")),
        select(
          "anchor",
          Array.from({ length: 31 }, (_, i) => ({
            id: String(i + 1),
            name: t(String(i + 1), i + 1 + " 日"),
          })),
          String(c.anchor),
          (id) => configure({ anchor: Number(id) }),
        ),
      ),
    divider(),
    label(t("Dedicated Plus Inbox", "专用 Plus 收件箱")),
    s.boxes.length > 0 &&
      select("inbox", [{ id: "", name: t("Off", "关闭") }, ...s.boxes], c.box, (box) =>
        configure({ box }),
      ),
    note(
      t(
        "In Cloudflare Alerts, add the Inbox webhook with CF-Webhook-Auth. Send budget alerts to its email address.",
        "在 Cloudflare 告警中添加收件箱 Webhook，认证头选 CF-Webhook-Auth。预算告警可发往同一收件箱的邮箱。",
      ),
    ),
    command("bind-inbox", t("Bind inboxes", "绑定收件箱"), () => openSettings("inbox")),
    command("preferences", t("Menu bar and notifications", "菜单栏与通知"), () => openSettings()),
    divider(),
    usingToken()
      ? command("manage-token", t("Manage API token", "管理 API 令牌"), () => openSettings())
      : s.expanded === "signout"
        ? column(
            8,
            note(
              t(
                "Disconnect, remove local credentials and clear account preferences?",
                "退出并清除本机凭据和这些账户的偏好？",
              ),
            ),
            row(
              command(
                "cancel-signout",
                t("Cancel", "取消"),
                () => {
                  s.expanded = "";
                  paint();
                },
                "cancel",
              ),
              command(
                "confirm-signout",
                t("Sign out", "退出登录"),
                () => void logout(),
                "confirm",
                s.busy,
              ),
            ),
          )
        : command(
            "signout",
            t("Sign out", "退出登录"),
            () => {
              s.expanded = "signout";
              paint();
            },
            "danger",
          ),
  );
}
export function alerts() {
  return column(
    10,
    row(
      text(t("Recent alerts", "最近告警"), 18, ink, 550),
      space(),
      action("bind", t("Settings", "设置"), "settings-3-line", () => navigate("settings")),
    ),
    s.boxes.find((b) => b.id === s.config.box)?.paused && note(t("Inbox paused", "收件箱已暂停")),
    s.inboxError && note(t("Inbox unavailable", "收件箱不可用")),
    !s.alerts.length && note(t("No recent alerts", "暂无告警")),
    ...s.alerts.map((a, i) =>
      column(
        6,
        button(
          "alert-" + i,
          a.title || t("Test", "测试"),
          () => readAlert(a),
          column(
            5,
            row(
              text(
                a.kind === "mail"
                  ? t("Mail", "邮件")
                  : a.kind === "info"
                    ? t("Unassigned", "未归属")
                    : a.kind === "test"
                      ? t("Test", "测试")
                      : a.state === "active"
                        ? t("Active", "未恢复")
                        : a.state === "resolved"
                          ? t("Resolved", "已恢复")
                          : t("Alert", "告警"),
                12,
                a.read ? muted : accent,
              ),
              space(),
              label(localTime(a.ts * 1000) + " " + offset(a.ts * 1000)),
            ),
            text(
              a.kind === "test" ? t("Webhook received", "Webhook 测试成功") : a.title,
              13,
              ink,
              a.read ? 400 : 550,
            ),
          ),
          { height: 52, fillWidth: true },
        ),
        s.expanded === a.key && !!a.detail && note(a.detail),
        s.expanded === a.key &&
          !!a.zone &&
          s.dir.zones.some((z) => z.id === a.zone) &&
          command("view-zone", t("View zone", "查看区域"), () => navigate("zone", a.zone)),
        s.expanded === a.key &&
          a.kind === "mail" &&
          command("view-usage", t("View usage", "查看用量"), () => navigate("usage")),
      ),
    ),
  );
}
