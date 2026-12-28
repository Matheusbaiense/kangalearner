import { expect, it } from "vitest";
import {
  funnelSteps,
  isMissingMigration,
  mocksPerTaker,
  rate,
  type UsageReport
} from "./adminUsage";

it("computes conversion against visitors and against the previous step", () => {
  const steps = funnelSteps({ visited: 200, tried: 100, started: 50, finished: 20, signedUp: 30 });
  expect(steps.map((s) => s.ofVisitors)).toEqual([100, 50, 25, 10, 15]);
  expect(steps.map((s) => s.ofPrevious)).toEqual([null, 50, 50, 40, null]);
});

it("reports no data as null, not 0%", () => {
  const steps = funnelSteps({ visited: 0, tried: 0, started: 0, finished: 0, signedUp: 0 });
  expect(steps.every((s) => s.ofVisitors === null && s.ofPrevious === null)).toBe(true);
  expect(rate(0, 4)).toBe(0);
});

it("averages mocks over the people who finished one", () => {
  const report = { mocksFinished: { guest: 3, user: 4 }, mockTakers: 3 } as UsageReport;
  expect(mocksPerTaker(report)).toBe(2.3);
  expect(mocksPerTaker({ ...report, mockTakers: 0 })).toBeNull();
});

it("tells a missing migration from a real failure", () => {
  expect(isMissingMigration({ code: "PGRST202" })).toBe(true);
  expect(isMissingMigration({ code: "57014" })).toBe(false);
  expect(isMissingMigration(null)).toBe(false);
});
