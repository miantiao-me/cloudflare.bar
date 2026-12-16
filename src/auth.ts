export const dash = "https://dash.cloudflare.com/oauth2";
const redirect = "metrixbar://auth/callback";
export const scopes =
  "account-settings.read account-analytics.read zone.read workers-scripts.metadata_read offline_access";
const encode = (b: Uint8Array) =>
  btoa(String.fromCharCode(...b))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replaceAll("=", "");
type Token = { access_token: string; refresh_token?: string; expires_in: number };
type Session = { id: string; refresh: string };
export function saved(id: string): Session | undefined {
  try {
    const v = JSON.parse($metrix.secret("session") || "null");
    if (id && v?.id === id && v.refresh) return v;
  } catch {}
}
export const FETCH_TIMEOUT_MS = 15_000;
const inflight = new Set<AbortController>();
export function abortAllRequests() {
  for (const controller of inflight) controller.abort();
  inflight.clear();
}
export async function withTimeout<T>(
  run: (signal: AbortSignal) => Promise<T>,
  timeoutMs = FETCH_TIMEOUT_MS,
): Promise<T> {
  const controller = new AbortController();
  inflight.add(controller);
  let timer: ReturnType<typeof setTimeout> | undefined;
  const aborted = new Promise<never>((_resolve, reject) => {
    controller.signal.addEventListener("abort", () => reject(new Error("aborted")), { once: true });
    timer = setTimeout(() => controller.abort(), timeoutMs);
  });
  const task = run(controller.signal);
  // Prevent an unhandled rejection when timeout or lifecycle stop settles first.
  void task.catch(() => {});
  try {
    return await Promise.race([task, aborted]);
  } finally {
    clearTimeout(timer);
    inflight.delete(controller);
  }
}
export function isRedirect(res: Response) {
  return res.type === "opaqueredirect" || (res.status >= 300 && res.status < 400);
}
export class LoginRequired extends Error {}
export class Auth {
  private token = "";
  private until = 0;
  private pending?: Promise<string>;
  private closed = false;
  constructor(
    private readonly id: string,
    private readonly apiToken = "",
  ) {}
  get usesToken() {
    return !!this.apiToken;
  }
  matches(id: string, token: string) {
    return this.apiToken === token && (!!token || id === this.id);
  }
  async login() {
    const verifier = encode(crypto.getRandomValues(new Uint8Array(48)));
    const challenge = encode(
      new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier))),
    );
    const query = new URLSearchParams({
      client_id: this.id,
      response_type: "code",
      scope: scopes,
      code_challenge_method: "S256",
      code_challenge: challenge,
    });
    const { code, error } = await $metrix.auth.authorize({
      callback: "scheme",
      url: dash + "/auth?" + query + "&redirect_uri={{redirect_uri}}&state={{state}}",
    });
    if (!code || error) throw new LoginRequired();
    await this.exchange({
      grant_type: "authorization_code",
      code,
      code_verifier: verifier,
      redirect_uri: redirect,
    });
  }
  private async exchange(params: Record<string, string>) {
    const t = await withTimeout(async (signal) => {
      const res = await fetch(dash + "/token", {
        method: "POST",
        redirect: "manual",
        signal,
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ client_id: this.id, ...params }).toString(),
      });
      if (isRedirect(res)) throw new Error("redirect");
      if (!res.ok) {
        if (res.status === 400 || res.status === 401) throw new LoginRequired();
        throw new Error("token");
      }
      return (await res.json()) as Token;
    });
    const refresh = t.refresh_token || params.refresh_token;
    if (!refresh || !t.access_token || this.closed) throw new LoginRequired();
    if (refresh !== params.refresh_token)
      await $metrix.setSecret("session", JSON.stringify({ id: this.id, refresh }));
    this.token = t.access_token;
    this.until = Date.now() + Math.max(0, t.expires_in - 60) * 1000;
    return this.token;
  }
  async access(stale?: string): Promise<string> {
    if (this.closed) throw new LoginRequired();
    if (this.apiToken) return this.apiToken;
    if (this.token && this.token !== stale && Date.now() < this.until) return this.token;
    const session = saved(this.id);
    if (!session) throw new LoginRequired();
    return (this.pending ??= this.exchange({
      grant_type: "refresh_token",
      refresh_token: session.refresh,
    }).finally(() => {
      this.pending = undefined;
    }));
  }
  async logout() {
    this.closed = true;
    await this.pending?.catch(() => {});
    const refresh = saved(this.id)?.refresh;
    this.token = "";
    await $metrix.deleteSecret("session");
    if (!refresh) return true;
    return withTimeout(async (signal) => {
      const res = await fetch(dash + "/revoke", {
        method: "POST",
        redirect: "manual",
        signal,
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          client_id: this.id,
          token: refresh,
          token_type_hint: "refresh_token",
        }).toString(),
      });
      if (isRedirect(res)) return false;
      return res.ok;
    });
  }
}
