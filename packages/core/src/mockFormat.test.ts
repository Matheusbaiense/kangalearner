import { describe, expect, it } from "vitest";
import { computeReadiness, getMockFormat, mockMinCorrect, STATE_PROFILES } from "./index";

describe("mock format", () => {
  it("uses the official format for car and 30/24 for motorcycle", () => {
    expect(getMockFormat("NSW")).toEqual({ questions: 45, minCorrect: 41 });
    expect(getMockFormat("TAS")).toEqual({ questions: 30, minCorrect: 27 });
    expect(getMockFormat("NSW", "motorcycle")).toEqual({ questions: 30, minCorrect: 24 });
  });

  it("requires exactly the official mark at full length and scales other lengths", () => {
    for (const p of STATE_PROFILES) {
      expect(mockMinCorrect(getMockFormat(p.code), p.totalQuestions)).toBe(p.minCorrect);
    }
    expect(mockMinCorrect(getMockFormat("NSW"), 30)).toBe(28);
  });

  it("readiness judges mocks by the format given, 80% when omitted", () => {
    const input = {
      categories: [{ category: "Road Signs", correct: 100, total: 100 }],
      recentMocks: [
        { score: 38, total: 45 },
        { score: 38, total: 45 }
      ],
      questionBankSize: 100,
      answeredUnique: 100
    };
    expect(computeReadiness(input).level).toBe("ready");
    const nsw = computeReadiness({ ...input, mockFormat: getMockFormat("NSW") });
    expect(nsw.level).toBe("almost");
    expect(nsw.reasons).toContain("readiness.lowMockScores");
  });
});
