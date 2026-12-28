"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { CATEGORIES } from "@kanga/core";
import { useQuestions } from "@/hooks/useQuestions";
import { useGameProgress } from "@/hooks/useGameProgress";
import { useLang } from "@/contexts/LangContext";
import { DailyProgress } from "@/components/gamification/DailyProgress";
import { isoToday, xpToNextLevel } from "@/lib/gamification/progress";
import { tx, type UiLang } from "@/lib/i18n";
import { useStateCode } from "@/lib/stateSelection";
import { readStoredLicenceType, LICENCE_CHANGED_EVENT, type LicenceType } from "@/lib/licenceType";
import { safeParseJson } from "@/lib/safeParseJson";
import { SK } from "@/lib/storageKeys";
import { addDays, readDaily, readSrs } from "@/lib/study/srs";
import { PROGRESS_CHANGED_EVENT, readAnswered } from "@/lib/localProgress";
import {
  accuracy,
  badges,
  categoryScores,
  dailyMissions,
  mostMissed,
  type MissionId
} from "@/lib/study/insights";
import { BADGE_ICON, BADGE_NAME } from "@/lib/study/badgeCopy";

const COPY = {
  en: {
    title: "My performance",
    sub: "Built from your answers on this device.",
    toNext: (n: number) => `${n} XP to the next level`,
    missions: "Today's missions",
    mission: { answer: "Answer 10 questions", correct: "Get 8 right", fix: "Fix 3 past mistakes" },
    empty: "Answer a few questions and your analysis shows up here.",
    start: "Start a session",
    focus: (cat: string, pct: number) =>
      `Your weakest topic is ${cat}: ${pct}% right. Start there.`,
    strong: "No weak topic right now. Keep your reviews up to date.",
    week: (now: number, before: number | null) =>
      `Last 7 days: ${now}% right` + (before === null ? "" : ` (week before: ${before}%)`),
    activity: "Last 14 days",
    day: (n: number, ok: number) => `${n} answered, ${ok} right`,
    topics: "Accuracy by topic",
    drill: "Practise",
    missed: "What you miss most",
    times: (n: number) => `missed ${n}×`,
    badges: "Achievements"
  },
  pt: {
    title: "Meu desempenho",
    sub: "Montado a partir das suas respostas neste aparelho.",
    toNext: (n: number) => `Faltam ${n} XP para o próximo nível`,
    missions: "Missões de hoje",
    mission: {
      answer: "Responda 10 questões",
      correct: "Acerte 8",
      fix: "Corrija 3 erros antigos"
    },
    empty: "Responda algumas questões e sua análise aparece aqui.",
    start: "Começar uma sessão",
    focus: (cat: string, pct: number) =>
      `Seu tema mais fraco é ${cat}: ${pct}% de acerto. Comece por ele.`,
    strong: "Nenhum tema fraco agora. Mantenha as revisões em dia.",
    week: (now: number, before: number | null) =>
      `Últimos 7 dias: ${now}% de acerto` +
      (before === null ? "" : ` (semana anterior: ${before}%)`),
    activity: "Últimos 14 dias",
    day: (n: number, ok: number) => `${n} respondidas, ${ok} certas`,
    topics: "Acerto por tema",
    drill: "Treinar",
    missed: "O que você mais erra",
    times: (n: number) => `errou ${n}×`,
    badges: "Conquistas"
  },
  es: {
    title: "Mi rendimiento",
    sub: "Creado con tus respuestas en este dispositivo.",
    toNext: (n: number) => `Faltan ${n} XP para el siguiente nivel`,
    missions: "Misiones de hoy",
    mission: {
      answer: "Responde 10 preguntas",
      correct: "Acierta 8",
      fix: "Corrige 3 errores anteriores"
    },
    empty: "Responde algunas preguntas y tu análisis aparecerá aquí.",
    start: "Empezar una sesión",
    focus: (cat: string, pct: number) =>
      `Tu tema más débil es ${cat}: ${pct}% de aciertos. Empieza por ahí.`,
    strong: "Ningún tema débil ahora. Mantén los repasos al día.",
    week: (now: number, before: number | null) =>
      `Últimos 7 días: ${now}% de aciertos` +
      (before === null ? "" : ` (semana anterior: ${before}%)`),
    activity: "Últimos 14 días",
    day: (n: number, ok: number) => `${n} respondidas, ${ok} correctas`,
    topics: "Aciertos por tema",
    drill: "Practicar",
    missed: "Lo que más fallas",
    times: (n: number) => `fallada ${n}×`,
    badges: "Logros"
  }
} satisfies Record<UiLang, { mission: Record<MissionId, string>; [key: string]: unknown }>;

function readLocal() {
  return {
    srs: readSrs(),
    answered: readAnswered(),
    daily: readDaily(),
    mocks: safeParseJson<Array<{ score: number; total: number }>>(
      localStorage.getItem(SK.mockHistory),
      []
    )
  };
}

