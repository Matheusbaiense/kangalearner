import { getStateProfile } from "./data/stateProfiles";

export interface MockFormat {
  questions: number;
  minCorrect: number;
}

/**
 * Motorcycle mocks keep the generic 30 questions / 80% format in every state.
 * Literals on purpose: importing WA_* from ./index is a cycle, undefined at init.
 */
export const DEFAULT_MOCK_FORMAT: MockFormat = { questions: 30, minCorrect: 24 };

/** Mock test format: the state's official one for car, the generic one for motorcycle. */
export function getMockFormat(
  state: string | null | undefined,
  licenceType: "car" | "motorcycle" = "car"
): MockFormat {
  if (licenceType === "motorcycle") return DEFAULT_MOCK_FORMAT;
  const { totalQuestions, minCorrect } = getStateProfile(state);
  return { questions: totalQuestions, minCorrect };
}

/**
 * Correct answers needed in a mock of `total` questions, scaling the official pass
 * mark when the mock has another length (older 30-question mocks, small banks).
 * ponytail: overall mark only, section minimums are not simulated; do it once
 * questions are tagged with their official section.
 */
export function mockMinCorrect(format: MockFormat, total: number): number {
  return Math.ceil((format.minCorrect * total) / format.questions);
}
