import { describe, it, expect } from "vitest";
import { addDays, buildSession, dueIds, mistakeIds, requeue, schedule } from "./srs";

const TODAY = "2026-03-10";

describe("schedule", () => {
  it("brings a missed question back today, from box 0", () => {
    expect(schedule({ box: 3, due: TODAY }, false, TODAY)).toEqual({
      box: 0,
      due: TODAY,
      misses: 1
    });
  });

  it("spaces out each correct review", () => {
    const first = schedule(undefined, true, TODAY);
    expect(first).toEqual({ box: 1, due: "2026-03-11" });
    expect(schedule(first, true, "2026-03-11")).toEqual({ box: 2, due: "2026-03-14" });
  });

  it("does not promote an early review", () => {
    const card = { box: 2, due: addDays(TODAY, 3) };
    expect(schedule(card, true, TODAY)).toBe(card);
  });

  it("stops at the last box", () => {
    expect(schedule({ box: 5, due: TODAY }, true, TODAY).box).toBe(5);
  });
});

describe("dueIds / mistakeIds", () => {
  const srs = {
    a: { box: 2, due: TODAY },
    b: { box: 0, due: TODAY },
    c: { box: 1, due: "2026-04-01" }
  };
  const answered = { d: { chosen: "A", correct: false }, e: { chosen: "A", correct: true } };
  const ids = ["a", "b", "c", "d", "e", "f"];

  it("lists scheduled and legacy misses that are due, weakest first", () => {
    expect(dueIds(ids, srs, answered, TODAY)).toEqual(["b", "d", "a"]);
  });

  it("lists only latest-wrong questions as mistakes", () => {
    expect(mistakeIds(ids, srs, answered)).toEqual(["b", "d"]);
  });
});

describe("buildSession", () => {
  const ids = Array.from({ length: 40 }, (_, i) => `q${i}`);

  it("mixes at most 7 reviews with new questions", () => {
    const srs = Object.fromEntries(ids.slice(0, 20).map((id) => [id, { box: 0, due: TODAY }]));
    const session = buildSession({ ids, srs, answered: {}, today: TODAY });
    expect(session).toHaveLength(10);
    expect(new Set(session).size).toBe(10);
    expect(session.filter((id) => srs[id])).toHaveLength(7);
  });

  it("still fills a session when everything was already seen", () => {
    const srs = Object.fromEntries(ids.map((id) => [id, { box: 1, due: "2026-05-01" }]));
    expect(buildSession({ ids, srs, answered: {}, today: TODAY })).toHaveLength(10);
  });

  it("is empty in mistakes mode when there are none", () => {
    expect(buildSession({ ids, srs: {}, answered: {}, today: TODAY, onlyMistakes: true })).toEqual(
      []
    );
  });
});

describe("requeue", () => {
  it("reinserts the missed card after a short gap without mutating", () => {
    const queue = ["a", "b", "c", "d", "e", "f"];
    expect(requeue(queue, 0)).toEqual(["a", "b", "c", "d", "a", "e", "f"]);
    expect(requeue(queue, 5)).toEqual(["a", "b", "c", "d", "e", "f", "f"]);
    expect(queue).toHaveLength(6);
  });
});
