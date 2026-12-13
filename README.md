English | [简体中文](README.zh-CN.md)

# Cloudflare for Metrix.Bar

Monitor Cloudflare account and zone traffic, Web Analytics, Workers and Durable Objects usage, official usage charges, and optional account alerts from [Metrix.Bar](https://metrix.bar/).

[Download cloudflare.bar](dist/cloudflare.bar?raw=1) · [Get Metrix.Bar](https://metrix.bar/)

|                                                                                                                  Panel                                                                                                                  |                                                                                                                            Large widget                                                                                                                             |                    Notch                     |
| :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------: | :-----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------: | :------------------------------------------: |
| <picture><source media="(prefers-color-scheme: dark)" srcset="docs/en-panel-dark.webp" /><source media="(prefers-color-scheme: light)" srcset="docs/en-panel-light.webp" /><img src="docs/en-panel-light.webp" alt="Panel" /></picture> | <picture><source media="(prefers-color-scheme: dark)" srcset="docs/en-widget.large-dark.webp" /><source media="(prefers-color-scheme: light)" srcset="docs/en-widget.large-light.webp" /><img src="docs/en-widget.large-light.webp" alt="Large widget" /></picture> | <img src="docs/en-notch.webp" alt="Notch" /> |

## What you can do

- **Track account and zone traffic**: View edge requests, transfer, 4xx, and 5xx rates over the last 24 complete hours, 7 days, or 30 local days. Rank zones by traffic or 5xx errors, and open any domain to inspect top hostnames and HTTP status codes.
- **Inspect Web Analytics and Core Web Vitals**: Follow sites with Web Analytics traffic in the past 7 days, including visits, page views, top pages, referrers, and weighted p75 LCP, INP, and CLS.
- **Follow Workers, Durable Objects, and official usage charges**: Read current-period USD usage charges reported by Cloudflare Billable Usage alongside Workers fetches, CPU time, Durable Objects calls, and deployment counts — with no local cost estimates.
- **Glance from anywhere on your screen**: Show usage charges, requests, Worker requests, or site visits in the menu bar and screen notch (macOS and Windows), or pin small, medium, and large desktop widgets.
- **Receive Cloudflare alerts (optional)**: Connect a dedicated Metrix.Bar Plus Inbox to read Cloudflare webhook alerts and budget emails inside the panel, with optional desktop notifications.

## Install and connect

Requires **Metrix.Bar 0.5.0 or later**.

1. Download [cloudflare.bar](dist/cloudflare.bar?raw=1) and import it into [Metrix.Bar](https://metrix.bar/).
2. Open the dashboard settings in Metrix.Bar. **Use an API token for full features including usage charges.** OAuth is also available for traffic, Web Analytics, and compute usage, but cannot read billing data.
3. Save and choose an account in the panel header (if you have more than one). Open **Settings** inside the panel to configure a default tab, Workers plan, and optional Inbox for each account.

### Option 1: API token (recommended)

Open [Cloudflare Profile → API Tokens](https://dash.cloudflare.com/profile/api-tokens), choose **Create Token**, and [create a custom token](https://developers.cloudflare.com/fundamentals/api/get-started/create-token/). For full features, grant these five read-only permissions:

| Scope   | Permission                   | Requirement | Purpose                                                                             |
| ------- | ---------------------------- | ----------- | ----------------------------------------------------------------------------------- |
| Account | Account Settings → Read      | Required    | List accessible accounts                                                            |
| Account | Account Analytics → Read     | Required    | Query account, zone, Web Analytics, Workers, and Durable Objects analytics          |
| Account | Billing → Read               | Optional    | Show current-period USD usage charges and per-product breakdown                     |
| Account | Workers → Metadata Read-only | Optional    | Count Worker deployments and Durable Objects (DO) classes, and show namespace names |
| Zone    | Zone → Read                  | Optional    | Show domain names instead of zone IDs and enable the zone switcher                  |

Configure the token's resource scope:

- **Account Resources**: Include the accounts you want to monitor (or **All accounts**).
- **Zone Resources**: Include **All zones from an account** (or **All zones**) for the accounts you monitor.

No write or notification management permissions are needed. [Account Analytics Read](https://developers.cloudflare.com/analytics/sql-api/get-started/) covers analytics queries for zones inside the selected accounts even if the zone list is narrowed.

Paste the raw token into **API Token** in Metrix.Bar dashboard settings and save. Do not add a `Bearer ` prefix, and never enter a Global API Key.

**API tokens take priority for all requests.** A token with only `Billing → Read` cannot load the dashboard. If a token is rejected, replace it or clear the field to resume a previously saved OAuth session.

### Option 2: OAuth (analytics and quotas only)

Leave **API Token** blank, enter your **OAuth Client ID** in dashboard settings, choose **Sign in with Cloudflare**, and complete authorization in your browser. Private OAuth clients work only for members of the account that owns them. Cloudflare does not expose Billing Read to third-party OAuth clients, so usage charges are unavailable in OAuth mode.

<details>
<summary>Register your own OAuth client</summary>

Follow the [Cloudflare OAuth client guide](https://developers.cloudflare.com/fundamentals/oauth/create-an-oauth-client/):

- Enable **Authorization Code** and **Refresh Token** grants.
- Set response type to `code` and token endpoint authentication method to `none` (PKCE; no client secret is needed).
- Set the redirect URI to `metrixbar://auth/callback`.
- Grant read-only scopes: **Account Settings Read**, **Account Analytics Read**, **Workers Metadata Read-only**, **Zone Read**, and **Refresh Token** (`offline_access`).

</details>

## Usage & cost

**Every monetary figure comes strictly from [Cloudflare Billable Usage](https://developers.cloudflare.com/billing/manage/billable-usage/).** The dashboard never estimates dollar costs or predicts quota exhaustion from analytics.

The **Usage & cost** tab displays current-period USD usage charges, UTC reporting dates, and a per-product breakdown. Fixed subscriptions and taxes are excluded, and your Cloudflare invoice determines the final charge. Choose **View Cloudflare billing ↗** to open the selected account's billing page directly.

| What you see                                 | What it means and what to check                                                                                                                                                                                                                              |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| A dollar amount (`$1.26`, `<$0.01`, `$0.00`) | Reported by Cloudflare for the UTC dates shown in the panel. Usage charges can take time to appear.                                                                                                                                                          |
| OAuth billing notice                         | Cloudflare OAuth cannot read billing data. Switch to an API token with **Billing → Read** to display usage charges.                                                                                                                                          |
| Billing access denied                        | Check that your API token includes **Billing → Read** and covers the selected account under **Account Resources**, then save and refresh (`Cmd/Ctrl+R`).                                                                                                     |
| Not reported yet or charges unavailable      | Cloudflare has not returned a complete current-period billing record. Refresh later or check Cloudflare Billing directly; some accounts do not have access to the [Billable Usage API](https://developers.cloudflare.com/api/billing/usage/methods/get-v1/). |

### Quotas and reminders

Choose a **Workers plan** per account in panel **Settings**:

- **Usage only** _(default)_: Displays today's UTC usage without standard plan progress bars or quota reminders. Choose this for custom plans or if you are unsure of your plan.
- **Free**: Shows daily usage since `00:00 UTC` against published Free allowances (100K Workers fetches/day, 100K DO calls/day, 100 deployments), with the next reset shown in your local time zone.
- **Paid · Standard**: Shows monthly usage starting on your chosen **Billing day of month (UTC)** against published Standard allowances (10M Workers fetches/month, 30M ms CPU/month, 1M DO calls/month, 500 deployments).

Progress bars compare Cloudflare Analytics counters against published [Workers allowances](https://developers.cloudflare.com/workers/platform/pricing/) and [Durable Objects allowances](https://developers.cloudflare.com/durable-objects/platform/pricing/). Selecting a plan only affects display and reminders — it never changes your subscription or charges. Analytics may be sampled. DO calls count HTTP, RPC, and alarms and exclude WebSocket messages. Additional DO allowances (duration, SQLite reads/writes, and SQLite storage) are listed for reference because their usage is not exposed in Analytics SQL. Missing metrics appear as `—` or `Unavailable` instead of `0`.

Enable **Quota reminders** (or **All**) in dashboard settings to receive a desktop notification when Workers fetches, Standard CPU time, or DO calls reach **80%** or **100%** of the selected allowance. Clicking a reminder opens **Usage & cost**.

## Explore analytics and surfaces

- **Account & Zones**: View requests, transfer, 4xx, and 5xx rates. Choose **5xx errors** on the **Account** tab to rank zones by server errors. Click any domain to view its hostnames and HTTP status codes.
- **Web**: Lists sites with Cloudflare Web Analytics data in the past 7 days. **Visits** count direct and external arrivals; **Page views** include internal navigation. Inspect top pages, referrers, and weighted p75 LCP, INP, and CLS.
- **Time ranges & time zones**: Switch between the last **24 complete hours**, **7 complete local days**, and **30 complete local days**. The 24h and 7d views show period-over-period comparisons when prior data is available. Charts, refresh times, reset times, and alerts follow your system time zone; billing dates are always labeled in UTC.
- **Menu bar**: With **Usage charges or account requests** selected, the menu bar shows the reported USD usage charge when available, falls back to account requests for the selected range, or displays only the icon if neither is available.
- **Notch** _(macOS and Windows; hidden on Linux)_: The compact notch shows the `$` prefix beside the logo and a shortened value on the right, or highlights `!` when a new service alert arrives. Expand it to view full requests, transfer, trend chart, and billing or usage summary.
- **Desktop widgets**: Pin small, medium, or large widgets to see requests, the trend chart, summary metrics, and top zones (large widget). Layouts adapt automatically to Windows wide small and square medium cards.
- **Shortcuts & refresh**: Press **Cmd/Ctrl + 1–4** to switch tabs, **Cmd/Ctrl + R** to refresh data and resource lists, and **Esc** to return to the account's default tab. Data refreshes automatically every 5 minutes (paused on battery) and refreshes when you reopen the panel. Reopening the panel or switching accounts returns to that account's default tab.

## Settings

### Dashboard settings (Metrix.Bar)

| Setting             | Default                             | What it controls                                                                                                           |
| ------------------- | ----------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| **API Token**       | _Empty_                             | Read-only Cloudflare API token; takes priority over OAuth for all requests                                                 |
| **OAuth Client ID** | _Empty_                             | Public Cloudflare OAuth client ID (used when **API Token** is blank)                                                       |
| **OAuth session**   | _Managed automatically_             | Refresh token saved after OAuth sign-in; leave blank                                                                       |
| **Menu bar**        | `Usage charges or account requests` | Reading beside the icon: `Usage charges or account requests`, `Requests`, `Worker requests`, `Site visits`, or `Icon only` |
| **Notifications**   | `Panel only`                        | Desktop alerts: `Panel only`, `Quota reminders`, `Service alerts`, or `All`                                                |

### Per-account settings (inside the panel)

- **Default tab** _(default: Account)_: Tab opened whenever you reopen the panel or switch to this account.
- **Workers plan** _(default: Usage only)_: Selects reference allowances for progress bars and quota reminders (`Usage only`, `Free`, or `Paid · Standard`).
- **Billing day of month (UTC)** _(default: 1, Paid · Standard only)_: UTC day your Cloudflare subscription period starts.
- **Dedicated Plus Inbox** _(default: Off)_: Optional Metrix.Bar Plus Inbox used to receive Cloudflare alerts for this account.

## Receive Cloudflare alerts (optional)

Analytics and billing work without Metrix.Bar Plus. To view Cloudflare alerts inside the panel:

1. Bind a dedicated **Metrix.Bar Plus Inbox** in Metrix.Bar and select it under panel **Settings**.
2. In [Cloudflare Notifications](https://developers.cloudflare.com/notifications/get-started/configure-webhooks/), create a generic webhook destination using your Inbox URL. If your Inbox supports custom authentication headers, choose `CF-Webhook-Auth` and paste the Inbox secret into Cloudflare's **Secret** field. For older versions, use URL authentication and keep the full URL private.
3. Save and test the destination, then attach it to your notification policies. Click the bell icon in the panel header to browse alerts. Budget emails can be sent to the same Inbox email address and never change billing totals.

Desktop notifications are off by default. Enable **Service alerts** or **All** in dashboard settings to receive notifications. The initial sync is silent so historical messages do not trigger alerts.

## Troubleshooting

- **Zones only show IDs or the zone list is empty**: Check that your token or OAuth client has **Zone → Read** and includes those zones under **Zone Resources**, then press **Cmd/Ctrl + R**.
- **Usage charges are missing or denied**: OAuth cannot read billing data. Configure an API token with **Billing → Read** and the target account under **Account Resources**, then save and refresh.
- **Web tab is empty**: Only sites with Cloudflare Web Analytics traffic during the past 7 days are listed.
- **API token rejected**: Replace the token in dashboard settings, or clear the field to resume a saved OAuth session.

## Privacy, permissions, and disconnection

- **Scoped network access**: Connects directly only to `https://api.cloudflare.com` (analytics, resource lists, and billable usage) and `https://dash.cloudflare.com` (OAuth authorization, token refresh/revocation, and opening your billing page when you click **View Cloudflare billing ↗**).
- **Read-only by design**: Cannot modify Cloudflare resources, subscriptions, or notification policies. Optional Metrix.Bar Plus Inbox access is read-only and cannot delete messages.
- **Local credentials and state**: Metrix.Bar stores your API token and OAuth refresh token in your OS credential store; OAuth access tokens stay in memory only. Account preferences, Inbox sync progress, and read status stay on your device. Alert details remain in memory and never appear in the menu bar, widgets, notch, or system notification previews.
- **Disconnecting**: Clearing **API Token** removes only the local copy — delete the token in [Cloudflare API Tokens](https://dash.cloudflare.com/profile/api-tokens) to revoke it. Choosing **Sign out** in panel settings (OAuth mode) removes local account preferences and OAuth credentials and requests remote token revocation.

## License

[Apache-2.0](LICENSE) · [Third-party notices](THIRD_PARTY_NOTICES.txt)
