"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { CATEGORIES, type Question } from "@kanga/core";
import { useQuestions } from "@/hooks/useQuestions";
import { useGameProgress } from "@/hooks/useGameProgress";
import { useLang } from "@/contexts/LangContext";
import { DailyProgress } from "@/components/gamification/DailyProgress";
import { XP_PER_CORRECT, isoToday, levelFromXp, readProgress } from "@/lib/gamification/progress";
import { sanitizeHtml } from "@/lib/sanitizeHtml";
import { signSrcFor } from "@/lib/signSrc";
import { tx, type UiLang } from "@/lib/i18n";
import { readStoredState, useStateCode } from "@/lib/stateSelection";
import { readStoredLicenceType, LICENCE_CHANGED_EVENT, type LicenceType } from "@/lib/licenceType";
import { buildSession, readSrs, recordAnswer, requeue } from "@/lib/study/srs";
import { readAnswered } from "@/lib/localProgress";
import { syncGuestProgress } from "@/lib/syncGuestProgress";
import { track } from "@/lib/track";
import { badges, trail, type BadgeId } from "@/lib/study/insights";
import { learnerPool } from "@/lib/study/pool";
import { BADGE_ICON, BADGE_NAME } from "@/lib/study/badgeCopy";
import { safeParseJson } from "@/lib/safeParseJson";
import { SK } from "@/lib/storageKeys";

const COPY = {
  en: {
    title: "Study session",
    mistakes: "Your mistakes",
    progress: (done: number, total: number) => `${done} of ${total} mastered`,
    combo: (n: number) => `${n} in a row`,
    right: "Correct!",
    wrong: "Not quite. This one comes back in a moment.",
    again: "Second chance",
    next: "Continue",
    keys: "Keys: 1-4 to answer, Enter to continue",
    done: "Session complete",
    firstTry: "right on the first try",
    review: "Worth another look",
    spaced: "They come back for review on the next days, further apart each time you get them.",
    another: "New session",
    back: "Back to practice",
    stats: "See my performance",
    trail: "Learning trail",
    stars: (n: number) => `+${n} ${n === 1 ? "star" : "stars"}`,
    levelUp: (n: number, title: string) => `Level up! Level ${n}: ${title}`,
    unlocked: "Achievement unlocked",
    empty: "No mistakes waiting. Nice work!"
  },
  pt: {
    title: "Sessão de estudo",
    mistakes: "Seus erros",
    progress: (done: number, total: number) => `${done} de ${total} dominadas`,
    combo: (n: number) => `${n} seguidas`,
    right: "Certo!",
    wrong: "Quase. Esta volta daqui a pouco.",
    again: "Segunda chance",
    next: "Continuar",
    keys: "Teclas: 1-4 para responder, Enter para continuar",
    done: "Sessão concluída",
    firstTry: "certas de primeira",
    review: "Vale olhar de novo",
    spaced:
      "Elas voltam para revisão nos próximos dias, cada vez mais espaçadas conforme você acerta.",
    another: "Nova sessão",
    back: "Voltar à prática",
    stats: "Ver meu desempenho",
    trail: "Trilha de aprendizado",
    stars: (n: number) => `+${n} ${n === 1 ? "estrela" : "estrelas"}`,
    levelUp: (n: number, title: string) => `Subiu de nível! Nível ${n}: ${title}`,
    unlocked: "Conquista desbloqueada",
    empty: "Nenhum erro pendente. Muito bem!"
  },
  es: {
    title: "Sesión de estudio",
    mistakes: "Tus errores",
    progress: (done: number, total: number) => `${done} de ${total} dominadas`,
    combo: (n: number) => `${n} seguidas`,
    right: "¡Correcto!",
    wrong: "Casi. Esta vuelve en un momento.",
    again: "Segunda oportunidad",
    next: "Continuar",
    keys: "Teclas: 1-4 para responder, Enter para continuar",
    done: "Sesión completada",
    firstTry: "correctas a la primera",
    review: "Vale la pena repasar",
    spaced: "Vuelven para repaso en los próximos días, cada vez más separadas según aciertes.",
    another: "Nueva sesión",
    back: "Volver a la práctica",
    stats: "Ver mi rendimiento",
    trail: "Ruta de aprendizaje",
    stars: (n: number) => `+${n} ${n === 1 ? "estrella" : "estrellas"}`,
    levelUp: (n: number, title: string) => `¡Subiste de nivel! Nivel ${n}: ${title}`,
    unlocked: "Logro desbloqueado",
    empty: "No hay errores pendientes. ¡Muy bien!"
  }
} satisfies Record<UiLang, unknown>;

