import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  answersSince,
  applySavedPending,
  claimProgress,
  clearProgressOnSignOut,
  markSynced,
  mergeServerAnswers,
  mergeServerAttempts,
  progressOwner,
  readAnswered,
  readSaved,
  readSavedPending,
  resetAnswered,
  storeSavedToggle,
  writeAnswered,
  type ServerAttempt
} from "./localProgress";
import { SK } from "./storageKeys";

function fakeStorage() {
  const data = new Map<string, string>();
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k)
  };
}

const row = (over: Partial<ServerAttempt> = {}): ServerAttempt => ({
  attempt_id: "srv",
  question_id: "q1",
  state: "WA",
  category: "Speed Limits",
  is_correct: false,
  chosen: "A",
  answered_at: "2026-01-01T00:00:00Z",
  ...over
});

beforeEach(() => {
  vi.stubGlobal("localStorage", fakeStorage());
  vi.stubGlobal("sessionStorage", fakeStorage());
  vi.stubGlobal("window", { dispatchEvent: () => true });
});

describe("mergeServerAttempts", () => {
  it("fills gaps with the newest server attempt and keeps local answers", () => {
    const local = { q2: { chosen: "B", correct: true, attemptId: "loc" } };
    const merged = mergeServerAttempts(local, [
      row({ attempt_id: "new", is_correct: true }),
      row({ attempt_id: "old" }),
      row({ question_id: "q2" })
    ]);
    expect(merged.q1).toMatchObject({ attemptId: "new", correct: true, synced: true });
    expect(merged.q2).toEqual(local.q2);
  });

  it("recognises old records without id that were already sent", () => {
    const local = { q1: { chosen: "A", correct: false }, q2: { chosen: "A", correct: false } };
    const merged = mergeServerAttempts(local, [row(), row({ question_id: "q2", chosen: "C" })]);
    expect(merged.q1.synced).toBe(true);
    expect(merged.q2.synced).toBeUndefined();
  });
});

describe("markSynced", () => {
  it("does not flag a newer attempt made while the upload was running", () => {
    writeAnswered({ q1: { chosen: "B", correct: true, attemptId: "2" } });
    markSynced({ q1: { chosen: "A", correct: false, attemptId: "1" } });
    expect(readAnswered().q1.synced).toBeUndefined();
    markSynced({ q1: { chosen: "B", correct: true, attemptId: "2" } });
    expect(readAnswered().q1.synced).toBe(true);
  });
});

describe("answersSince", () => {
  it("opens old wrong answers unanswered and shows only the retries", () => {
    const old = { chosen: "A", correct: false };
    const retry = { chosen: "B", correct: true, attemptId: "x" };
    expect(answersSince({ q1: old, q2: old }, { q1: retry, q2: old })).toEqual({ q1: retry });
  });
});

describe("saved questions", () => {
  it("applies pending saves and unsaves over the server list", () => {
    expect(applySavedPending(["a", "b"], { b: false, c: true })).toEqual(["a", "c"]);
  });

  it("queues toggles only when signed in", () => {
    expect(storeSavedToggle(["a"], "a", true)).toBe(false);
    claimProgress("u1");
    expect(readSavedPending()).toEqual({ a: true });
    expect(storeSavedToggle([], "a", false)).toBe(true);
    expect(readSavedPending()).toEqual({ a: false });
  });
});

describe("sign-out", () => {
  it("clears the device, hides data from the next user and restores what was unsynced", () => {
    claimProgress("u1");
    writeAnswered({
      q1: { chosen: "A", correct: true, attemptId: "1", synced: true },
      q2: { chosen: "B", correct: false, attemptId: "2" }
    });
    storeSavedToggle(["s1"], "s1", true);
    localStorage.setItem(SK.mockHistory, "[1]");

    clearProgressOnSignOut();
    expect(readAnswered()).toEqual({});
    expect(readSaved()).toEqual([]);
    expect(localStorage.getItem(SK.mockHistory)).toBeNull();

    claimProgress("u2");
    expect(readAnswered()).toEqual({});

    claimProgress("u1");
    expect(Object.keys(readAnswered())).toEqual(["q2"]);
    expect(readSaved()).toEqual(["s1"]);
    expect(localStorage.getItem(SK.mockHistory)).toBe("[1]");
    expect(progressOwner()).toBe("u1");
  });

  it("leaves guest progress alone", () => {
    writeAnswered({ q1: { chosen: "A", correct: true } });
    clearProgressOnSignOut();
    expect(Object.keys(readAnswered())).toEqual(["q1"]);
  });
});

it("does not restore answers from before a reset", () => {
  claimProgress("u1");
  resetAnswered();
  mergeServerAnswers("u1", [
    row(),
    row({ question_id: "q2", answered_at: new Date(Date.now() + 60_000).toISOString() })
  ]);
  expect(Object.keys(readAnswered())).toEqual(["q2"]);
});
