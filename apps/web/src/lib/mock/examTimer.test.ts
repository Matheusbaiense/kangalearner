import { describe, expect, it } from "vitest";
import { EXAM_SECONDS, remainingExamSeconds } from "./examTimer";

const START = "2026-01-01T00:00:00.000Z";
const at = (seconds: number) => Date.parse(START) + seconds * 1000;

describe("remainingExamSeconds", () => {
  it("counts from the start time, not from page load", () => {
    expect(remainingExamSeconds(START, at(0))).toBe(EXAM_SECONDS);
    expect(remainingExamSeconds(START, at(600))).toBe(EXAM_SECONDS - 600);
  });

  it("stays within 0 and the full duration", () => {
    expect(remainingExamSeconds(START, at(EXAM_SECONDS + 1))).toBe(0);
    expect(remainingExamSeconds(START, at(-60))).toBe(EXAM_SECONDS);
    expect(remainingExamSeconds("garbage", at(0))).toBe(0);
  });
});
