import type { Question } from "@kanga/core";
import type { LicenceType } from "@/lib/licenceType";

/** The questions that count for this learner: their state and licence. */
export function learnerPool(
  questions: Question[],
  state: string,
  licenceType: LicenceType
): Question[] {
  return questions.filter(
    (q) =>
      (q.states as string[]).includes(state) &&
      (q.licenceType === "motorcycle") === (licenceType === "motorcycle")
  );
}