interface Session {
  queue: string[];
  pos: number;
  picked: string | null;
  /** First attempt per question in this session: what counts for score and schedule. */
  first: Record<string, boolean>;
  mastered: string[];
  combo: number;
}

function unlockedNow(): BadgeId[] {
  return badges({
    srs: readSrs(),
    answered: readAnswered(),
    progress: readProgress(),
    mocks: safeParseJson(localStorage.getItem(SK.mockHistory), [])
  })
    .filter((b) => b.value === b.target)
    .map((b) => b.id);
}

const starCount = (bank: Question[]) =>
  trail(bank, readSrs(), readAnswered()).reduce((n, s) => n + s.stars, 0);

export function StudyClient({ cat, onlyMistakes }: { cat: string; onlyMistakes: boolean }) {
  const { questions, loading, error } = useQuestions();
  const state = useStateCode();
  const { uiLang: lang, isBilingual, s } = useLang();
  const { progress, award } = useGameProgress();
  const c = COPY[lang];

  const [licenceType, setLicenceType] = useState<LicenceType>("car");
  const [session, setSession] = useState<Session | null>(null);
  const [round, setRound] = useState(0);
  /* Badges already held when the round began, to celebrate only the new ones. */
  const held = useRef<Set<BadgeId>>(new Set());
  /* Stars and XP at the start of the round, to show what this round earned. */
  const start = useRef({ xp: 0, stars: 0 });

  useEffect(() => {
    const load = () => setLicenceType(readStoredLicenceType());
    load();
    window.addEventListener(LICENCE_CHANGED_EVENT, load);
    return () => window.removeEventListener(LICENCE_CHANGED_EVENT, load);
  }, []);

  const bank = useMemo(
    () => learnerPool(questions, state, licenceType),
    [questions, state, licenceType]
  );
  const byId = useMemo(() => {
    const pool = bank.filter((q) => cat === "all" || q.cat === cat);
    return new Map(pool.map((q) => [q.id, q]));
  }, [bank, cat]);

  /* Built once per pool/round: answering must not reshuffle the queue. */
  useEffect(() => {
    // `state` starts at the SSR default; wait until it matches the stored one.
    if (loading || state !== readStoredState()) return;
    held.current = new Set(unlockedNow());
    start.current = { xp: readProgress().totalXp, stars: starCount(bank) };
    setSession({
      queue: buildSession({
        ids: [...byId.keys()],
        srs: readSrs(),
        answered: readAnswered(),
        today: isoToday(),
        onlyMistakes
      }),
      pos: 0,
      picked: null,
      first: {},
      mastered: [],
      combo: 0
    });
  }, [byId, bank, loading, state, onlyMistakes, round]);

  const q = session ? byId.get(session.queue[session.pos]) : undefined;

  const pick = useCallback(
    (letter: string) => {
      if (!session || !q || session.picked) return;
      const correct = q.opts.some((o) => o.l === letter && o.ok);
      const isFirst = !(q.id in session.first);

      setSession({
        ...session,
        picked: letter,
        queue: correct ? session.queue : requeue(session.queue, session.pos),
        first: isFirst ? { ...session.first, [q.id]: correct } : session.first,
        mastered: correct ? [...session.mastered, q.id] : session.mastered,
        combo: correct ? session.combo + 1 : 0
      });

      // Only the first attempt is evidence of what the learner actually knew.
      if (!isFirst) return;
      recordAnswer(q.id, {
        chosen: letter,
        correct,
        attemptId: crypto.randomUUID(),
        state,
        category: q.cat,
        at: new Date().toISOString()
      });
      if (correct) award(XP_PER_CORRECT);
      void syncGuestProgress(); // no-op for guests; retries on the next page load
      track("practice_answered", { state });
    },
    [session, q, state, award]
  );

  const next = () => setSession((prev) => prev && { ...prev, pos: prev.pos + 1, picked: null });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!q || e.ctrlKey || e.metaKey || e.altKey) return;
      const opt = q.opts[Number(e.key) - 1] ?? q.opts.find((o) => o.l === e.key.toUpperCase());
      if (opt) pick(opt.l);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [q, pick]);

  if (error) {
    return (
      <main className="app-page">
        <div className="container section-pad study-page" style={{ maxWidth: 680 }}>
          <p role="alert">{error}</p>
          <button type="button" className="btn btn-primary" onClick={() => location.reload()}>
            {s.retry}
          </button>
        </div>
      </main>
    );
  }
  if (loading || !session) {
    return (
      <div className="page-loading">
        <div className="spinner" />
      </div>
    );
  }

  const total = new Set(session.queue).size;
  const catLabel = CATEGORIES.find((x) => x.key === cat)?.label[lang];
  const heading = onlyMistakes ? c.mistakes : c.title;

  return (
    <main className="app-page">
      <div className="container section-pad study-page" style={{ maxWidth: 680 }}>
        <h1 className="page-title">
          {heading}
          {catLabel ? ` · ${catLabel}` : ""}
        </h1>
        {total > 0 && (
          <>
            <div className="study-top" style={{ marginTop: 16 }}>
              <span>{c.progress(session.mastered.length, total)}</span>
              {session.combo > 1 && <span>🔥 {c.combo(session.combo)}</span>}
            </div>
            <div
              className="pbar-track"
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={total}
              aria-valuenow={session.mastered.length}
            >
              <div
                className="pbar-fill"
                style={{ width: `${(session.mastered.length / total) * 100}%` }}
              />
            </div>
          </>
        )}

        {q ? (
          <QuestionStep
            key={session.pos}
            q={q}
            lang={lang}
            isBilingual={isBilingual}
            picked={session.picked}
            isRetry={q.id in session.first && !session.picked}
            onPick={pick}
            onNext={next}
            answerLabel={s.answer}
            c={c}
          />
        ) : (
          <div className="sim-result" style={{ marginTop: 24 }}>
            {total === 0 ? (
              <p className="sim-result-msg">{onlyMistakes ? c.empty : s.noQuestionsTitle}</p>
            ) : (
              <>
                {unlockedNow()
                  .filter((id) => !held.current.has(id))
                  .map((id) => (
                    <p key={id} role="status" className="study-verdict">
                      {BADGE_ICON[id]} {c.unlocked}: {BADGE_NAME[lang][id]}
                    </p>
                  ))}
                <Earned
                  xp={progress.totalXp - start.current.xp}
                  stars={starCount(bank) - start.current.stars}
                  level={
                    levelFromXp(progress.totalXp).level > levelFromXp(start.current.xp).level
                      ? levelFromXp(progress.totalXp)
                      : null
                  }
                  c={c}
                />
                <Summary session={session} byId={byId} lang={lang} c={c} />
              </>
            )}
            <div className="sim-result-actions" style={{ marginTop: 16 }}>
              {total > 0 && (
                <button type="button" className="btn-green" onClick={() => setRound((n) => n + 1)}>
                  {c.another}
                </button>
              )}
              <Link href="/study/trail" className="btn-outline">
                {c.trail}
              </Link>
              <Link href="/study/stats" className="btn-outline">
                {c.stats}
              </Link>
              <Link href="/practice" className="btn-outline">
                {c.back}
              </Link>
            </div>
            <div style={{ marginTop: 20 }}>
              <DailyProgress progress={progress} lang={lang} />
            </div>
          </div>
        )}
      </div>
    </main>
  );
}

