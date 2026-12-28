import { describe, expect, it, vi } from "vitest";
import { WWW_REDIRECT_SCRIPT } from "./wwwRedirect";

function run({
  hostname = "www.kangalearner.com.au",
  local = 0,
  session = 0,
  cookie = ""
}: { hostname?: string; local?: number; session?: number; cookie?: string } = {}) {
  const replace = vi.fn();
  const location = {
    hostname,
    pathname: "/practice",
    search: "?mode=wrong&cat=a%20b",
    hash: "#q1",
    replace
  };
  new Function("location", "localStorage", "sessionStorage", "document", WWW_REDIRECT_SCRIPT)(
    location,
    { length: local },
    { length: session },
    { cookie }
  );
  return replace;
}

describe("WWW_REDIRECT_SCRIPT", () => {
  it("moves a fresh www visitor to the apex with path, query and hash", () => {
    expect(run({ cookie: "other=1; not-sb-x=2" })).toHaveBeenCalledExactlyOnceWith(
      "https://kangalearner.com.au/practice?mode=wrong&cat=a%20b#q1"
    );
  });

  it.each([
    ["the apex", { hostname: "kangalearner.com.au" }],
    ["a preview", { hostname: "kangalearner-web.vercel.app" }],
    ["local progress", { local: 1 }],
    ["a running mock test", { session: 1 }],
    ["a session", { cookie: "a=1; sb-ref-auth-token.0=x" }],
    ["a sign-in in progress", { cookie: "sb-ref-auth-token-code-verifier=x" }]
  ])("does nothing on/with %s", (_name, opts) => {
    expect(run(opts)).not.toHaveBeenCalled();
  });
});
