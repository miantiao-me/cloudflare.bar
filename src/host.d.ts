declare const $metrix: {
  readonly timeZone: string;
  platform: string;
  openURL(url: string): void;
  auth: {
    authorize(options: { url: string; callback: "scheme" }): Promise<Record<string, string>>;
  };
  settings: { open(options: { section: "inputs" | "inbox" }): Promise<void> };
  system(command: "app.locale"): Promise<string>;
  secret(name: string): string | undefined;
  setSecret(name: string, value: string): Promise<void>;
  deleteSecret(name: string): Promise<void>;
  caniuse(name: string): Promise<boolean>;
  invalidate(): void;
  panel: { open(): Promise<void> };
  notch: { setState(state: "expanded", options: { durationMs: number }): Promise<string> };
  inbox: {
    boxes(): Promise<{ id: string; name: string; paused: boolean }[]>;
    list(
      id: string,
      opts: { limit: number; before?: number },
    ): Promise<
      { seq: number; source: string; received_at: number; subject: string; size: number }[]
    >;
    read(id: string, seq: number): Promise<Uint8Array>;
  };
};
declare function matchMedia(query: string): {
  matches: boolean;
  addEventListener(name: string, cb: () => void): void;
  removeEventListener?(name: string, cb: () => void): void;
};
declare class Notification {
  constructor(title: string, opts: { body: string; tag: string });
  onclick: () => void;
}