function QuestionStep({
  q,
  lang,
  isBilingual,
  picked,
  isRetry,
  onPick,
  onNext,
  answerLabel,
  c
}: {
  q: Question;
  lang: UiLang;
  isBilingual: boolean;
  picked: string | null;
  isRetry: boolean;
  onPick: (letter: string) => void;
  onNext: () => void;
  answerLabel: string;
  c: (typeof COPY)[UiLang];
}) {
  const correct = picked !== null && q.opts.some((o) => o.l === picked && o.ok);
  const expText = tx(q.exp, lang);
  const tipText = q.tip ? tx(q.tip, lang) : "";
  const signSrc = signSrcFor(q.sign);
  const caption = !q.cap ? null : typeof q.cap === "string" ? q.cap : tx(q.cap, lang);

  return (
    <div className="study-card">
      <div className="qcard">
        {isRetry && <p className="study-verdict">↻ {c.again}</p>}
        <p className="qtext">{tx(q.q, lang)}</p>
        {isBilingual && q.q.en && <p className="qtext-en">{q.q.en}</p>}

        {(signSrc || caption) && (
          <div className="sign-box">
            {signSrc && <img src={signSrc} alt={caption ?? "Road sign"} decoding="async" />}
            {caption && <div className="img-cap">{caption}</div>}
          </div>
        )}

        <div className="opts">
          {q.opts.map((o) => {
            let cls = "opt";
            if (picked && o.ok) cls += " correct";
            else if (picked === o.l) cls += " wrong";
            return (
              <button
                key={o.l}
                type="button"
                className={cls}
                data-done={picked ? "1" : undefined}
                onClick={() => onPick(o.l)}
              >
                <span className="oletter">{o.l}</span>
                <span className="otext">
                  {tx(o.t, lang)}
                  {isBilingual && o.t.en && <span className="otext-en">{o.t.en}</span>}
                </span>
              </button>
            );
          })}
        </div>

        <p role="status" className={`study-verdict${picked && !correct ? " wrong" : ""}`}>
          {picked ? (correct ? c.right : c.wrong) : ""}
        </p>

        {picked && expText && (
          <div className="answer show">
            <div className="alabel">{answerLabel}</div>
            <div className="atext" dangerouslySetInnerHTML={{ __html: sanitizeHtml(expText) }} />
            {isBilingual && q.exp.en && (
              <div
                className="atext atext-en"
                dangerouslySetInnerHTML={{ __html: sanitizeHtml(q.exp.en) }}
              />
            )}
            {tipText && <div className="atip">{tipText}</div>}
          </div>
        )}
      </div>

      <div className="study-actions">
        <span className="study-hint">{c.keys}</span>
        {picked && (
          <button type="button" className="btn btn-primary" onClick={onNext} autoFocus>
            {c.next} →
          </button>
        )}
      </div>
    </div>
  );
}

