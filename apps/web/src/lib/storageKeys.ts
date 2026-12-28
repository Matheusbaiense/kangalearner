export const SK = {
  answered: "kl-answered",
  saved: "kl-saved",
  // caixas de revisão espaçada (lib/study/srs.ts)
  srs: "kl-srs",
  // atividade por dia (missões e evolução em /study/stats)
  daily: "kl-daily",
  // saves/unsaves ainda não confirmados pelo servidor
  savedPending: "kl-saved-pending",
  // id do usuário dono do progresso local (ausente = visitante)
  progressOwner: "kl-progress-owner",
  gameProgress: "kl-game-progress-v1",
  stateV2: "kl-state-v2",
  lang: "kl-lang",
  stateLegacy: "kl-state",
  theme: "kl-theme",
  licenceType: "kl-licence-type",
  // histórico local de simulados (guest) — alimenta o readiness do /today
  mockHistory: "kl-mock-history",
  // id aleatório e anônimo dos eventos de uso (sem relação com a conta)
  anonId: "kl-anon-id",
  // prefixo: último dia em que cada evento diário foi enviado
  usageSent: "kl-usage-sent",
  // chave do site estático (usado apenas em migrateLocalAttempts)
  legacyByState: "kl-answered-by-state-v2"
} as const;
