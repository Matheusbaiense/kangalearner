/**
 * Spaced repetition (Leitner boxes) + study-session queue. Guest-first:
 * everything lives in localStorage. Pure functions first, storage at the bottom.
 */
import { fisherYatesSlice } from "@kanga/core";
import { isoToday } from "@/lib/gamification/progress";
import { safeParseJson } from "@/lib/safeParseJson";
import { SK } from "@/lib/storageKeys";

/** Days until the next review, by box. Box 0 = just missed. */
export const BOX_DAYS = [0, 1, 3, 7, 14, 30] as const;
export const SESSION_SIZE = 10;
/** Reviews per session are capped so there is always room for new material. */
const MAX_REVIEWS = 7;
/** A missed question comes back this many cards later. */
const REQUEUE_GAP = 3;

export interface Card {
  box: number;
  /** ISO date (YYYY-MM-DD) from which the question should be reviewed. */
  due: string;
  /** Lifetime count of wrong answers. */
  misses?: number;
}
/** What was studied on one day: answers, right answers, past mistakes fixed. */
export interface DayLog {
  n: number;
  ok: number;
  fixed: number;
}
export type DailyMap = Record<string, DayLog>;
const DAILY_KEEP = 30;
export type SrsMap = Record<string, Card>;
export type AnsweredMap = Record<string, { chosen: string; correct: boolean }>;

export function addDays(isoDate: string, days: number): string {
  const d = new Date(`${isoDate}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function schedule(prev: Card | undefined, correct: boolean, today: string): Card {
  const misses = prev?.misses ?? 0;
  if (!correct) return { box: 0, due: today, misses: misses + 1 };
  // Getting it right before it is due proves nothing new: keep the schedule.
  if (prev && prev.due > today) return prev;
  const box = Math.min(BOX_DAYS.length - 1, (prev?.box ?? 0) + 1);
  return { box, due: addDays(today, BOX_DAYS[box]), ...(misses && { misses }) };
}

/** Questions waiting for review today (scheduled, or missed before scheduling existed). */
export function dueIds(ids: string[], srs: SrsMap, answered: AnsweredMap, today: string): string[] {
  return ids
    .filter((id) => (srs[id] ? srs[id].due <= today : answered[id]?.correct === false))
    .sort((a, b) => (srs[a]?.box ?? 0) - (srs[b]?.box ?? 0));
}

/** Questions whose latest attempt was wrong. */
export function mistakeIds(ids: string[], srs: SrsMap, answered: AnsweredMap): string[] {
  return ids.filter((id) => (srs[id] ? srs[id].box === 0 : answered[id]?.correct === false));
}

export function buildSession({
  ids,
  srs,
  answered,
  today,
  onlyMistakes = false,
  size = SESSION_SIZE
}: {
  ids: string[];
  srs: SrsMap;
  answered: AnsweredMap;
  today: string;
  onlyMistakes?: boolean;
  size?: number;
}): string[] {
  if (onlyMistakes) return fisherYatesSlice(mistakeIds(ids, srs, answered), size);

  const due = dueIds(ids, srs, answered, today);
  const fresh = fisherYatesSlice(
    ids.filter((id) => !srs[id] && !answered[id]),
    size
  );
  // Fillers once everything has been seen: closest to their review date first.
  const rest = ids
    .filter((id) => !due.includes(id) && (srs[id] || answered[id]))
    .sort((a, b) => (srs[a]?.due ?? "").localeCompare(srs[b]?.due ?? ""));

  const picked = due.slice(0, Math.min(MAX_REVIEWS, size));
  for (const id of [...fresh, ...due.slice(picked.length), ...rest]) {
    if (picked.length >= size) break;
    picked.push(id);
  }
  return fisherYatesSlice(picked, picked.length);
}

/** Put the question at `pos` back into the queue a few cards later. */
export function requeue(queue: string[], pos: number): string[] {
  const at = Math.min(queue.length, pos + 1 + REQUEUE_GAP);
  return [...queue.slice(0, at), queue[pos], ...queue.slice(at)];
}

/* ── storage ── */

export function readSrs(): SrsMap {
  try {
    return safeParseJson<SrsMap>(localStorage.getItem(SK.srs), {});
  } catch {
    return {};
  }
}

export function readAnswered(): AnsweredMap {
  try {
    return safeParseJson<AnsweredMap>(localStorage.getItem(SK.answered), {});
  } catch {
    return {};
  }
}

export function logDay(daily: DailyMap, today: string, correct: boolean, fixed: boolean): DailyMap {
  const d = daily[today] ?? { n: 0, ok: 0, fixed: 0 };
  const next = {
    ...daily,
    [today]: { n: d.n + 1, ok: d.ok + Number(correct), fixed: d.fixed + Number(fixed) }
  };
  return Object.fromEntries(Object.entries(next).sort().slice(-DAILY_KEEP));
}

export function readDaily(): DailyMap {
  try {
    return safeParseJson<DailyMap>(localStorage.getItem(SK.daily), {});
  } catch {
    return {};
  }
}

export function scheduleReview(qid: string, correct: boolean, today = isoToday()): void {
  try {
    const srs = readSrs();
    const wasWrong = srs[qid] ? srs[qid].box === 0 : readAnswered()[qid]?.correct === false;
    localStorage.setItem(
      SK.daily,
      JSON.stringify(logDay(readDaily(), today, correct, correct && wasWrong))
    );
    localStorage.setItem(
      SK.srs,
      JSON.stringify({ ...srs, [qid]: schedule(srs[qid], correct, today) })
    );
  } catch {
    /* storage full or blocked: studying still works, only scheduling is lost */
  }
}

/** Schedule the review and remember the latest answer (used by stats and readiness). */
export function recordAnswer(qid: string, chosen: string, correct: boolean): void {
  scheduleReview(qid, correct);
  try {
    localStorage.setItem(
      SK.answered,
      JSON.stringify({ ...readAnswered(), [qid]: { chosen, correct } })
    );
  } catch {
    /* same as above */
  }
}
