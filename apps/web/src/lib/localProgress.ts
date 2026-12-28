import { safeParseJson } from "./safeParseJson";
import { SK } from "./storageKeys";

/** Fields after `correct` are missing on records written before attempt ids existed. */
export interface AnswerRecord {
  chosen: string;
  correct: boolean;
  attemptId?: string;
  state?: string;
  category?: string;
  at?: string;
  synced?: boolean;
}
export type Answered = Record<string, AnswerRecord>;

/** question id -> true (save) / false (unsave) not yet confirmed by the server. */
export type SavedPending = Record<string, boolean>;

export interface ServerAttempt {
  attempt_id: string;
  question_id: string;
  state: string;
  category: string | null;
  is_correct: boolean;
  chosen: string | null;
  answered_at: string;
}

interface Stash {
  answered: Answered;
  savedPending: SavedPending;
  raw: Record<string, string>;
}

/** Fired when stored progress was replaced (sign-in merge, sign-out). */
export const PROGRESS_CHANGED_EVENT = "kanga:progress-changed";
/** sessionStorage: user id whose server progress was already pulled in this tab. */
export const SYNC_DONE = "kanga-guest-sync-done";

// Personal data with no server copy: set aside on sign-out, never dropped.
const LOCAL_ONLY_KEYS = [SK.mockHistory, SK.gameProgress, SK.legacyByState, SK.srs, SK.daily];
const stashKey = (uid: string) => `kl-progress-stash:${uid}`;
const resetKey = (uid: string) => `kl-progress-reset-at:${uid}`;

function read<T>(key: string, fallback: T): T {
  try {
    return safeParseJson<T | null>(localStorage.getItem(key), null) ?? fallback;
  } catch {
    return fallback;
  }
}

function write(key: string, value: unknown): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

function notify(): void {
  window.dispatchEvent(new Event(PROGRESS_CHANGED_EVENT));
}

export const readAnswered = (): Answered => read<Answered>(SK.answered, {});
export const writeAnswered = (answered: Answered): boolean => write(SK.answered, answered);
export const readSavedPending = (): SavedPending => read<SavedPending>(SK.savedPending, {});

export function readSaved(): string[] {
  const saved = read<unknown>(SK.saved, []);
  return Array.isArray(saved) ? saved.filter((id): id is string => typeof id === "string") : [];
}

/** Answers given after `base` was captured (a retry always has a new attempt id). */
export function answersSince(base: Answered, answered: Answered): Answered {
  return Object.fromEntries(
    Object.entries(answered).filter(
      ([qid, rec]) => !base[qid] || base[qid].attemptId !== rec.attemptId
    )
  );
}

export function progressOwner(): string | null {
  try {
    return localStorage.getItem(SK.progressOwner);
  } catch {
    return null;
  }
}

/** Flags records as uploaded, unless they were replaced by a newer attempt meanwhile. */
export function markSynced(uploaded: Answered): void {
  const answered = readAnswered();
  const confirmed = Object.entries(uploaded)
    .filter(([qid, rec]) => answered[qid] && answered[qid].attemptId === rec.attemptId)
    .map(([qid]) => [qid, { ...answered[qid], synced: true }]);
  if (confirmed.length > 0) writeAnswered({ ...answered, ...Object.fromEntries(confirmed) });
}

/**
 * Adds a finished mock to the practice progress, so its mistakes show up under
 * "wrong". Call once per mock: each call creates new attempts.
 */
export function recordMockAnswers(
  rows: { qid: string; category?: string; chosen: string | null; correct: boolean }[],
  state: string,
  at: string
): boolean {
  const answers = rows.flatMap(({ qid, category, chosen, correct }): [string, AnswerRecord][] =>
    chosen === null
      ? []
      : [[qid, { chosen, correct, attemptId: crypto.randomUUID(), state, category, at }]]
  );
  return writeAnswered({ ...readAnswered(), ...Object.fromEntries(answers) });
}

/** Stores the saved list. Returns true when the change must also reach the server. */
export function storeSavedToggle(saved: string[], qid: string, isSaved: boolean): boolean {
  write(SK.saved, saved);
  if (!progressOwner()) return false;
  return write(SK.savedPending, { ...readSavedPending(), [qid]: isSaved });
}

