import { type NextRequest } from "next/server";
import { apiError, apiOk } from "@/lib/api/envelope";
import { isMissingMigration } from "@/lib/adminUsage";
import { log, logContext } from "@/lib/log";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { assertAdminRole } from "@/lib/auth/assertAdminRole";
import { evaluateAdminRolePatch, PROFILE_ROLES } from "@/lib/auth/adminRolePatch";
import { rateLimit } from "@/lib/rateLimit";
import { z } from "zod";

const adminUsersQuerySchema = z.object({
  page: z.coerce.number().int().min(0).default(0),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  search: z.string().max(100).optional(),
  role: z.enum(PROFILE_ROLES).optional()
});

const patchUserSchema = z.object({
  userId: z.string().uuid(),
  role: z.enum(PROFILE_ROLES)
});

/** GET /api/admin/users?page=0&limit=50&search=&role= */
export async function GET(req: NextRequest) {
  const uid = await assertAdminRole();
  if (!uid) return apiError("forbidden", 403);

  if (!(await rateLimit(`admin:users:get:${uid}`, 30, 60_000))) {
    return apiError("too_many_requests", 429);
  }

  const { searchParams } = new URL(req.url);
  const parsed = adminUsersQuerySchema.safeParse({
    page: searchParams.get("page") ?? undefined,
    limit: searchParams.get("limit") ?? undefined,
    search: searchParams.get("search") ?? undefined,
    role: searchParams.get("role") || undefined
  });

  if (!parsed.success) {
    return apiError("invalid_query", 400);
  }

  const { page, limit, search, role } = parsed.data;

  let query = supabaseAdmin
    .from("profiles")
    .select(
      "id, role, display_name, country, preferred_state, lang, created_at, updated_at, email, last_sign_in_at",
      { count: "exact" }
    )
    .order("created_at", { ascending: false })
    .range(page * limit, (page + 1) * limit - 1);

  if (role) query = query.eq("role", role);
  if (search) query = query.ilike("display_name", `%${search}%`);

  const { data, count, error } = await query;
  if (error) {
    log("error", "admin.users.get_failed", {
      ...logContext(req, { userId: uid, action: "list" }),
      code: error.code
    });
    return apiError("internal_error", 500);
  }

  const { data: activity, error: activityError } = await supabaseAdmin.rpc(
    "get_admin_user_activity",
    { p_user_ids: (data ?? []).map((profile) => profile.id) }
  );
  if (activityError && !isMissingMigration(activityError)) {
    log("error", "admin.users.activity_failed", {
      ...logContext(req, { userId: uid, action: "activity" }),
      code: activityError.code
    });
  }
  const activityById = new Map((activity ?? []).map((row) => [row.user_id, row]));

  const enriched = (data ?? []).map((profile) => ({
    ...profile,
    // null = unknown (migration 038 not applied), shown as a dash instead of 0
    mocks: activityById.get(profile.id)?.mocks ?? null,
    answers: activityById.get(profile.id)?.answers ?? null,
    last_activity: activityById.get(profile.id)?.last_activity ?? null,
    email: profile.email ?? "(no email)",
    last_sign_in: profile.last_sign_in_at ?? null
  }));

  return apiOk({ users: enriched, total: count ?? 0, page, limit });
}

/** PATCH /api/admin/users, update a user's role */
export async function PATCH(req: NextRequest) {
  const uid = await assertAdminRole();
  if (!uid) return apiError("forbidden", 403);

  if (!(await rateLimit(`admin:users:patch:${uid}`, 10, 60_000))) {
    return apiError("too_many_requests", 429);
  }

  let body;
  try {
    body = await req.json();
  } catch {
    return apiError("invalid_json", 400);
  }

  const parseResult = patchUserSchema.safeParse(body);
  if (!parseResult.success) {
    return apiError("invalid_payload", 400);
  }

  const { userId, role } = parseResult.data;

  const [{ data: callerProfile }, { data: targetProfile }] = await Promise.all([
    supabaseAdmin.from("profiles").select("role").eq("id", uid).single(),
    supabaseAdmin.from("profiles").select("role").eq("id", userId).single()
  ]);

  const decision = evaluateAdminRolePatch({
    callerRole: callerProfile?.role,
    targetRole: targetProfile?.role,
    nextRole: role
  });
  if (!decision.ok) {
    return apiError(decision.code, 403);
  }

  const { error } = await supabaseAdmin.from("profiles").update({ role }).eq("id", userId);

  if (error) {
    log("error", "admin.users.patch_failed", {
      ...logContext(req, { userId: uid, action: "patch" }),
      code: error.code
    });
    return apiError("internal_error", 500);
  }
  return apiOk();
}
