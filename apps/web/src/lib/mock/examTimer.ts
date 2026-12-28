export const EXAM_SECONDS = 45 * 60; // 45 minutes

/** Seconds left on the exam clock, derived from the start time so a reload cannot reset it. */
export function remainingExamSeconds(startedAtIso: string, now: number = Date.now()): number {
  const startedAt = Date.parse(startedAtIso);
  if (Number.isNaN(startedAt)) return 0;
  const left = EXAM_SECONDS - Math.floor((now - startedAt) / 1000);
  return Math.max(0, Math.min(EXAM_SECONDS, left));
}
