"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { CATEGORIES } from "@kanga/core";
import { useQuestions } from "@/hooks/useQuestions";
import { useGameProgress } from "@/hooks/useGameProgress";
import { useLang } from "@/contexts/LangContext";
import { DailyProgress } from "@/components/gamification/DailyProgress";
import { xpToNextLevel } from "@/lib/gamification/progress";
import type { UiLang } from "@/lib/i18n";
import { useStateCode } from "@/lib/stateSelection";
import { readStoredLicenceType, LICENCE_CHANGED_EVENT, type LicenceType } from "@/lib/licenceType";
import { PROGRESS_CHANGED_EVENT, readAnswered } from "@/lib/localProgress";
import { LEARN_TOPICS } from "@/lib/learnTopics";
import { readSrs, type AnsweredMap, type SrsMap } from "@/lib/study/srs";
import { nextStop, trail } from "@/lib/study/insights";
import { learnerPool } from "@/lib/study/pool";

const COPY = {
  en: {
    title: "Learning trail",
    sub: "Learn a topic, earn up to three stars, move on.",
    stars: "stars",
    here: "Start here",
    learned: (n: number, goal: number) => `${n} of ${goal} to the next star`,
    mastered: "Topic mastered",
    lesson: "Read the lesson",
    toNext: (n: number) => `${n} XP to the next level`,
    stats: "See my performance"
  },
  pt: {
    title: "Trilha de aprendizado",
    sub: "Aprenda um tema, ganhe até três estrelas e siga em frente.",
    stars: "estrelas",
    here: "Comece aqui",
    learned: (n: number, goal: number) => `${n} de ${goal} para a próxima estrela`,
    mastered: "Tema dominado",
    lesson: "Ler a lição",
    toNext: (n: number) => `Faltam ${n} XP para o próximo nível`,
    stats: "Ver meu desempenho"
  },
  es: {
    title: "Ruta de aprendizaje",
    sub: "Aprende un tema, gana hasta tres estrellas y sigue.",
    stars: "estrellas",
    here: "Empieza aquí",
    learned: (n: number, goal: number) => `${n} de ${goal} para la siguiente estrella`,
    mastered: "Tema dominado",
    lesson: "Leer la lección",
    toNext: (n: number) => `Faltan ${n} XP para el siguiente nivel`,
    stats: "Ver mi rendimiento"
  }
} satisfies Record<UiLang, unknown>;

export function TrailClient() {
  const { questions, loading } = useQuestions();
  const state = useStateCode();
  const { uiLang: lang } = useLang();
  const { progress } = useGameProgress();
  const c = COPY[lang];

  const [local, setLocal] = useState<{
    srs: SrsMap;
    answered: AnsweredMap;
    licenceType: LicenceType;
  } | null>(null);

  useEffect(() => {
    const load = () =>
      setLocal({ srs: readSrs(), answered: readAnswered(), licenceType: readStoredLicenceType() });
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

  const stops = trail(learnerPool(questions, state, local.licenceType), local.srs, local.answered);
  const next = nextStop(stops);
  const toNext = xpToNextLevel(progress.totalXp);

  return (
    <main className="app-page">
      <div className="container section-pad study-page" style={{ maxWidth: 560 }}>
        <h1 className="page-title">{c.title}</h1>
        <p className="page-sub">{c.sub}</p>

        <DailyProgress progress={progress} lang={lang} />
        <p className="study-top" style={{ marginTop: 12 }}>
          <span>
            ⭐ {stops.reduce((n, s) => n + s.stars, 0)}/{stops.length * 3} {c.stars}
          </span>
          {toNext > 0 && <span>{c.toNext(toNext)}</span>}
        </p>

        <ol className="trail">
          {stops.map((stop) => {
            const category = CATEGORIES.find((x) => x.key === stop.cat)!;
            const lesson = LEARN_TOPICS.find(
              (t) =>
                t.practiceCategory === stop.cat &&
                (!t.states || (t.states as string[]).includes(state))
            );
            return (
              <li
                key={stop.cat}
                className={`trail-stop${stop === next ? " next" : ""}${stop.stars === 3 ? " done" : ""}`}
              >
                {stop === next && <span className="trail-flag">{c.here}</span>}
                <Link href={`/study?cat=${encodeURIComponent(stop.cat)}`}>
                  <span className="trail-node" aria-hidden>
                    {category.icon}
                  </span>
                  <strong>{category.label[lang]}</strong>
                  <span aria-label={`${stop.stars}/3 ${c.stars}`}>
                    {"★".repeat(stop.stars)}
                    <span className="trail-dim">{"★".repeat(3 - stop.stars)}</span>
                  </span>
                  <small>
                    {stop.stars === 3 ? c.mastered : c.learned(stop.learned, stop.goal)}
                  </small>
                </Link>
                {lesson && (
                  <Link href={`/learn/${lesson.slug}`} className="trail-lesson">
                    📖 {c.lesson}
                  </Link>
                )}
              </li>
            );
          })}
        </ol>

        <Link href="/study/stats" className="btn-outline">
          {c.stats}
        </Link>
      </div>
    </main>
  );
}
