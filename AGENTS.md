# Cloudflare

- Run `pnpm install`, `pnpm check`, `pnpm test`, and `pnpm build` here with the Node.js and pnpm versions declared by this project.
- The build writes the importable bundle to `dist/cloudflare.bar`. Validate it in Metrix.Bar before publishing and track the rebuilt `.bar` in this project's Git repository with its source.
- Use English for default documentation and UI text. Keep `README.zh-CN.md` and Simplified Chinese UI text current.
- Keep `README.md` and `README.zh-CN.md` focused on end users (what the dashboard can do, previews, installation and setup, settings, privacy and permissions, and license). Keep development commands and internal implementation details in `AGENTS.md` and `DESIGN.md`.
- Set `homepage` in both the `.bar` manifest and `package.json` to the dashboard's GitHub repository URL, and set the GitHub repository Website URL to `https://metrix.bar`.
- For README preview screenshots in `docs/`, prioritize supported visible UI surfaces (panel, notch, large widget, and other visible UI such as `tray.content`), ordered by rendered area (`width × height`) descending. Render 2x lossless WebP images from isolated mock fixtures in both English and Simplified Chinese, using `<picture>` light/dark sources for theme-aware surfaces and a single dark image for `notch`.
- Keep the dashboard ID, settings keys, and stored data compatible with existing installs. See [DESIGN.md](DESIGN.md) for expected behavior.
- Keep development and runtime dependencies local to this project. Keep credentials and development output out of Git.
- License project code under Apache-2.0 and retain third-party notices.

- Use Analytics SQL for every traffic, RUM, and compute measurement. Use REST for directories, schema metadata and official Billable Usage charges. Never price analytics locally or project quota exhaustion. Keep plan allowances in src/usage.ts aligned with the official Workers and Durable Objects documentation. Prefer the API token for all requests when configured. Only query billing with an API token. Keep the OAuth session available when the token is cleared. Never open the account billing URL without a user action. Never infer cache hits from the absence of an origin response or convert DO invocation wall time to billable GB-seconds.
- Store the optional private client identifier as `CLOUDFLARE_CLIENT_ID` in the ignored `.env.local`. The build emits an additional ignored `dist/cloudflare-private.bar` for that account. The public build contains no client identifier. Never bundle a client secret or a management token.
- Verify setup and populated scenarios with Metrix.Bar fixtures. Use synthetic domains and mail, including duplicate and out-of-order notifications. Do not log OAuth responses, private resource names, or Inbox contents.
