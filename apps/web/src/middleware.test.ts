import { describe, expect, test } from "vitest";
import { config } from "../middleware";

const matcher = new RegExp(`^${config.matcher[0]}$`);

describe("middleware matcher", () => {
  test.each([
    "/icons/signs/stop.png",
    "/data/questions-WA.json",
    "/images/a.jpg",
    "/brand/logo.png",
    "/_next/static/a.js"
  ])("ignora o arquivo estático %s", (path) => {
    expect(matcher.test(path)).toBe(false);
  });

  test.each([
    "/",
    "/practice",
    "/dashboard",
    "/account",
    "/admin",
    "/api/progress",
    "/data-policy",
    "/brands"
  ])("roda na rota %s", (path) => {
    expect(matcher.test(path)).toBe(true);
  });
});
