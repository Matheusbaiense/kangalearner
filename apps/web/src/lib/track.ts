import { normalizeAuState } from "@kanga/core";
import type { ProductEvent } from "./productEvents";
import { SK } from "./storageKeys";

// Same day boundary as get_admin_usage (migration 038).
const REPORT_TIME_ZONE = "Australia/Sydney";

function optedOut(): boolean {
  const nav = navigator as Navigator & { globalPrivacyControl?: boolean };
  return nav.doNotTrack === "1" || nav.globalPrivacyControl === true;
}

function anonId(): string {
  const stored = localStorage.getItem(SK.anonId);
  if (stored) return stored;
  const created = crypto.randomUUID();
  localStorage.setItem(SK.anonId, created);
  return created;
}

/** Mock events count every time; the others are sent once per browser per day. */
function alreadySentToday(event: ProductEvent): boolean {
  if (event === "mock_started" || event === "mock_finished") return false;
  const key = `${SK.usageSent}:${event}`;
  const today = new Date().toLocaleDateString("en-CA", { timeZone: REPORT_TIME_ZONE });
  if (localStorage.getItem(key) === today) return true;
  localStorage.setItem(key, today);
  return false;
}

/**
 * Anonymous first-party usage event. Never throws and never blocks the UI.
 * Without an explicit state it sends the one the visitor chose, or null (the
 * app-wide WA default is not a choice).
 */
export function track(event: ProductEvent, opts: { state?: string; passed?: boolean } = {}): void {
  try {
    if (typeof window === "undefined" || optedOut() || alreadySentToday(event)) return;
    const state = normalizeAuState(opts.state ?? localStorage.getItem(SK.stateV2));
    void fetch("/api/usage", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ anon_id: anonId(), event, state, passed: opts.passed }),
      keepalive: true
    }).catch(() => undefined);
  } catch {
    /* storage blocked: usage is optional, the page must keep working */
  }
}
