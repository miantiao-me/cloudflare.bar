import { webcrypto } from "node:crypto";
import { afterEach, vi } from "vite-plus/test";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

export function mockHost() {
  const mem = new Map<string, string>();
  let current = JSON.stringify({ id: "client", refresh: "old" });
  const host = {
    platform: "darwin",
    timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    panel: { open: vi.fn<() => Promise<void>>(async () => {}) },
    system: async () => "zh-Hans",
    caniuse: async () => true,
    auth: {
      authorize: vi.fn<(o: { url: string }) => Promise<{ code: string }>>(async () => ({
        code: "test-code",
      })),
    },
    secret: (name = "session") => (name === "session" ? current : ""),
    setSecret: async (_: string, v: string) => {
      current = v;
    },
    deleteSecret: async () => {
      current = "";
    },
    invalidate: vi.fn<() => void>(),
    inbox: { boxes: async () => [{ id: "box", name: "Test" }], list: async () => [] },
  };
  vi.stubGlobal("crypto", webcrypto);
  vi.stubGlobal("$metrix", host);
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => mem.get(k),
    setItem: (k: string, v: string) => mem.set(k, v),
    removeItem: (k: string) => mem.delete(k),
  });
  return { host, mem };
}