export function StatsClient() {
  const { questions, loading } = useQuestions();
  const state = useStateCode();
  const { uiLang: lang } = useLang();
  const { progress } = useGameProgress();
  const c = COPY[lang];

  const [local, setLocal] = useState<ReturnType<typeof readLocal> | null>(null);
  const [licenceType, setLicenceType] = useState<LicenceType>("car");

  useEffect(() => {
    const load = () => {
      setLocal(readLocal());
      setLicenceType(readStoredLicenceType());
    };
    load();
    const events = [LICENCE_CHANGED_EVENT, PROGRESS_CHANGED_EVENT];
    events.forEach((name) => window.addEventListener(name, load));
    return () => events.forEach((name) => window.removeEventListener(name, load));
  }, []);

  if (loading || !local) {
    return (
      <div className="page-loading">
        <div className="spinner" />
      </div>
    );
  }

  const { srs, answered, daily, mocks } = local;
  const bank = questions.filter(
    (q) =>
      q.states.includes(state) &&
      (q.licenceType === "motorcycle") === (licenceType === "motorcycle")
  );
  const today = isoToday();
  const scores = categoryScores(bank, answered);
  const missed = mostMissed(bank, srs, answered);
  const weakest = scores.find((x) => x.total >= 3 && x.pct < 80);
  const label = (cat: string) => CATEGORIES.find((x) => x.key === cat)?.label[lang] ?? cat;
  const thisWeek = accuracy(daily, today);
  const days = Array.from({ length: 14 }, (_, i) => addDays(today, i - 13));
  const busiest = Math.max(1, ...days.map((d) => daily[d]?.n ?? 0));
  const toNext = xpToNextLevel(progress.totalXp);

  return (
    <main className="app-page">
      <div className="container section-pad study-page stats" style={{ maxWidth: 720 }}>
        <div>
          <h1 className="page-title">{c.title}</h1>
          <p className="page-sub">{c.sub}</p>
        </div>

        <div>
          <DailyProgress progress={progress} lang={lang} />
          {toNext > 0 && <p className="study-hint">{c.toNext(toNext)}</p>}
        </div>

        <section className="game-card">
          <h2>{c.missions}</h2>
          <ul className="stats-list">
            {dailyMissions(daily, today).map((m) => (
              <li key={m.id}>
                <span>
                  {m.value === m.target ? "✅" : "⬜"} {c.mission[m.id]}
                </span>
                <strong>
                  {m.value}/{m.target}
                </strong>
              </li>
            ))}
          </ul>
        </section>

        {scores.length === 0 ? (
          <section className="game-card">
            <p>{c.empty}</p>
            <Link href="/study" className="btn btn-primary">
              {c.start}
            </Link>
          </section>
        ) : (
          <>
            <Link href={weakest ? `/study?cat=${weakest.cat}` : "/study"} className="study-cta">
              <span>
                <strong>{weakest ? c.focus(label(weakest.cat), weakest.pct) : c.strong}</strong>
                {thisWeek !== null && (
                  <span>{c.week(thisWeek, accuracy(daily, addDays(today, -7)))}</span>
                )}
              </span>
              <span aria-hidden>→</span>
            </Link>

            <section className="game-card">
              <h2>{c.activity}</h2>
              <div className="stats-days">
                {days.map((d) => {
                  const { n, ok } = daily[d] ?? { n: 0, ok: 0 };
                  return (
                    <div
                      key={d}
                      title={`${d}: ${c.day(n, ok)}`}
                      aria-label={`${d}: ${c.day(n, ok)}`}
                      role="img"
                    >
                      <span style={{ height: `${(n / busiest) * 100}%` }}>
                        <span style={{ height: n ? `${(ok / n) * 100}%` : 0 }} />
                      </span>
                    </div>
                  );
                })}
              </div>
            </section>

            <section className="game-card">
              <h2>{c.topics}</h2>
              <ul className="stats-list">
                {scores.map((x) => (
                  <li key={x.cat} className="stats-topic">
                    <span>
                      {label(x.cat)}{" "}
                      <small>
                        {x.correct}/{x.total}
                      </small>
                    </span>
                    <Link href={`/study?cat=${x.cat}`}>{c.drill}</Link>
                    <strong>{x.pct}%</strong>
                    <div className="pbar-track">
                      <div className="pbar-fill" style={{ width: `${x.pct}%` }} />
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          </>
        )}

        {missed.length > 0 && (
          <section className="game-card">
            <h2>{c.missed}</h2>
            <ul className="stats-missed">
              {missed.map(({ q, misses }) => (
                <li key={q.id}>
                  <p>{tx(q.q, lang)}</p>
                  <p className="stats-answer">✓ {tx(q.opts.find((o) => o.ok)?.t, lang)}</p>
                  <small>
                    {label(q.cat)} · {c.times(misses)}
                  </small>
                </li>
              ))}
            </ul>
          </section>
        )}

        <section className="game-card">
          <h2>{c.badges}</h2>
          <ul className="stats-badges">
            {badges({ srs, answered, progress, mocks }).map((b) => (
              <li key={b.id} data-done={b.value === b.target ? "1" : undefined}>
                <span aria-hidden>{BADGE_ICON[b.id]}</span>
                <strong>{BADGE_NAME[lang][b.id]}</strong>
                <small>
                  {b.value}/{b.target}
                </small>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </main>
  );
}