export function confirmSaved(done: SavedPending): void {
  const left = Object.entries(readSavedPending()).filter(([qid, on]) => done[qid] !== on);
  write(SK.savedPending, Object.fromEntries(left));
}

export function applySavedPending(serverIds: string[], pending: SavedPending): string[] {
  const kept = serverIds.filter((id) => pending[id] !== false);
  const added = Object.keys(pending).filter((id) => pending[id]);
  return [...new Set([...kept, ...added])];
}

export function replaceSavedFromServer(serverIds: string[]): void {
  write(SK.saved, applySavedPending(serverIds, readSavedPending()));
  notify();
}

/** `rows` newest first. Local answers win; the server only fills the gaps. */
export function mergeServerAttempts(
  local: Answered,
  rows: ServerAttempt[],
  resetAt: string | null = null
): Answered {
  const merged = new Map(Object.entries(local));
  for (const row of rows) {
    const current = merged.get(row.question_id);
    if (!current) {
      if (resetAt && Date.parse(row.answered_at) <= Date.parse(resetAt)) continue;
      merged.set(row.question_id, {
        chosen: row.chosen ?? "",
        correct: row.is_correct,
        attemptId: row.attempt_id,
        state: row.state,
        category: row.category ?? undefined,
        at: row.answered_at,
        synced: true
      });
      continue;
    }
    // Old records have no id: the same answer on the server means it was already sent.
    const isSameAttempt = current.attemptId
      ? current.attemptId === row.attempt_id
      : current.correct === row.is_correct && current.chosen === row.chosen;
    if (!current.synced && isSameAttempt) {
      merged.set(row.question_id, { ...current, synced: true });
    }
  }
  return Object.fromEntries(merged);
}

export function mergeServerAnswers(uid: string, rows: ServerAttempt[]): void {
  const resetAt = localStorage.getItem(resetKey(uid));
  writeAnswered(mergeServerAttempts(readAnswered(), rows, resetAt));
  notify();
}

export function resetAnswered(): void {
  try {
    [SK.answered, SK.srs, SK.daily].forEach((key) => localStorage.removeItem(key));
    const uid = progressOwner();
    // Attempts stay in the account history; this stops the next sync restoring them here.
    if (uid) localStorage.setItem(resetKey(uid), new Date().toISOString());
  } catch {
    /* private mode */
  }
}

/** Ties the progress in this browser to the signed-in user, restoring what they left here. */
export function claimProgress(uid: string): void {
  const owner = progressOwner();
  if (owner === uid) return;
  if (owner) clearProgressOnSignOut();

  const stash = read<Partial<Stash>>(stashKey(uid), {});
  const guestSaves = Object.fromEntries(readSaved().map((qid) => [qid, true]));
  const pending = { ...stash.savedPending, ...guestSaves };
  localStorage.setItem(SK.savedPending, JSON.stringify(pending));
  localStorage.setItem(SK.saved, JSON.stringify(applySavedPending([], pending)));
  localStorage.setItem(SK.answered, JSON.stringify({ ...stash.answered, ...readAnswered() }));
  for (const [key, value] of Object.entries(stash.raw ?? {})) localStorage.setItem(key, value);
  localStorage.setItem(SK.progressOwner, uid);
  localStorage.removeItem(stashKey(uid));
  notify();
}

/**
 * Removes the user's progress from a possibly shared device. Whatever the server
 * does not have yet is set aside under their id and comes back on their next sign-in.
 */
export function clearProgressOnSignOut(): void {
  try {
    sessionStorage.removeItem(SYNC_DONE);
    const uid = progressOwner();
    if (!uid) return;
    const raw = LOCAL_ONLY_KEYS.flatMap((key) => {
      const value = localStorage.getItem(key);
      return value === null ? [] : [[key, value]];
    });
    const stash: Stash = {
      answered: Object.fromEntries(Object.entries(readAnswered()).filter(([, r]) => !r.synced)),
      savedPending: readSavedPending(),
      raw: Object.fromEntries(raw)
    };
    if (!write(stashKey(uid), stash)) return;
    [SK.answered, SK.saved, SK.savedPending, SK.progressOwner, ...LOCAL_ONLY_KEYS].forEach((key) =>
      localStorage.removeItem(key)
    );
    notify();
  } catch (error) {
    console.error("Failed to clear local progress", error);
  }
}
