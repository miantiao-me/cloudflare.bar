import assert from "node:assert/strict";
import { test, vi } from "vite-plus/test";
import { mockHost } from "./host.ts";

test("an open dashboard follows theme changes, keeps bright notch chart color on light theme, and unbinds on stop", async () => {
  const { host } = mockHost();
  const media = {
    matches: false,
    addEventListener: vi.fn<(name: string, cb: () => void) => void>(),
    removeEventListener: vi.fn<(name: string, cb: () => void) => void>(),
  };
  vi.stubGlobal("matchMedia", () => media);
  const { render, event } = await import("../src/index.ts");
  const { store } = await import("../src/state.ts");
  const light = render();
  const [eventName, change] = media.addEventListener.mock.calls[0];
  assert.equal(eventName, "change");
  media.matches = true;
  change();
  assert.ok(host.invalidate.mock.calls.length);
  const dark = render();
  for (const key of ["panel", "widget"] as const)
    assert.notEqual(JSON.stringify(dark[key]), JSON.stringify(light[key]));
  media.matches = false;
  change();
  assert.equal(JSON.stringify(render()), JSON.stringify(light));

  // Verify notch expanded chart stays bright orange (#ff974e) on light theme.
  store.phase = "ready";
  store.id = "a";
  store.period = 1;
  store.traffic.set("account/1/", {
    times: [1000, 2000],
    previous: 10,
    primary: { points: [10, 20], total: 30 },
    hits: { points: [10, 20], total: 30 },
    transfer: { points: [100, 200], total: 300 },
    errors: { points: [0, 0], total: 0 },
    clientErrors: { points: [0, 0], total: 0 },
    period: 1,
    to: 2000,
    ranks: [],
    other: [],
    vitals: undefined,
    at: 2000,
  });
  const lightNotch = render().notch;
  const chartNode = lightNotch?.expanded.children.find((child) => child.type === "Chart");
  assert.ok(chartNode);
  const series = chartNode.props.series as { color: string }[];
  assert.equal(series[0].color, "#ff974e");
  assert.doesNotMatch(JSON.stringify(lightNotch?.expanded), /#b44b06/);

  await event("lifecycle", { type: "stop" });
  assert.equal(media.removeEventListener.mock.calls.length, 1);
  assert.equal(media.removeEventListener.mock.calls[0][0], "change");
  await event("lifecycle", { type: "start" });
  assert.equal(media.addEventListener.mock.calls.length, 2);
});