function Earned({
  xp,
  stars,
  level,
  c
}: {
  xp: number;
  stars: number;
  level: { level: number; title: string } | null;
  c: (typeof COPY)[UiLang];
}) {
  if (xp <= 0 && stars <= 0) return null;
  return (
    <div role="status" className="study-verdict">
      {xp > 0 && <span>+{xp} XP </span>}
      {stars > 0 && <span>· ⭐ {c.stars(stars)}</span>}
      {level && <p>🎉 {c.levelUp(level.level, level.title)}</p>}
    </div>
  );
}

function Summary({
  session,
  byId,
  lang,
  c
}: {
  session: Session;
  byId: Map<string, Question>;
  lang: UiLang;
  c: (typeof COPY)[UiLang];
}) {
  const results = Object.entries(session.first);
  const missed = results.filter(([, ok]) => !ok).map(([id]) => id);

  return (
    <>
      <h2>{c.done}</h2>
      <div className="sim-result-score">
        {results.length - missed.length}/{results.length}
      </div>
      <p className="sim-result-msg">{c.firstTry}</p>
      {missed.length > 0 && (
        <>
          <h3>{c.review}</h3>
          <ul className="study-missed">
            {missed.map((id) => (
              <li key={id}>{tx(byId.get(id)?.q, lang)}</li>
            ))}
          </ul>
          <p className="sim-result-msg">{c.spaced}</p>
        </>
      )}
    </>
  );
}
