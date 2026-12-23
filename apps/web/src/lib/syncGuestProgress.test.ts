import { afterEach, expect, it, vi } from "vitest";
import { postAttemptsBulk } from "./migrateLocalAttempts";
import { toBulkAttempts } from "./syncGuestProgress";

afterEach(() => vi.unstubAllGlobals());

it("reuses the id, state and category of the live attempt", () => {
  const [sent, old] = toBulkAttempts(
    {
      q1: { chosen: "A", correct: true, attemptId: "id-1", state: "NSW", category: "Towing" },
      q2: { chosen: "B", correct: false }
    },
    "WA",
    new Map([["q2", "Fatigue"]])
  );
  expect(sent).toMatchObject({ attempt_id: "id-1", state: "NSW", category: "Towing" });
  expect(old).toMatchObject({
    attempt_id: "migration:WA:q2",
    state: "WA",
    category: "Fatigue",
    source: "migration"
  });
});

it("splits uploads by the bulk API limit", async () => {
  const sizes: number[] = [];
  vi.stubGlobal("fetch", async (_url: string, init: { body: string }) => {
    sizes.push(JSON.parse(init.body).attempts.length);
    return { ok: true };
  });
  const answers = Object.fromEntries(
    Array.from({ length: 1001 }, (_, i) => [`q${i}`, { chosen: "A", correct: true }])
  );
  expect(await postAttemptsBulk(toBulkAttempts(answers, "WA", new Map()))).toBe(true);
  expect(sizes).toEqual([500, 500, 1]);
});
