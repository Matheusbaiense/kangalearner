import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { QUESTIONS } from "@kanga/core/data/questions";
import { requireAdminPage } from "@/lib/auth/requireAdminPage";
import { supabaseAdmin } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

const RECENT_ANSWERS = 100;
const LIST_LIMIT = 100;
const questionById = new Map(QUESTIONS.map((q) => [q.id, q]));

const when = (iso: string | null | undefined) =>
  iso
    ? new Date(iso).toLocaleString("en-AU", {
        timeZone: "Australia/Sydney",
        dateStyle: "medium",
        timeStyle: "short"
      })
    : "never";

const pct = (part: number, whole: number) => (whole ? `${Math.round((part / whole) * 100)}%` : "–");

function questionText(id: string): string {
  return questionById.get(id)?.q.en ?? "(question no longer in the bank)";
}

/** The chosen option's text, falling back to the stored letter. */
function chosenText(id: string, letter: string | null): string {
  if (!letter) return "–";
  const option = questionById.get(id)?.opts.find((o) => o.l === letter);
  return option ? `${letter}. ${option.t.en}` : letter;
}

function Table({
  title,
  head,
  rows
}: {
  title: string;
  head: string[];
  rows: React.ReactNode[][];
}) {
  return (
    <section className="admin-card">
      <h2 className="admin-card-title">{title}</h2>
      {rows.length === 0 ? (
        <p className="admin-table-muted">Nothing yet.</p>
      ) : (
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                {head.map((h) => (
                  <th key={h}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((cells, i) => (
                <tr key={i}>
                  {cells.map((cell, j) => (
                    <td key={j}>{cell}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

export default async function AdminUserPage({ params }: { params: Promise<{ id: string }> }) {
  // Repeated here: a layout is not re-run on every client navigation.
  await requireAdminPage();
  const { id } = await params;
  if (!z.string().uuid().safeParse(id).success) notFound();

  const attemptCount = () =>
    supabaseAdmin
      .from("question_attempts")
      .select("id", { count: "exact", head: true })
      .eq("user_id", id);

  const [profile, auth, answered, correct, attempts, mocks, categories, saved] = await Promise.all([
    supabaseAdmin
      .from("profiles")
      .select(
        "role, display_name, email, country, preferred_state, lang, created_at, last_sign_in_at, onboarding_done"
      )
      .eq("id", id)
      .maybeSingle(),
    supabaseAdmin.auth.admin.getUserById(id),
    attemptCount(),
    attemptCount().eq("is_correct", true),
    supabaseAdmin
      .from("question_attempts")
      .select("question_id, category, chosen, is_correct, state, source, answered_at")
      .eq("user_id", id)
      .order("answered_at", { ascending: false })
      .limit(RECENT_ANSWERS),
    supabaseAdmin
      .from("mock_sessions")
      .select("state, licence_type, mode, score, total, passed, source, completed_at", {
        count: "exact"
      })
      .eq("user_id", id)
      .order("completed_at", { ascending: false })
      .limit(LIST_LIMIT),
    supabaseAdmin
      .from("user_category_stats")
      .select("category, state, total_attempts, correct_attempts, last_attempt_at")
      .eq("user_id", id)
      .order("total_attempts", { ascending: false }),
    supabaseAdmin
      .from("saved_questions")
      .select("question_id, created_at", { count: "exact" })
      .eq("user_id", id)
      .order("created_at", { ascending: false })
      .limit(LIST_LIMIT)
  ]);

  // A failed query must not read as "this user did nothing". The auth lookup is
  // left out: it only supplies the sign-in method, shown as "unknown".
  const failed = [profile, answered, correct, attempts, mocks, categories, saved].some(
    (result) => result.error
  );
  if (failed) throw new Error("admin.user.load_failed");
  if (!profile.data) notFound();

  const user = profile.data;
  const provider = auth.data?.user?.app_metadata?.provider ?? "unknown";
  const mockRows = mocks.data ?? [];
  const passedMocks = mockRows.filter((m) => m.passed).length;
  const answeredTotal = answered.count ?? 0;

  const kpis: [string, string | number][] = [
    ["Answers", answeredTotal],
    ["Accuracy", pct(correct.count ?? 0, answeredTotal)],
    ["Mock tests", mocks.count ?? 0],
    ["Mocks passed", `${passedMocks}/${mockRows.length}`],
    ["Saved questions", saved.count ?? 0]
  ];

  return (
    <div className="admin-page">
      <header className="admin-header">
        <div className="admin-header-inner">
          <div>
            <h1 className="admin-title">{user.display_name ?? user.email ?? id.slice(0, 8)}</h1>
            <p className="admin-subtitle">
              {user.email ?? "(no email)"} · {user.role} · {user.country} {user.preferred_state} ·{" "}
              {user.lang.toUpperCase()}
            </p>
            <p className="admin-subtitle">
              Joined {when(user.created_at)} · Last sign-in {when(user.last_sign_in_at)} · Sign-in
              method: {provider} · Onboarding {user.onboarding_done ? "done" : "not done"} (Sydney
              time)
            </p>
          </div>
          <Link href="/admin" className="admin-page-btn">
            ← Back to admin
          </Link>
        </div>
      </header>

      <div className="admin-body">
        <div className="admin-kpi-grid">
          {kpis.map(([label, value]) => (
            <div key={label} className="admin-stat-card">
              <div className="admin-stat-body">
                <div className="admin-stat-value">{value}</div>
                <div className="admin-stat-label">{label}</div>
              </div>
            </div>
          ))}
        </div>

        <Table
          title="Mock tests"
          head={["When", "State", "Licence", "Mode", "Score", "Result", "Device"]}
          rows={mockRows.map((m) => [
            when(m.completed_at),
            m.state,
            m.licence_type,
            m.mode,
            `${m.score}/${m.total}`,
            m.passed ? "Passed" : "Failed",
            m.source
          ])}
        />
        <Table
          title="By category"
          head={["Category", "State", "Answers", "Accuracy", "Last answer"]}
          rows={(categories.data ?? []).map((c) => [
            c.category,
            c.state,
            c.total_attempts,
            pct(c.correct_attempts, c.total_attempts),
            when(c.last_attempt_at)
          ])}
        />
        <Table
          title={`Latest answers (up to ${RECENT_ANSWERS})`}
          head={["When", "Question", "Chose", "Result", "State"]}
          rows={(attempts.data ?? []).map((a) => [
            when(a.answered_at),
            `${a.question_id}: ${questionText(a.question_id)}`,
            chosenText(a.question_id, a.chosen),
            a.is_correct ? "Right" : "Wrong",
            a.state
          ])}
        />
        <Table
          title="Saved questions"
          head={["Saved", "Question"]}
          rows={(saved.data ?? []).map((s) => [
            when(s.created_at),
            `${s.question_id}: ${questionText(s.question_id)}`
          ])}
        />
      </div>
    </div>
  );
}
