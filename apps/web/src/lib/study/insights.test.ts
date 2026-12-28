import { describe, expect, it } from "vitest";
import type { Question } from "@kanga/core";
import { EMPTY_PROGRESS } from "@/lib/gamification/progress";
import { accuracy, badges, categoryScores, dailyMissions, mostMissed } from "./insights";
import { logDay, schedule } from "./srs";

const TODAY = "2026-12-28";
const q = (id: string, cat: string) => ({ id, cat }) as Question;
const bank = [q("a", "signs"), q("b", "signs"), q("c", "speed")];
const answered = {
  a: { chosen: "A", correct: false },
  b: { chosen: "A", correct: true },
  c: { chosen: "A", correct: true }
};

describe("insights", () => {
  it("orders categories weakest first", () => {
    expect(categoryScores(bank, answered).map((c) => [c.cat, c.pct])).toEqual([
      ["signs", 50],
      ["speed", 100]
    ]);
  });

  it("keeps the miss count after the question is answered right", () => {
    const missed = schedule(schedule(undefined, false, TODAY), false, TODAY);
    const fixed = schedule(missed, true, TODAY);
    expect(mostMissed(bank, { c: fixed }, {})).toEqual([{ q: bank[2], misses: 2 }]);
  });

  it("logs the day and drives missions and accuracy", () => {
    const daily = logDay(logDay({}, TODAY, true, true), TODAY, false, false);
    expect(dailyMissions(daily, TODAY).map((m) => m.value)).toEqual([2, 1, 1]);
    expect(accuracy(daily, TODAY)).toBe(50);
    expect(accuracy(daily, "2026-12-01")).toBeNull();
  });

  it("keeps streak badges after the streak breaks", () => {
    const list = badges({
      srs: {},
      answered,
      progress: { ...EMPTY_PROGRESS, streakDays: 1, bestStreak: 3 },
      mocks: [{ score: 24, total: 30 }]
    });
    const done = list.filter((b) => b.value === b.target).map((b) => b.id);
    expect(done).toEqual(["first", "streak3", "mock"]);
  });
});
