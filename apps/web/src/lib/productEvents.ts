import { z } from "zod";
import { AU_STATE_OPTIONS } from "@kanga/core";

export const PRODUCT_EVENTS = [
  "visit",
  "practice_started",
  "practice_answered",
  "mock_started",
  "mock_finished",
  "signup"
] as const;

export type ProductEvent = (typeof PRODUCT_EVENTS)[number];

/** Strict on purpose: an unknown field is rejected, so nothing personal can slip in. */
export const productEventSchema = z
  .strictObject({
    anon_id: z.uuid(),
    event: z.enum(PRODUCT_EVENTS),
    state: z.enum(AU_STATE_OPTIONS.map((s) => s.code)).nullable(),
    passed: z.boolean().optional()
  })
  .refine((e) => (e.event === "mock_finished") === (e.passed !== undefined));

const BOT_RE = /bot|crawl|spider|headless|lighthouse/i;

/** Do Not Track / Global Privacy Control visitors and crawlers are never recorded. */
export function shouldIgnoreRequest(headers: Headers): boolean {
  return (
    headers.get("dnt") === "1" ||
    headers.get("sec-gpc") === "1" ||
    BOT_RE.test(headers.get("user-agent") ?? "")
  );
}
