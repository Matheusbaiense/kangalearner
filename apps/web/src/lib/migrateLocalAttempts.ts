import { loadQuestions } from "@/hooks/useQuestions";
import { MAX_BULK_ATTEMPTS } from "./api/attemptValidation";

const STORAGE_KEY = "kl-answered-by-state-v2";

export type BulkAttemptPayload = {
  attempt_id: string;
  question_id: string;
  state: string;
  category: string | null;
  is_correct: boolean;
  chosen: string | null;
  source: string;
  answered_at?: string;
};

/** Build deduplicated attempt rows from the static-site localStorage blob. */
export async function buildAttemptsFromLocalStorage(): Promise<BulkAttemptPayload[]> {
  if (typeof window === "undefined") return [];
  const raw = window.localStorage.getItem(STORAGE_KEY);
  if (!raw) return [];

  let byState: Record<string, Record<string, { correct?: boolean; chosen?: string }>>;
  try {
    byState = JSON.parse(raw) as Record<
      string,
      Record<string, { correct?: boolean; chosen?: string }>
    >;
  } catch {
    return [];
  }

  const QUESTIONS = await loadQuestions();
  const catById = new Map<string, string>();
  for (const q of QUESTIONS) {
    catById.set(q.id, q.cat);
  }
  const attempts: BulkAttemptPayload[] = [];

  for (const [state, answers] of Object.entries(byState)) {
    if (!answers || typeof answers !== "object") continue;
    for (const [qid, rec] of Object.entries(answers)) {
      if (!rec || typeof rec.correct !== "boolean") continue;
      attempts.push({
        attempt_id: `mig-${state}-${qid}`,
        question_id: qid,
        state,
        category: catById.get(qid) ?? null,
        is_correct: rec.correct,
        chosen: rec.chosen ?? null,
        source: "migration"
      });
    }
  }
  return attempts;
}

export async function postAttemptsBulk(attempts: BulkAttemptPayload[]): Promise<boolean> {
  try {
    for (let i = 0; i < attempts.length; i += MAX_BULK_ATTEMPTS) {
      const res = await fetch("/api/attempts/bulk", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ attempts: attempts.slice(i, i + MAX_BULK_ATTEMPTS) }),
        credentials: "include"
      });
      if (!res.ok) {
        console.error("[migrate] bulk attempts failed:", res.status);
        return false;
      }
    }
    return true;
  } catch (err) {
    console.error("[migrate] bulk attempts failed:", err);
    return false;
  }
}

export async function runLocalAttemptMigration(): Promise<boolean> {
  const attempts = await buildAttemptsFromLocalStorage();
  if (attempts.length === 0) return true;
  return postAttemptsBulk(attempts);
}
