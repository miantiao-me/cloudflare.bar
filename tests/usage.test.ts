import assert from "node:assert/strict";
import { afterEach, test, vi } from "vite-plus/test";
import { Api } from "../src/api.ts";
import { Auth } from "../src/auth.ts";
import { cycle, usage, quotaLevel } from "../src/usage.ts";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

test("calendar billing anchors clamp independently at month end and leap day", () => {
  assert.deepEqual(cycle(Date.UTC(2024, 1, 29), 31), [
    Date.UTC(2024, 1, 29),
    Date.UTC(2024, 2, 31),
  ]);
  assert.deepEqual(cycle(Date.UTC(2027, 0, 3), 5), [Date.UTC(2026, 11, 5), Date.UTC(2027, 0, 5)]);
});

test("Cloudflare counters and the selected plan drive quota alerts", async () => {
  const api = new Api(new Auth("", "test"));
  vi.stubGlobal("fetch", async (_url: string, opts: RequestInit) => {
    const query = typeof opts.body === "string" ? opts.body : "";
    return Response.json({
      data: query.includes("workersInvocations")
        ? [{ requests: "80000", cpu: "30000000000" }]
        : [{ requests: 0 }],
    });
  });
  const daily = await usage(api, "a", "free", 1);
  assert.equal(daily.workerRequests, 80000);
  assert.equal(daily.objectRequests, 0);
  assert.equal(daily.cpuMs, 30000000);
  assert.equal(quotaLevel(daily), 1);
  assert.equal(quotaLevel({ ...daily, objectRequests: 100000 }), 2);
  assert.equal(quotaLevel({ ...daily, plan: "unknown" }), 0);
  assert.equal(quotaLevel({ ...daily, plan: "paid" }), 2);
  assert.equal(quotaLevel({ ...daily, plan: "paid", cpuMs: undefined }), 0);
});
test("partial analytics do not substitute total invocations or convert nulls to zero", async () => {
  const api = new Api(new Auth("", "test"));
  vi.stubGlobal("fetch", async () =>
    Response.json({ data: [{ hits: 123, requests: null, cpu: null }] }),
  );
  const data = await usage(api, "a", "paid", 1);
  assert.equal(data.workerRequests, undefined);
  assert.equal(data.objectRequests, undefined);
  assert.equal(data.cpuMs, undefined);
  assert.equal(quotaLevel(data), 0);
});
