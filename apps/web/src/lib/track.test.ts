import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { track } from "./track";

const store = new Map<string, string>();
const fetchMock = vi.fn(async () => ({ ok: true }));

function stubBrowser(nav: object = {}) {
  vi.stubGlobal("window", {});
  vi.stubGlobal("navigator", nav);
  vi.stubGlobal("fetch", fetchMock);
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => store.set(key, value)
  });
}

const sent = () =>
  (fetchMock.mock.calls as unknown as [string, { body: string }][]).map(([, init]) =>
    JSON.parse(init.body)
  );

beforeEach(() => {
  store.clear();
  fetchMock.mockClear();
});
afterEach(() => vi.unstubAllGlobals());

it("sends daily events once and every mock, under one anonymous id", () => {
  stubBrowser();
  track("visit");
  track("visit");
  track("mock_started", { state: "NSW" });
  track("mock_finished", { state: "NSW", passed: true });
  track("mock_finished", { state: "NSW", passed: false });

  expect(sent().map((e) => e.event)).toEqual([
    "visit",
    "mock_started",
    "mock_finished",
    "mock_finished"
  ]);
  expect(new Set(sent().map((e) => e.anon_id)).size).toBe(1);
  expect(sent()[0].state).toBeNull();
});

it("sends and stores nothing under Do Not Track or Global Privacy Control", () => {
  for (const nav of [{ doNotTrack: "1" }, { globalPrivacyControl: true }]) {
    stubBrowser(nav);
    track("visit");
  }
  expect(fetchMock).not.toHaveBeenCalled();
  expect(store.size).toBe(0);
});

it("never throws when storage is blocked", () => {
  stubBrowser();
  vi.stubGlobal("localStorage", undefined);
  expect(() => track("visit")).not.toThrow();
});
