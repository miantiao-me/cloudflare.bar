[English](README.md) | 简体中文

# Cloudflare 看板（Metrix.Bar）

在 [Metrix.Bar](https://metrix.bar/) 中查看 Cloudflare 账户与区域流量、Web Analytics 网站体验、Workers 与 Durable Objects 用量、Cloudflare 已上报的用量费以及可选的账户告警。

[下载 cloudflare.bar](dist/cloudflare.bar?raw=1) · [获取 Metrix.Bar](https://metrix.bar/)

|                                                                                                                      面板                                                                                                                       |                                                                                                                                 大号小组件                                                                                                                                 |                      刘海屏                      |
| :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------: | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------: | :----------------------------------------------: |
| <picture><source media="(prefers-color-scheme: dark)" srcset="docs/zh-CN-panel-dark.webp" /><source media="(prefers-color-scheme: light)" srcset="docs/zh-CN-panel-light.webp" /><img src="docs/zh-CN-panel-light.webp" alt="面板" /></picture> | <picture><source media="(prefers-color-scheme: dark)" srcset="docs/zh-CN-widget.large-dark.webp" /><source media="(prefers-color-scheme: light)" srcset="docs/zh-CN-widget.large-light.webp" /><img src="docs/zh-CN-widget.large-light.webp" alt="大号小组件" /></picture> | <img src="docs/zh-CN-notch.webp" alt="刘海屏" /> |

## 可以帮你做什么

- **查看账户与区域流量**：追踪最近 24 个完整小时、7 天或 30 个完整本地自然日的请求量、传输量、4xx 和 5xx 比例；支持按流量或 5xx 排列区域，点击任意域名即可深入查看主机名和状态码分布。
- **关注网站体验与核心指标**：自动列出近 7 天有 Web Analytics 数据的站点，查看访问次数、浏览量、热门页面、引荐来源，以及加权第 75 百分位的 LCP、INP 和 CLS。
- **掌握 Workers、Durable Objects 与真实用量费**：展示 Cloudflare 计费用量（Billable Usage）直接返回的美元金额和产品明细，配合 Workers 请求、CPU 时间、Durable Objects 调用和部署配额进度，不做任何本地费用估算。
- **多形态随时预览**：在菜单栏和刘海屏（macOS 与 Windows）常驻用量费、请求量、Workers 请求或网站访问次数，并支持小、中、大三档桌面小组件。
- **接收 Cloudflare 告警（可选）**：绑定专用 Metrix.Bar Plus 收件箱即可在面板内查看 Cloudflare Webhook 告警和预算邮件，并按需开启系统通知。

## 安装与连接

需要 **Metrix.Bar 0.5.0 或更高版本**。

1. 下载 [cloudflare.bar](dist/cloudflare.bar?raw=1) 并导入 [Metrix.Bar](https://metrix.bar/)。
2. 打开 Metrix.Bar 中的看板设置。**如需查看完整功能及用量费，推荐使用 API 令牌**；如果只看流量、网站体验和计算用量，也可以使用 OAuth。
3. 保存后在面板顶部选择账户（多账户时可切换）。打开面板右上角「设置」，为每个账户分别配置默认标签页、Workers 套餐和可选收件箱。

### 方式一：使用 API 令牌（推荐）

打开 [Cloudflare 个人资料 → API 令牌](https://dash.cloudflare.com/profile/api-tokens)，选择「创建令牌」并[创建自定义令牌](https://developers.cloudflare.com/fundamentals/api/get-started/create-token/)。完整功能需要以下五项只读权限：

| 范围 | 权限                                               | 必需/可选 | 用途                                                             |
| ---- | -------------------------------------------------- | --------- | ---------------------------------------------------------------- |
| 帐户 | 帐户设置 → 读取（Account Settings）                | 必需      | 列出可访问的账户                                                 |
| 帐户 | 帐户分析 → 读取（Account Analytics）               | 必需      | 查询账户、区域、Web、Workers 和 Durable Objects 的分析数据       |
| 帐户 | 账单 → 读取（Billing）                             | 可选      | 查看本期已上报的美元用量费与产品明细                             |
| 帐户 | Workers → 元数据读取（Workers Metadata Read-Only） | 可选      | 统计 Worker 部署数量和 Durable Objects（DO）类数量，识别命名空间 |
| 区域 | 区域 → 读取（Zone）                                | 可选      | 显示域名（而非区域 ID）并启用区域选择器                          |

配置资源范围：

- **帐户资源**：包含要监控的账户（或选择「所有帐户」）。
- **区域资源**：包含「来自帐户的所有区域」（或「所有账户中的所有区域」）。

无需任何写入权限或告警管理权限。[帐户分析权限](https://developers.cloudflare.com/analytics/sql-api/get-started/)已覆盖所选账户下的区域分析，缩小区域资源列表不会限制分析查询。

将令牌原文粘贴到 Metrix.Bar 看板设置的「API 令牌」并保存。请勿添加 `Bearer ` 前缀，也不要填写 Global API Key。

**填入 API 令牌后，所有请求都会优先使用该令牌**，仅含账单读取权限的令牌无法加载看板。若令牌失效，请更换有效令牌，或清空该字段以恢复之前保存的 OAuth 会话。

### 方式二：使用 OAuth（仅查看分析与配额）

将「API 令牌」留空，填入「OAuth 客户端 ID」，点击「使用 Cloudflare 登录」并在浏览器中完成授权。私有 OAuth 客户端仅限所属账户的成员使用。由于 Cloudflare 暂未向第三方 OAuth 客户端开放 Billing Read 权限，OAuth 模式下无法读取账单金额。

<details>
<summary>如何注册自己的 OAuth 客户端</summary>

参考 [Cloudflare OAuth 客户端注册指南](https://developers.cloudflare.com/fundamentals/oauth/create-an-oauth-client/)：

- 启用 **Authorization Code**（授权码）和 **Refresh Token**（刷新令牌）。
- 响应类型选择 `code`，令牌认证方式选择 `none`（PKCE，无需客户端密钥）。
- 回调地址填写 `metrixbar://auth/callback`。
- 授予只读权限：**Account Settings Read**（帐户设置读取）、**Account Analytics Read**（帐户分析读取）、**Workers Metadata Read-Only**（Workers 元数据读取）、**Zone Read**（区域读取）以及 **Refresh Token**（`offline_access`）。

</details>

## 用量与成本

**面板、菜单栏、小组件与刘海屏中展示的所有金额均直接来自 [Cloudflare 计费用量（Billable Usage）](https://developers.cloudflare.com/billing/manage/billable-usage/)**。看板不会根据分析数据推算费用，也不会预测额度耗尽时间。

「用量与成本」页展示本期已上报的美元用量费、UTC 覆盖日期和分产品明细。金额不含固定订阅费和税费，最终扣款始终以 Cloudflare 正式发票为准。点击「查看 Cloudflare 账单 ↗」可直接打开所选账户的账单页面核对。

| 页面提示                                  | 含义与排查方式                                                                                                                                                                         |
| ----------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 显示金额（如 `$1.26`、`<$0.01`、`$0.00`） | Cloudflare 已上报的本期用量费，请按面板标注的 UTC 日期核对。费用上报可能存在延迟。                                                                                                     |
| 提示 OAuth 不支持读取账单                 | OAuth 模式下无法获取账单，请改用包含「账单 → 读取」权限的 API 令牌。                                                                                                                   |
| 提示无法读取账单                          | 请检查 API 令牌是否包含「账单 → 读取」权限，并在「帐户资源」中覆盖了当前账户；保存后按 `Cmd/Ctrl+R` 刷新。                                                                             |
| 提示尚未返回或用量费暂不可用              | Cloudflare 尚未返回本期完整账单记录。可稍后刷新或直接打开 Cloudflare 账单核对；部分账户尚无法使用[计费用量接口](https://developers.cloudflare.com/api/billing/usage/methods/get-v1/)。 |

### 配额对照与提醒

在面板「设置」中可为每个账户单独选择 **Workers 套餐**：

- **仅查看用量**（默认）：显示当天（UTC）用量，不展示标准额度进度条和额度提醒，适合自定义套餐或不确定套餐类型的账户。
- **免费版**：显示自 UTC 零点起的当日用量，对照公开的免费版额度（每日 10 万次 Workers 请求、10 万次 DO 调用、100 个部署配额），并按本机时区显示下次重置时间。
- **付费版 · 标准计费**：按你设置的「账期起始日（UTC）」统计当月用量，对照公开的标准付费版额度（每月 1000 万次 Workers 请求、3000 万毫秒 CPU 时间、100 万次 DO 调用、500 个部署配额）。

进度条仅将 Cloudflare 分析计数与公开的 [Workers 额度](https://developers.cloudflare.com/workers/platform/pricing/) 和 [Durable Objects 额度](https://developers.cloudflare.com/durable-objects/platform/pricing/) 对照。套餐选项只影响展示和提醒，不会更改你的订阅或账单。分析数据可能经过采样；DO 调用统计包含 HTTP、RPC 和闹钟，不含 WebSocket 消息；其余 DO 额度（时长、SQLite 读写与存储）因分析接口不提供用量，仅作额度参考展示。未返回的指标显示为「—」或「暂不可用」，不会显示为 `0`。

在看板设置中开启「额度提醒」（或「全部」）后，当 Workers 请求、标准付费版 CPU 时间或 DO 调用达到所选套餐额度的 **80%** 或 **100%** 时会收到桌面通知，点击通知即可打开「用量与成本」页。

## 浏览分析与多形态展示

- **账户与区域**：查看请求量、传输量、4xx 和 5xx 比例。在「账户」页将指标切换为 **5xx 错误** 可按服务端错误数排列区域；点击任意域名即可进入「区域」页查看主机名与状态码排行。
- **Web**：列出近 7 天有 Cloudflare Web Analytics 数据的站点。**访问次数**统计直接访问和外部来源的页面加载，**浏览量**包含站内跳转；还可查看热门页面、引荐来源及加权 p75 LCP、INP、CLS。
- **时间范围与时区**：支持最近 **24 个完整小时**、**7 个完整本地自然日**、**30 个完整本地自然日**。前两档在有历史数据时显示环比变化；图表、刷新时间、重置时间和告警时间均跟随系统时区，账单覆盖日期统一标明 UTC。
- **菜单栏**：默认选择「用量费或账户请求量」时，有已上报账单则显示美元金额，否则显示所选时段的账户请求量；两者均无数据时只显示图标。
- **刘海屏**（支持 macOS 与 Windows；Linux 自动隐藏）：折叠态将 `$` 标记放在图标旁、右侧保留缩写数值，收到新服务告警时会短暂提示 `!`；展开后可查看完整请求量、传输量、趋势图及费用或用量摘要。
- **桌面小组件**：支持小、中、大三档小组件，展示账户请求量、趋势图、核心指标与热门区域（大号小组件），并自动适配 Windows 宽版小卡与方形中卡布局。
- **快捷键与刷新**：`Cmd/Ctrl + 1–4` 切换标签页，`Cmd/Ctrl + R` 强制刷新数据与资源列表，`Esc` 返回当前账户的默认标签页。看板每 5 分钟自动刷新一次（电池供电时暂停），重新展开面板也会自动检查更新；收起重开或切换账户时会回到该账户设定的默认标签页。

## 设置说明

### 看板设置（Metrix.Bar）

| 设置项              | 默认值               | 说明                                                                                     |
| ------------------- | -------------------- | ---------------------------------------------------------------------------------------- |
| **API 令牌**        | _空_                 | 只读 Cloudflare API 令牌；填入后所有请求优先使用该令牌                                   |
| **OAuth 客户端 ID** | _空_                 | 公开 Cloudflare OAuth 客户端 ID（仅在 API 令牌为空时生效）                               |
| **OAuth 会话**      | _自动管理_           | OAuth 登录后自动保存的刷新会话，请留空                                                   |
| **菜单栏**          | `用量费或账户请求量` | 菜单栏图标旁展示的读数：用量费或账户请求量、请求量、Workers 请求量、网站访问次数、仅图标 |
| **通知**            | `仅面板`             | 桌面通知范围：仅面板、额度提醒、服务告警、全部                                           |

### 账户设置（面板内）

- **默认标签页**（默认「账户」）：重新打开面板或切换到该账户时默认展示的页面。
- **Workers 套餐**（默认「仅查看用量」）：用于额度进度条和额度提醒对照（仅查看用量、免费版、付费版 · 标准计费）。
- **账期起始日（UTC）**（默认 `1 日`，仅付费版 · 标准计费显示）：Cloudflare 订阅账期的每月 UTC 起始日。
- **专用 Plus 收件箱**（默认「关闭」）：可选绑定的 Metrix.Bar Plus 收件箱，用于接收该账户的 Cloudflare 告警。

## 接收 Cloudflare 告警（可选）

查看分析数据与账单无需 Plus。如需在面板内接收 Cloudflare 告警：

1. 在 Metrix.Bar 绑定一个专用 **Plus 收件箱**，并在面板「设置」中选择该收件箱。
2. 在 [Cloudflare 通知](https://developers.cloudflare.com/notifications/get-started/configure-webhooks/) 中创建通用 Webhook 目标，填入收件箱地址。若收件箱支持自定义认证头，请选择 `CF-Webhook-Auth`，并将收件箱密钥填入 Cloudflare 的 **Secret** 字段；旧版可使用带认证信息的收件箱 URL，请妥善保管完整地址。
3. 保存并测试后，将该目标关联到告警策略。点击面板顶部铃铛图标即可浏览告警。预算邮件也可发往同一收件箱的邮箱地址（仅供查看，不会影响账单金额）。

桌面通知默认关闭，可在看板设置中开启「服务告警」或「全部」。首次同步收件箱保持静默，不会为历史消息弹窗。

## 常见问题

- **区域只显示 ID 或区域列表为空**：请确认 API 令牌或 OAuth 客户端已授予「区域 → 读取」并在「区域资源」中包含目标区域，然后按 `Cmd/Ctrl + R` 刷新资源列表。
- **看不到用量费或提示无权读取账单**：OAuth 不支持读取账单。请改用包含「账单 → 读取」且「帐户资源」覆盖当前账户的 API 令牌，保存后刷新。
- **Web 页没有站点**：Web 标签页仅列出近 7 天有 Cloudflare Web Analytics 流量的站点。
- **提示 API 令牌无效**：在看板设置中更换有效令牌，或清空该字段以恢复已保存的 OAuth 会话。

## 隐私、权限与断开连接

- **最小化网络访问**：仅直接连接 `https://api.cloudflare.com`（查询分析、资源目录与计费用量）和 `https://dash.cloudflare.com`（OAuth 授权、刷新/撤销令牌，以及点击「查看 Cloudflare 账单 ↗」时打开账单页）。
- **全程只读**：不会修改任何 Cloudflare 资源、订阅或通知策略；可选的 Metrix.Bar Plus 收件箱权限亦为只读，无法删除消息。
- **凭据与本地存储**：API 令牌和 OAuth 刷新令牌保存在操作系统凭据库中，OAuth 访问令牌仅存于内存。本机仅保存各账户偏好、收件同步进度与已读状态。告警正文仅保存在内存中，不会出现在菜单栏、小组件、刘海屏或系统通知预览里。
- **断开连接**：清空「API 令牌」只会删除本机副本，如需彻底撤销，请在 [Cloudflare API 令牌页面](https://dash.cloudflare.com/profile/api-tokens) 删除该令牌。OAuth 模式下在面板设置中点击「退出登录」，会清除本地账户偏好与 OAuth 凭据，并向 Cloudflare 请求撤销令牌。

## 许可证

[Apache-2.0](LICENSE) · [第三方声明](THIRD_PARTY_NOTICES.txt)
