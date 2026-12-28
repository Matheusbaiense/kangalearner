/**
 * Personal analysis and achievements, derived from what is already on this
 * device. Nothing here is stored: badges and missions are recomputed.
 */
import { WA_PASS_THRESHOLD, type Question } from "@kanga/core";
import type { GameProgress } from "@/lib/gamification/progress";
import { addDays, type AnsweredMap, type DailyMap, type SrsMap } from "@/lib/study/srs";

export interface CategoryScore {
  cat: string;
  correct: number;
  total: number;
  pct: number;
}

/** Accuracy per category from the latest answer to each question, weakest first. */
export function categoryScores(bank: Question[], answered: AnsweredMap): CategoryScore[] {
  const tally = new Map<string, { correct: number; total: number }>();
  for (const q of bank) {
    const a = answered[q.id];
    if (!a) continue;
    const t = tally.get(q.cat) ?? { correct: 0, total: 0 };
    tally.set(q.cat, { correct: t.correct + Number(a.correct), total: t.total + 1 });
  }
  return [...tally]
    .map(([cat, t]) => ({ cat, ...t, pct: Math.round((t.correct / t.total) * 100) }))
    .sort((a, b) => a.pct - b.pct || b.total - a.total);
}

/** The questions this learner has got wrong the most. */
export function mostMissed(
  bank: Question[],
  srs: SrsMap,
  answered: AnsweredMap,
  limit = 5
): Array<{ q: Question; misses: number }> {
  return bank
    .map((q) => ({
      q,
      misses: srs[q.id]?.misses ?? Number(answered[q.id]?.correct === false)
    }))
    .filter((m) => m.misses > 0)
    .sort((a, b) => b.misses - a.misses)
    .slice(0, limit);
}

/** Accuracy (%) over the `days` ending on `end`, or null with no answers. */
export function accuracy(daily: DailyMap, end: string, days = 7): number | null {
  let n = 0;
  let ok = 0;
  for (let i = 0; i < days; i++) {
    const d = daily[addDays(end, -i)];
    n += d?.n ?? 0;
    ok += d?.ok ?? 0;
  }
  return n ? Math.round((ok / n) * 100) : null;
}

export type MissionId = "answer" | "correct" | "fix";
export interface Goal<Id extends string> {
  id: Id;
  value: number;
  target: number;
}

export function dailyMissions(daily: DailyMap, today: string): Goal<MissionId>[] {
  const d = daily[today] ?? { n: 0, ok: 0, fixed: 0 };
  const goal = (id: MissionId, value: number, target: number) => ({
    id,
    value: Math.min(value, target),
    target
  });
  return [goal("answer", d.n, 10), goal("correct", d.ok, 8), goal("fix", d.fixed, 3)];
}

export type BadgeId =
  "first" | "seen50" | "seen200" | "streak3" | "streak7" | "fixer" | "memory" | "mock";

export function badges({
  srs,
  answered,
  progress,
  mocks
}: {
  srs: SrsMap;
  answered: AnsweredMap;
  progress: GameProgress;
  mocks: Array<{ score: number; total: number }>;
}): Goal<BadgeId>[] {
  const cards = Object.values(srs);
  const seen = Object.keys(answered).length;
  const streak = Math.max(progress.bestStreak ?? 0, progress.streakDays);
  const goal = (id: BadgeId, value: number, target: number) => ({
    id,
    value: Math.min(value, target),
    target
  });
  return [
    goal("first", seen, 1),
    goal("seen50", seen, 50),
    goal("seen200", seen, 200),
    goal("streak3", streak, 3),
    goal("streak7", streak, 7),
    goal("fixer", cards.filter((c) => c.misses && c.box > 0).length, 10),
    goal("memory", cards.filter((c) => c.box >= 3).length, 25),
    goal("mock", mocks.filter((m) => m.score / m.total >= WA_PASS_THRESHOLD).length, 1)
  ];
}
