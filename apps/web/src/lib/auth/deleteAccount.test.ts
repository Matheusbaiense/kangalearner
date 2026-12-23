import { describe, expect, it, vi } from "vitest";
import {
  deleteAccountWithReauth,
  performAccountDelete,
  type AccountDeleteStore,
  sessionSignInTime
} from "./deleteAccount";

function memoryStore(initial?: { deletedAt?: string | null }): AccountDeleteStore & {
  authDeleted: string[];
} {
  const authDeleted: string[] = [];
  let deletedAt = initial?.deletedAt ?? null;
  const store: AccountDeleteStore & { authDeleted: string[] } = {
    authDeleted,
    fetchProfile: async () => ({
      data: {
        display_name: "Ada",
        name: "Ada",
        avatar_url: null,
        deleted_at: deletedAt
      },
      error: null
    }),
    softDelete: async () => {
      deletedAt = "2026-08-17T00:00:00.000Z";
      return { error: null };
    },
    deleteAuthUser: async (userId) => {
      authDeleted.push(userId);
      return { error: null };
    },
    rollback: async () => {
      deletedAt = null;
      return { error: null };
    },
    listAvatarFiles: async () => ({ data: [], error: null }),
    removeAvatarPaths: async () => ({ error: null })
  };
  return store;
}

const passwordUser = {
  userId: "user-1",
  email: "ada@example.com",
  captchaToken: "tok",
  identities: [{ provider: "email" }, { provider: "google" }],
  sessionSignedInAt: new Date().toISOString(),
  confirmation: "DELETE",
  hasPassword: async (): Promise<boolean | null> => true
};

describe("deleteAccountWithReauth for OAuth-only users", () => {
  const googleUser = {
    ...passwordUser,
    identities: [{ provider: "google" }],
    hasPassword: async (): Promise<boolean | null> => false,
    password: null,
    signInWithPassword: async () => ({ error: { message: "invalid" } })
  };
  const stale = new Date(Date.now() - 11 * 60_000).toISOString();

  it("deletes after a recent sign-in and typed confirmation", async () => {
    const store = memoryStore();
    const result = await deleteAccountWithReauth({ ...googleUser, store });
    expect(result).toEqual({ ok: true });
    expect(store.authDeleted).toEqual(["user-1"]);
  });

  it.each([
    ["stale sign-in", { sessionSignedInAt: stale }, "recent_login_required"],
    ["unknown sign-in", { sessionSignedInAt: null }, "recent_login_required"],
    ["no confirmation", { confirmation: undefined }, "confirmation_required"],
    ["password without email identity", { hasPassword: async () => true }, "reauth_required"],
    ["failed password lookup", { hasPassword: async () => null }, "delete_failed"],
    ["email identity", { identities: passwordUser.identities }, "reauth_required"],
    ["unknown identities", { identities: undefined }, "reauth_required"],
    ["empty identities", { identities: [] }, "reauth_required"]
  ])("refuses: %s", async (_name, override, code) => {
    const store = memoryStore();
    const result = await deleteAccountWithReauth({ ...googleUser, ...override, store });
    expect(result).toEqual({ ok: false, code });
    expect(store.authDeleted).toEqual([]);
  });
});

describe("deleteAccountWithReauth", () => {
  it("returns reauth_required and does not delete the user without a password", async () => {
    const store = memoryStore();
    const signIn = vi.fn();
    const result = await deleteAccountWithReauth({
      ...passwordUser,
      password: null,
      signInWithPassword: signIn,
      store
    });
    expect(result).toEqual({ ok: false, code: "reauth_required" });
    expect(signIn).not.toHaveBeenCalled();
    expect(store.authDeleted).toEqual([]);
  });

  it("returns reauth_required when the password is wrong", async () => {
    const store = memoryStore();
    const result = await deleteAccountWithReauth({
      ...passwordUser,
      password: "nope",
      signInWithPassword: async () => ({ error: { message: "invalid" } }),
      store
    });
    expect(result).toEqual({ ok: false, code: "reauth_required" });
    expect(store.authDeleted).toEqual([]);
  });

  it("deletes the auth user after a successful password reauth", async () => {
    const store = memoryStore();
    const result = await deleteAccountWithReauth({
      ...passwordUser,
      password: "correct-horse",
      signInWithPassword: async () => ({ error: null }),
      store
    });
    expect(result).toEqual({ ok: true });
    expect(store.authDeleted).toEqual(["user-1"]);
  });

  it("rolls back the profile when auth delete fails", async () => {
    const store = memoryStore();
    store.deleteAuthUser = async () => ({ error: { message: "gotrue down" } });
    const rolledBack: string[] = [];
    store.rollback = async (userId) => {
      rolledBack.push(userId);
      return { error: null };
    };
    const result = await performAccountDelete("user-1", store);
    expect(result).toEqual({ ok: false, code: "auth_delete_failed" });
    expect(rolledBack).toEqual(["user-1"]);
    expect(store.authDeleted).toEqual([]);
  });

  it("returns already_deleted without touching auth", async () => {
    const store = memoryStore({ deletedAt: "2026-01-01T00:00:00.000Z" });
    const result = await performAccountDelete("user-1", store);
    expect(result).toEqual({ ok: false, code: "already_deleted" });
    expect(store.authDeleted).toEqual([]);
  });
});

describe("sessionSignInTime", () => {
  it("uses the newest amr timestamp and fails closed without one", () => {
    expect(sessionSignInTime([{ timestamp: 10 }, { timestamp: 20 }])).toBe(
      new Date(20_000).toISOString()
    );
    expect(sessionSignInTime(undefined)).toBeNull();
    expect(sessionSignInTime(["pwd"])).toBeNull();
  });
});
