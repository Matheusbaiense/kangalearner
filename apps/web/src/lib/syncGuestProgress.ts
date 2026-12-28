import { loadQuestions } from "@/hooks/useQuestions";
import { isValidQuestionId } from "./api/attemptValidation";
import {
  SYNC_DONE,
  claimProgress,
  confirmSaved,
  markSynced,
  mergeServerAnswers,
  progressOwner,
  readAnswered,
  readSavedPending,
  replaceSavedFromServer,
  type Answered
} from "./localProgress";
import {
  postAttemptsBulk,
  runLocalAttemptMigration,
  type BulkAttemptPayload
} from "./migrateLocalAttempts";
import { readStoredState } from "./stateSelection";
import { createClient } from "./supabase/client";
import { track } from "./track";

const DAY_MS = 86_400_000;

type Supabase = ReturnType<typeof createClient>;

/** Same id as the live POST, so an answer sent through both paths counts once. */
export function toBulkAttempts(
  unsynced: Answered,
  fallbackState: string,
  categoryById: Map<string, string>
): BulkAttemptPayload[] {
  return Object.entries(unsynced).map(([qid, rec]) => {
    const state = rec.state ?? fallbackState;
    return {
      attempt_id: rec.attemptId ?? `migration:${state}:${qid}`,
      question_id: qid,
      state,
      category: rec.category ?? categoryById.get(qid) ?? null,
      is_correct: !!rec.correct,
      chosen: rec.chosen || "",
      source: rec.attemptId ? "web" : "migration",
      answered_at: rec.at
    };
  });
}

async function pushAnswers(uid: string) {
  const unsynced = Object.fromEntries(
    Object.entries(readAnswered()).filter(([, rec]) => !rec.synced)
  );
  if (Object.keys(unsynced).length === 0) return;

  const state = readStoredState();
  const questions = Object.values(unsynced).some((rec) => !rec.category)
    ? await loadQuestions(state).catch((err) => {
        console.error("Failed to load questions for guest sync", err);
        return [];
      })
    : [];
  const categoryById = new Map(questions.map((q) => [q.id, q.cat]));

  if (!(await postAttemptsBulk(toBulkAttempts(unsynced, state, categoryById)))) {
    throw new Error("bulk attempts upload failed");
  }
  if (progressOwner() === uid) markSynced(unsynced);
}

async function syncAnswers(supabase: Supabase, uid: string, isFirstRun: boolean) {
  if (isFirstRun) {
    // ponytail: newest 1000 attempts (PostgREST page size), paginate if users outgrow it
    const { data, error } = await supabase
      .from("question_attempts")
      .select("attempt_id, question_id, state, category, is_correct, chosen, answered_at")
      .eq("user_id", uid)
      .order("answered_at", { ascending: false })
      .limit(1000);
    if (error) throw error;
    if (progressOwner() !== uid) return;
    mergeServerAnswers(uid, data);
  }
  await pushAnswers(uid);
}

async function syncSaved(supabase: Supabase, uid: string, isFirstRun: boolean) {
  const pending = readSavedPending();
  const ids = Object.keys(pending).filter(isValidQuestionId);
  const added = ids.filter((id) => pending[id]);
  const removed = ids.filter((id) => !pending[id]);

  if (added.length > 0) {
    const { error } = await supabase.from("saved_questions").upsert(
      added.map((question_id) => ({ user_id: uid, question_id })),
      { onConflict: "user_id,question_id", ignoreDuplicates: true }
    );
    if (error) throw error;
  }
  if (removed.length > 0) {
    const { error } = await supabase
      .from("saved_questions")
      .delete()
      .eq("user_id", uid)
      .in("question_id", removed);
    if (error) throw error;
  }
  if (progressOwner() !== uid) return;
  confirmSaved(pending);

  if (!isFirstRun) return;
  const { data, error } = await supabase
    .from("saved_questions")
    .select("question_id")
    .eq("user_id", uid);
  if (error) throw error;
  if (progressOwner() === uid) replaceSavedFromServer(data.map((row) => row.question_id));
}

async function runSync() {
  const supabase = createClient();
  const { data } = await supabase.auth.getSession();
  const user = data.session?.user;
  if (!user) return;
  const uid = user.id;
  // Every signed-in page load passes here, so this covers email and Google signups.
  if (Date.now() - Date.parse(user.created_at) < DAY_MS) track("signup");

  claimProgress(uid);
  const isFirstRun = sessionStorage.getItem(SYNC_DONE) !== uid;
  await Promise.all([syncAnswers(supabase, uid, isFirstRun), syncSaved(supabase, uid, isFirstRun)]);
  if (!isFirstRun || progressOwner() !== uid) return;
  if (await runLocalAttemptMigration()) sessionStorage.setItem(SYNC_DONE, uid);
}

let queue: Promise<void> = Promise.resolve();

/**
 * Two-way progress sync for the signed-in user (no-op for guests). Pulls from the
 * server once per tab, then only uploads what is pending. Calls run one at a time.
 */
export function syncGuestProgress(): Promise<void> {
  if (typeof window === "undefined") return Promise.resolve();
  queue = queue.then(runSync).catch((error) => {
    console.error("Failed to sync guest progress", error);
  });
  return queue;
}
