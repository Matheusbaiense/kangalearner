import type { Question } from "@kanga/core";
import { t, tx, type UiLang } from "@/lib/i18n";

/**
 * Identifies the image without describing it: the captions (and any real
 * description) often state the answer, e.g. "Vehicle Y must give way".
 */
export function questionImageAlt(q: Pick<Question, "cat" | "q">, lang: UiLang): string {
  const isSign = q.cat === "Road Signs" || /\bth(is|ese)( \w+)? signs?\b/i.test(q.q.en);
  return isSign ? t[lang].altRoadSign : t[lang].altRoadSituation;
}

/** Screen reader text for an answered question. */
export function answerFeedback(q: Pick<Question, "opts">, chosen: string, lang: UiLang): string {
  const correct = q.opts.find((o) => o.ok);
  if (!correct) return "";
  const s = t[lang];
  const result = chosen === correct.l ? s.feedbackCorrect : s.feedbackIncorrect;
  return `${result} ${s.answer}: ${correct.l}, ${tx(correct.t, lang)}`;
}
