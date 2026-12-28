import { getMockFormat } from "./mockFormat";
import { fisherYatesSlice } from "./shuffle";

type Item = { id: string; cat: string };
type Licence = "car" | "motorcycle";

/** Questions per category in one full car mock. Categories not listed share the rest. */
const CAR_QUOTAS: Record<string, Record<string, number>> = {
  // Not published by DoT. Mean of its 11 official 30-question practice quizzes
  // (counted 2026-12-29), rounded to sum 30.
  WA: {
    "Give Way Rules": 8,
    "Road Safety": 7,
    "Blind Spot & Overtaking": 4,
    "Alcohol & BAC": 3,
    "Traffic Lights": 2,
    "Speed Limits": 2,
    "Parking Rules": 1,
    "Road Signs": 1,
    "Road Markings": 1,
    Emergencies: 1
  },
  // Official give way section; the other categories make up the road rules section.
  QLD: { "Give Way Rules": 10 },
  SA: { "Give Way Rules": 8 }
};

/** WA bank categories the official quizzes don't have, counted with their parent. */
const WA_PARENT: Record<string, string> = {
  Roundabouts: "Give Way Rules",
  "Lane Changing": "Blind Spot & Overtaking",
  "Shared Zones": "Speed Limits",
  "School Zones": "Speed Limits",
  "Weather Conditions": "Road Safety",
  Seatbelts: "Road Safety",
  "Mobile Phones": "Road Safety",
  Fatigue: "Road Safety",
  "Demerit Points": "Road Safety",
  Towing: "Road Safety"
};

/**
 * Largest share of a mock one unlisted category may take. A product choice, not
 * an official rule; motorcycle is looser because it is that test's own subject.
 */
const MAX_SHARE: Record<Licence, number> = { car: 1 / 3, motorcycle: 1 / 2 };

/**
 * Question ids for a mock, following the state's quotas where we have them.
 * Falls back to any remaining question so a small bank still fills the mock.
 */
export function buildMockIds(
  pool: readonly Item[],
  count: number,
  state: string,
  licenceType: Licence = "car"
): string[] {
  const quotas = licenceType === "car" ? CAR_QUOTAS[state] : undefined;
  const scale = count / getMockFormat(state, licenceType).questions;
  const cap = Math.ceil(count * MAX_SHARE[licenceType]);
  const groupOf = (q: Item) => (state === "WA" && WA_PARENT[q.cat]) || q.cat;

  const taken = new Map<string, number>();
  const picked: Item[] = [];
  const skipped: Item[] = [];
  const shuffled = fisherYatesSlice(pool, pool.length);

  const take = (q: Item, limit: number) => {
    const group = groupOf(q);
    const used = taken.get(group) ?? 0;
    if (used >= limit) return skipped.push(q);
    taken.set(group, used + 1);
    picked.push(q);
  };

  const listed = shuffled.filter((q) => quotas?.[groupOf(q)] !== undefined);
  const unlisted = shuffled.filter((q) => quotas?.[groupOf(q)] === undefined);
  for (const q of listed) take(q, Math.round(quotas![groupOf(q)] * scale));
  for (const q of unlisted) if (picked.length < count) take(q, cap);

  const full = [...picked, ...skipped].slice(0, count);
  return fisherYatesSlice(full, full.length).map((q) => q.id);
}
