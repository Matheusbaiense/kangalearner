import { readFileSync } from "node:fs";
import path from "node:path";
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getMockFormat, STATE_PROFILES } from "@kanga/core";
import { POST } from "../../../app/api/mock-sessions/route";

const insert = vi.hoisted(() => vi.fn());

vi.mock("@/lib/rateLimit", () => ({ rateLimit: async () => true }));
vi.mock("@/lib/supabase/routeClient", () => ({
  createRouteHandlerClient: () => ({
    supabase: {
      auth: { getUser: async () => ({ data: { user: { id: "u1" } } }) },
      from: () => ({ insert })
    },
    cookieResponse: new Response()
  })
}));

async function save(body: object) {
  const res = await POST(
    new NextRequest("http://localhost/api/mock-sessions", {
      method: "POST",
      body: JSON.stringify(body)
    })
  );
  expect(res.status).toBe(200);
  return insert.mock.calls[0][0];
}

beforeEach(() => {
  insert.mockReset().mockResolvedValue({ error: null });
});

describe("POST /api/mock-sessions", () => {
  it.each([
    [{ state: "NSW", score: 41, total: 45 }, true],
    [{ state: "NSW", score: 40, total: 45 }, false],
    [{ state: "VIC", score: 25, total: 32 }, true],
    [{ state: "QLD", score: 24, total: 30 }, false],
    // Older clients: 30 questions in every state.
    [{ state: "NSW", score: 28, total: 30 }, true],
    [{ state: "NSW", score: 27, total: 30 }, false]
  ])("%o -> passed %s", async (body, passed) => {
    const row = await save(body);
    expect(row.passed).toBe(passed);
    expect(row).not.toHaveProperty("licence_type");
  });

  it("judges motorcycle mocks by the generic mark and records the licence", async () => {
    const row = await save({ state: "NSW", score: 24, total: 30, licenceType: "motorcycle" });
    expect(row).toMatchObject({ passed: true, licence_type: "motorcycle" });
  });
});

it("migration 037 has the same marks as getMockFormat", () => {
  const sql = readFileSync(
    path.resolve(__dirname, "../../../../../supabase/migrations/037_mock_pass_mark_per_state.sql"),
    "utf8"
  );
  const fallback = {
    minCorrect: Number(sql.match(/v_min_correct bigint := (\d+)/)?.[1]),
    questions: Number(sql.match(/v_questions\s+bigint := (\d+)/)?.[1])
  };
  const byState = Object.fromEntries(
    [...sql.matchAll(/when '(\w+)'\s+then v_min_correct := (\d+); v_questions := (\d+);/g)].map(
      ([, code, min, n]) => [code, { minCorrect: Number(min), questions: Number(n) }]
    )
  );
  expect(getMockFormat("NSW", "motorcycle")).toEqual(fallback);
  for (const { code } of STATE_PROFILES) {
    expect(byState[code] ?? fallback, code).toEqual(getMockFormat(code));
  }
});
