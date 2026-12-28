import { describe, expect, it } from "vitest";
import { answerFeedback, questionImageAlt } from "./questionA11y";

const text = (en: string) => ({ en, pt: `${en} pt`, es: `${en} es` });
const opts = [
  { l: "A", t: text("Stop"), ok: false },
  { l: "B", t: text("Go"), ok: true }
];

describe("questionImageAlt", () => {
  it.each([
    ["Road Signs", "You must -", "Road sign shown in this question"],
    ["Give Way Rules", "What does this sign mean?", "Road sign shown in this question"],
    [
      "Give Way Rules",
      "Which vehicle must give way?",
      "Picture of the road situation in this question"
    ]
  ])("%s: %s", (cat, q, alt) => {
    expect(questionImageAlt({ cat, q: text(q) }, "en")).toBe(alt);
  });
});

describe("answerFeedback", () => {
  it("announces a correct answer", () => {
    expect(answerFeedback({ opts }, "B", "en")).toBe("Correct. Answer: B, Go");
  });

  it("announces a wrong answer with the right option, in the UI language", () => {
    expect(answerFeedback({ opts }, "A", "pt")).toBe("Incorreto. Resposta: B, Go pt");
  });
});
