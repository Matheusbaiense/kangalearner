import { verifyCurrentPassword, type PasswordSignIn, type ReauthFailure } from "./passwordReauth";

/** Typed by OAuth-only users in place of a password. Same word in every language. */
export const DELETE_CONFIRMATION = "DELETE";
const RECENT_SIGN_IN_MS = 10 * 60_000;

type Identities = Array<{ provider: string }> | null | undefined;

/** False when identities are unknown, so callers fall back to asking for a password. */
export function isOauthOnly(identities: Identities): boolean {
  return !!identities?.length && identities.every((i) => i.provider !== "email");
}

/**
 * When THIS session signed in, from the verified token's `amr` claim.
 * Not `user.last_sign_in_at` (any device) nor `iat` (moves on refresh).
 */
export function sessionSignInTime(amr: unknown): string | null {
  if (!Array.isArray(amr)) return null;
  const seconds = amr
    .map((entry) => (entry as { timestamp?: unknown } | null)?.timestamp)
    .filter((t): t is number => Number.isFinite(t));
  return seconds.length ? new Date(Math.max(...seconds) * 1000).toISOString() : null;
}

export type ProfileSnapshot = {
  display_name: string | null;
  name: string | null;
  avatar_url: string | null;
  deleted_at: string | null;
};

export type AccountDeleteStore = {
  fetchProfile(
    userId: string
  ): Promise<{ data: ProfileSnapshot | null; error: { code: string } | null }>;
  softDelete(userId: string): Promise<{ error: { code: string } | null }>;
  deleteAuthUser(userId: string): Promise<{ error: unknown }>;
  rollback(
    userId: string,
    snapshot: Pick<ProfileSnapshot, "display_name" | "name" | "avatar_url">
  ): Promise<{ error: { code: string } | null }>;
  listAvatarFiles(
    userId: string
  ): Promise<{ data: Array<{ name: string }> | null; error: unknown }>;
  removeAvatarPaths(paths: string[]): Promise<{ error: unknown }>;
};

export type DeleteAccountResult =
  | { ok: true }
  | {
      ok: false;
      code:
        | ReauthFailure["code"]
        | "confirmation_required"
        | "recent_login_required"
        | "delete_failed"
        | "already_deleted"
        | "auth_delete_failed";
    };

export async function performAccountDelete(
  userId: string,
  store: AccountDeleteStore
): Promise<DeleteAccountResult> {
  const { data: existingProfile, error: fetchError } = await store.fetchProfile(userId);
  if (fetchError) return { ok: false, code: "delete_failed" };
  if (existingProfile?.deleted_at) return { ok: false, code: "already_deleted" };

  const rollbackSnapshot = {
    display_name: existingProfile?.display_name ?? null,
    name: existingProfile?.name ?? null,
    avatar_url: existingProfile?.avatar_url ?? null
  };

  const { error: profileError } = await store.softDelete(userId);
  if (profileError) return { ok: false, code: "delete_failed" };

  const { error: authError } = await store.deleteAuthUser(userId);
  if (authError) {
    await store.rollback(userId, rollbackSnapshot);
    return { ok: false, code: "auth_delete_failed" };
  }

  const { data: avatarFiles, error: listError } = await store.listAvatarFiles(userId);
  if (!listError && avatarFiles && avatarFiles.length > 0) {
    await store.removeAvatarPaths(avatarFiles.map((file) => `${userId}/${file.name}`));
  }

  return { ok: true };
}

export async function deleteAccountWithReauth(input: {
  userId: string;
  email: string | null | undefined;
  password: string | null;
  captchaToken: string;
  identities: Identities;
  sessionSignedInAt: string | null | undefined;
  confirmation: unknown;
  /** Null when the lookup failed. */
  hasPassword: () => Promise<boolean | null>;
  signInWithPassword: PasswordSignIn;
  store: AccountDeleteStore;
}): Promise<DeleteAccountResult> {
  if (isOauthOnly(input.identities)) {
    // A password set through recovery may leave no `email` identity, so ask the DB too.
    const hasPassword = await input.hasPassword();
    if (hasPassword === null) return { ok: false, code: "delete_failed" };
    if (!hasPassword) {
      if (input.confirmation !== DELETE_CONFIRMATION) {
        return { ok: false, code: "confirmation_required" };
      }
      // An unparseable date gives NaN, which fails the comparison.
      const age = Date.now() - Date.parse(input.sessionSignedInAt ?? "");
      if (!(age < RECENT_SIGN_IN_MS)) return { ok: false, code: "recent_login_required" };
      return performAccountDelete(input.userId, input.store);
    }
  }

  const reauth = await verifyCurrentPassword({
    email: input.email,
    password: input.password,
    captchaToken: input.captchaToken,
    signInWithPassword: input.signInWithPassword
  });
  if (!reauth.ok) return reauth;
  return performAccountDelete(input.userId, input.store);
}
