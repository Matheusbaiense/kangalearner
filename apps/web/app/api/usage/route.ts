import { type NextRequest } from "next/server";
import { apiError, apiOk } from "@/lib/api/envelope";
import { log, logContext } from "@/lib/log";
import { productEventSchema, shouldIgnoreRequest } from "@/lib/productEvents";
import { rateLimit } from "@/lib/rateLimit";
import { getClientIp } from "@/lib/requestClientIp";
import { supabaseAdmin } from "@/lib/supabase/admin";

const AUTH_COOKIE_RE = /^sb-.+-auth-token(\.\d+)?$/;

/** POST /api/usage, one anonymous funnel event. The IP is only a rate-limit key. */
export async function POST(request: NextRequest) {
  if (shouldIgnoreRequest(request.headers)) return apiOk();

  if (!(await rateLimit(`usage:ip:${getClientIp(request)}`, 60, 60_000))) {
    return apiError("too_many_requests", 429);
  }

  const parsed = productEventSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return apiError("invalid_payload", 400);

  // Local and preview builds can share the production database.
  if (process.env.VERCEL_ENV !== "production") return apiOk();

  const { error } = await supabaseAdmin.from("product_events").insert({
    ...parsed.data,
    // ponytail: cookie presence, not a verified session. It only splits guest/member counts.
    signed_in: request.cookies.getAll().some((c) => AUTH_COOKIE_RE.test(c.name))
  });

  if (error) {
    log("error", "usage.insert_failed", {
      ...logContext(request, { action: "insert" }),
      code: error.code
    });
    return apiError("db_error", 500);
  }
  return apiOk();
}
