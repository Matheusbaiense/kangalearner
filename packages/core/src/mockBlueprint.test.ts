import { describe, expect, it } from "vitest";
import { QUESTIONS } from "./data/questions";
import { getMockFormat } from "./mockFormat";
import { buildMockIds } from "./mockBlueprint";

const byId = new Map(QUESTIONS.map((q) => [q.id, q]));
const STATES = ["WA", "NSW", "VIC", "QLD", "SA", "TAS", "ACT", "NT"];
const poolFor = (state: string, licence: "car" | "motorcycle") =>
  QUESTIONS.filter(
    (q) =>
      q.states.includes(state) && (q.licenceType === "motorcycle") === (licence === "motorcycle")
  );
const countBy = (ids: string[]) =>
  ids.reduce<Record<string, number>>((acc, id) => {
    const cat = byId.get(id)!.cat;
    return { ...acc, [cat]: (acc[cat] ?? 0) + 1 };
  }, {});

describe("buildMockIds", () => {
  it.each(STATES)("fills a %s car mock with distinct questions from the pool", (state) => {
    const pool = poolFor(state, "car");
    const { questions } = getMockFormat(state);
    const ids = buildMockIds(pool, questions, state);
    expect(new Set(ids).size).toBe(Math.min(questions, pool.length));
    expect(ids.every((id) => pool.some((q) => q.id === id))).toBe(true);
  });

  it.each([
    ["QLD", 10],
    ["SA", 8]
  ])("takes the official give way section in %s", (state, giveWay) => {
    for (let run = 0; run < 20; run++) {
      const ids = buildMockIds(poolFor(state, "car"), getMockFormat(state).questions, state);
      expect(countBy(ids)["Give Way Rules"]).toBe(giveWay);
    }
  });

  it("keeps the WA mix, counting sub-topics with their parent", () => {
    for (let run = 0; run < 50; run++) {
      const cats = countBy(buildMockIds(poolFor("WA", "car"), 30, "WA"));
      const sum = (...keys: string[]) => keys.reduce((n, k) => n + (cats[k] ?? 0), 0);
      expect(sum("Give Way Rules", "Roundabouts")).toBe(8);
      expect(sum("Alcohol & BAC")).toBe(3);
      expect(sum("Emergencies")).toBe(1);
    }
  });

  it("can draw every WA car category", () => {
    const pool = poolFor("WA", "car");
    const seen = new Set<string>();
    for (let run = 0; run < 500; run++) {
      for (const id of buildMockIds(pool, 30, "WA")) seen.add(byId.get(id)!.cat);
    }
    expect([...seen].sort()).toEqual([...new Set(pool.map((q) => q.cat))].sort());
  });

  it.each(["NSW", "VIC", "TAS", "ACT", "NT"])("caps any category at a third in %s", (state) => {
    for (let run = 0; run < 50; run++) {
      const { questions } = getMockFormat(state);
      const cats = countBy(buildMockIds(poolFor(state, "car"), questions, state));
      expect(Math.max(...Object.values(cats))).toBeLessThanOrEqual(Math.ceil(questions / 3));
    }
  });

  it("caps motorcycle mocks at half one topic", () => {
    for (let run = 0; run < 50; run++) {
      const cats = countBy(buildMockIds(poolFor("NSW", "motorcycle"), 30, "NSW", "motorcycle"));
      expect(Math.max(...Object.values(cats))).toBeLessThanOrEqual(15);
    }
  });

  it("still fills the mock when the pool is all one topic", () => {
    const pool = Array.from({ length: 40 }, (_, i) => ({ id: `x${i}`, cat: "Road Safety" }));
    expect(buildMockIds(pool, 30, "VIC")).toHaveLength(30);
  });
});
