import { NextRequest } from "next/server";
import { expect, it, vi } from "vitest";
import { createRouteHandlerClient } from "./routeClient";

vi.mock("./env", () => ({
  requireSupabaseEnv: () => ({ url: "https://x.supabase.co", anonKey: "anon" })
}));

// Route handlers copy these headers onto their response; Next throws if the
// middleware marker comes along.
it("returns a cookie response that is safe to reuse in a route handler", () => {
  const { cookieResponse } = createRouteHandlerClient(new NextRequest("http://localhost/api"));
  expect(cookieResponse.headers.has("x-middleware-next")).toBe(false);
});
