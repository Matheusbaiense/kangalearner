import { describe, expect, it } from "vitest";
import { productEventSchema, shouldIgnoreRequest } from "./productEvents";

const valid = { anon_id: "3f2b8c1e-5d47-4a0b-9c3e-1f2a3b4c5d6e", event: "visit", state: null };
const accepts = (value: unknown) => productEventSchema.safeParse(value).success;

describe("productEventSchema", () => {
  it("accepts funnel events", () => {
    expect(accepts(valid)).toBe(true);
    expect(accepts({ ...valid, event: "mock_started", state: "NSW" })).toBe(true);
    expect(accepts({ ...valid, event: "mock_finished", state: "WA", passed: false })).toBe(true);
  });

  it("rejects anything outside the contract", () => {
    expect(accepts(null)).toBe(false);
    expect(accepts({ ...valid, anon_id: "me@example.com" })).toBe(false);
    expect(accepts({ ...valid, event: "page_view" })).toBe(false);
    expect(accepts({ ...valid, state: "Perth" })).toBe(false);
    expect(accepts({ ...valid, email: "me@example.com" })).toBe(false);
  });

  it("ties `passed` to finished mocks", () => {
    expect(accepts({ ...valid, event: "mock_finished" })).toBe(false);
    expect(accepts({ ...valid, passed: true })).toBe(false);
  });
});

describe("shouldIgnoreRequest", () => {
  it("honours privacy signals and skips crawlers", () => {
    expect(shouldIgnoreRequest(new Headers({ dnt: "1" }))).toBe(true);
    expect(shouldIgnoreRequest(new Headers({ "sec-gpc": "1" }))).toBe(true);
    expect(shouldIgnoreRequest(new Headers({ "user-agent": "Googlebot/2.1" }))).toBe(true);
    expect(shouldIgnoreRequest(new Headers({ "user-agent": "Mozilla/5.0 Chrome/140" }))).toBe(
      false
    );
  });
});
