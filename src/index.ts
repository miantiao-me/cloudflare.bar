import { bindMedia, unbindMedia } from "./controls.ts";
import { syncLanguage } from "./format.ts";
import {
  connect,
  dispose,
  init,
  navigate,
  refresh,
  returnHome,
  store,
  syncInbox,
} from "./state.ts";
import { view } from "./view.ts";
type Env = { inputs?: typeof store.inputs; reason?: string };
export function render(env: Env = {}) {
  init(env.inputs);
  return view();
}
export async function scheduled(env: Env) {
  init(env.inputs);
  if (store.phase === "pending") await connect();
  else if (store.phase === "ready") await refresh(env.reason === "manual");
}
export async function event(name: string, p?: { type?: string; tag?: string }) {
  if (name === "lifecycle") {
    if (p?.type === "start") bindMedia();
    if (p?.type === "stop") {
      unbindMedia();
      dispose();
      return;
    }
    if (p?.type === "start" || p?.type === "expand") await syncLanguage();
    if (store.phase === "ready") {
      if (p?.type === "expand") void refresh();
      if (p?.type === "collapse") {
        // Reset before the next open so a notification can still choose its own destination.
        returnHome();
        $metrix.invalidate();
      }
    }
  }
  if (name === "inboxchange") void syncInbox();
  if (name === "system" && p?.type === "notification.click" && p.tag?.startsWith("cloudflare-")) {
    navigate(p.tag === "cloudflare-quota" ? "usage" : "alerts");
    await $metrix.panel.open();
  }
}
export default { render, scheduled, event };
