import type { UiLang } from "@/lib/i18n";
import type { BadgeId } from "@/lib/study/insights";

export const BADGE_ICON: Record<BadgeId, string> = {
  first: "🚦",
  seen50: "🚗",
  seen200: "🛣️",
  streak3: "🔥",
  streak7: "🏆",
  fixer: "🔧",
  memory: "🧠",
  mock: "🎓"
};

export const BADGE_NAME: Record<UiLang, Record<BadgeId, string>> = {
  en: {
    first: "First answer",
    seen50: "50 questions seen",
    seen200: "200 questions seen",
    streak3: "3-day streak",
    streak7: "7-day streak",
    fixer: "Fix 10 mistakes",
    memory: "25 memorised",
    mock: "Pass a mock test"
  },
  pt: {
    first: "Primeira resposta",
    seen50: "50 questões vistas",
    seen200: "200 questões vistas",
    streak3: "3 dias seguidos",
    streak7: "7 dias seguidos",
    fixer: "Corrija 10 erros",
    memory: "25 memorizadas",
    mock: "Passe num simulado"
  },
  es: {
    first: "Primera respuesta",
    seen50: "50 preguntas vistas",
    seen200: "200 preguntas vistas",
    streak3: "3 días seguidos",
    streak7: "7 días seguidos",
    fixer: "Corrige 10 errores",
    memory: "25 memorizadas",
    mock: "Aprueba un simulacro"
  }
};
