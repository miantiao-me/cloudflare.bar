import assert from "node:assert/strict";
import { test, vi } from "vite-plus/test";
import { mockHost } from "./host.ts";

test("an open dashboard follows theme changes in the same worker", async () => {
  const { host } = mockHost();
  const media = { matches: false, addEventListener: vi.fn() };
  vi.stubGlobal("matchMedia", () => media);
  const { render } = await import("../src/index.ts");
  const light = render();
  const [event, change] = media.addEventListener.mock.calls[0];
  assert.equal(event, "change");
  media.matches = true;
  change();
  assert.ok(host.invalidate.mock.calls.length);
  const dark = render();
  for (const key of ["panel", "widget"] as const)
    assert.notEqual(JSON.stringify(dark[key]), JSON.stringify(light[key]));
  media.matches = false;
  change();
  assert.equal(JSON.stringify(render()), JSON.stringify(light));
});
