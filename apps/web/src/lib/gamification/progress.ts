/**
 * Guest-first gamification — streak, XP, level, daily goal.
 * Stolen from Duolingo (streak + daily goal) and Zutobi (XP/level), but kept FREE
 * and client-side (localStorage). When prod is aligned, migration `007`
 * (user_xp/xp_events/user_badges) persists this cross-device — the shapes match.
 *
 * Pure, deterministic functions + a thin localStorage wrapper. No React here.
 */

import { SK } from "@/lib/storageKeys";

export const XP_PER_CORRECT = 10;
export const XP_PER_MOCK_PASS = 100;
export const XP_PER_MOCK_COMPLETE = 30;
export const DAILY_GOAL_XP = 50;

/** Level thresholds (cumulative XP). Index = level - 1. */
// ponytail: level titles stay in English in every locale, like proper nouns/ranks
const LEVEL_TITLES = [
  "Learner Driver",
  "Road Ready",
  "Confident Driver",
  "Road Rules Pro",
  "Aussie Road Master"
] as const;

const LEVEL_STEP_XP = 500;

export interface GameProgress {
  totalXp: number;
  streakDays: number;
  /** ISO date (YYYY-MM-DD) of the last day XP was earned */
  lastActivityDate: string | null;
  /** XP earned on `todayDate` — resets each day */
  todayXp: number;
  todayDate: string | null;
  /** Longest streak ever reached, so streak badges are never taken back. */
  bestStreak?: number;
}

export const EMPTY_PROGRESS: GameProgress = {
  totalXp: 0,
  streakDays: 0,
  lastActivityDate: null,
  todayXp: 0,
  todayDate: null
};

const STORAGE_KEY = SK.gameProgress;

/** The learner's local calendar day (not UTC: that flips mid-morning in Australia). */
export function isoToday(d: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function shiftDayKey(dayKey: string, deltaDays: number): string {
  const date = new Date(`${dayKey}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + deltaDays);
  return date.toISOString().slice(0, 10);
}

/** Consecutive active days ending today, or yesterday while today is still empty. */
export function countStreak(activeDays: ReadonlySet<string>, today: string): number {
  let day = activeDays.has(today) ? today : shiftDayKey(today, -1);
  let streak = 0;
  while (activeDays.has(day)) {
    streak++;
    day = shiftDayKey(day, -1);
  }
  return streak;
}

function daysBetween(a: string, b: string): number {
  const ms = Date.parse(b) - Date.parse(a);
  return Math.round(ms / 86_400_000);
}

export function levelFromXp(totalXp: number): { level: number; title: string } {
  const level = Math.min(LEVEL_TITLES.length, Math.floor(totalXp / LEVEL_STEP_XP) + 1);
  return { level, title: LEVEL_TITLES[level - 1] };
}

/** XP needed to reach the next level (0 if already max). */
export function xpToNextLevel(totalXp: number): number {
  const nextThreshold = Math.floor(totalXp / LEVEL_STEP_XP + 1) * LEVEL_STEP_XP;
  if (levelFromXp(totalXp).level >= LEVEL_TITLES.length) return 0;
  return nextThreshold - totalXp;
}

/**
 * Pure reducer: apply earned XP to a progress state for a given day.
 * - same day → accumulate todayXp, streak unchanged
 * - exactly next day → streak + 1, reset todayXp
 * - gap > 1 day (or first ever) → streak resets to 1, reset todayXp
 */
export function applyXp(prev: GameProgress, xp: number, today: string = isoToday()): GameProgress {
  if (xp <= 0) return prev;

  let streakDays: number;
  if (prev.lastActivityDate === null) {
    streakDays = 1;
  } else {
    const gap = daysBetween(prev.lastActivityDate, today);
    // gap < 0: the clock moved back (travelled west), so still the same streak day
    if (gap <= 0) streakDays = prev.streakDays || 1;
    else if (gap === 1) streakDays = prev.streakDays + 1;
    else streakDays = 1;
  }

  const todayXp = prev.todayDate === today ? prev.todayXp + xp : xp;

  return {
    totalXp: prev.totalXp + xp,
    streakDays,
    bestStreak: Math.max(prev.bestStreak ?? prev.streakDays, streakDays),
    lastActivityDate: today,
    todayXp,
    todayDate: today
  };
}

/** Normalise a loaded state: `todayXp` is 0 on a new day, and a missed day ends the streak. */
export function normaliseForToday(p: GameProgress, today: string = isoToday()): GameProgress {
  if (p.todayDate === today) return p;
  const isBroken = p.lastActivityDate !== null && daysBetween(p.lastActivityDate, today) > 1;
  return { ...p, streakDays: isBroken ? 0 : p.streakDays, todayXp: 0, todayDate: today };
}

export function readProgress(): GameProgress {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return EMPTY_PROGRESS;
    const parsed = JSON.parse(raw) as Partial<GameProgress>;
    return normaliseForToday({ ...EMPTY_PROGRESS, ...parsed });
  } catch {
    return EMPTY_PROGRESS;
  }
}

export function writeProgress(p: GameProgress): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(p));
  } catch {
    /* noop */
  }
}

/** Award XP and persist. Returns the new state for the UI. */
export function awardXp(xp: number): GameProgress {
  const next = applyXp(readProgress(), xp);
  writeProgress(next);
  return next;
}
