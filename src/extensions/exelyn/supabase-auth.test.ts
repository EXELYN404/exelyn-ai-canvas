import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("./config", () => ({
  EXELYN_SUPABASE_URL: "https://project.supabase.co",
  EXELYN_SUPABASE_ANON_KEY: "anon-key",
  EXELYN_BACKEND_URL: "",
  EXELYN_SESSION_API_KEY: "",
  isSupabaseConfigured: true,
}));

import {
  describeAuthError,
  getSession,
  onSessionChange,
  signInWithPassword,
  signOut,
  signUpWithPassword,
} from "./supabase-auth";

const user = {
  id: "user-1",
  email: "ada@example.com",
  user_metadata: { full_name: "Ada Lovelace" },
};

const sessionPayload = {
  access_token: "access-1",
  refresh_token: "refresh-1",
  expires_in: 3600,
  user,
};

function jsonResponse(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  } as Response;
}

describe("describeAuthError", () => {
  it("maps Supabase wording to an actionable sentence", () => {
    expect(describeAuthError("Invalid login credentials")).toBe(
      "Email atau password salah.",
    );
    expect(describeAuthError("User already registered")).toBe(
      "Email ini sudah terdaftar. Silakan masuk.",
    );
    expect(
      describeAuthError("Unsupported provider: provider is not enabled"),
    ).toContain("GitHub belum diaktifkan");
  });

  it("passes an unknown message through instead of hiding it", () => {
    expect(describeAuthError("Something new happened")).toBe(
      "Something new happened",
    );
    expect(describeAuthError(null)).toBe("Login gagal. Coba lagi.");
  });
});

describe("email/password auth", () => {
  beforeEach(async () => {
    vi.stubGlobal("fetch", vi.fn());
    window.localStorage.clear();
    await signOut();
    // signOut also clears the stored GitHub session; those calls are not part
    // of the flow each test asserts on.
    vi.mocked(fetch).mockClear();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    window.localStorage.clear();
  });

  it("signs in with the password grant and persists the session", async () => {
    vi.mocked(fetch).mockResolvedValueOnce(jsonResponse(sessionPayload));
    const listener = vi.fn();
    const unsubscribe = onSessionChange(listener);

    const session = await signInWithPassword("ada@example.com", "secret123");

    expect(fetch).toHaveBeenCalledWith(
      "https://project.supabase.co/auth/v1/token?grant_type=password",
      expect.objectContaining({
        method: "POST",
        headers: expect.objectContaining({ apikey: "anon-key" }),
        body: JSON.stringify({
          email: "ada@example.com",
          password: "secret123",
        }),
      }),
    );
    expect(session.user.name).toBe("Ada Lovelace");
    expect(getSession()?.accessToken).toBe("access-1");
    expect(listener).toHaveBeenCalledWith(
      expect.objectContaining({ accessToken: "access-1" }),
    );

    unsubscribe();
  });

  it("throws the mapped error for bad credentials", async () => {
    vi.mocked(fetch).mockResolvedValueOnce(
      jsonResponse({ msg: "Invalid login credentials" }, 400),
    );

    await expect(
      signInWithPassword("ada@example.com", "wrong"),
    ).rejects.toThrow("Email atau password salah.");
    expect(getSession()).toBeNull();
  });

  it("creates an account and keeps the session Supabase returns", async () => {
    vi.mocked(fetch).mockResolvedValueOnce(jsonResponse(sessionPayload, 201));

    const session = await signUpWithPassword(
      "ada@example.com",
      "secret123",
      "Ada Lovelace",
    );

    expect(fetch).toHaveBeenCalledWith(
      "https://project.supabase.co/auth/v1/signup",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({
          email: "ada@example.com",
          password: "secret123",
          data: { full_name: "Ada Lovelace" },
        }),
      }),
    );
    expect(session?.accessToken).toBe("access-1");
    expect(getSession()?.user.email).toBe("ada@example.com");
  });

  it("falls back to a password sign-in when signup returns no session", async () => {
    vi.mocked(fetch)
      .mockResolvedValueOnce(jsonResponse({ user }, 201))
      .mockResolvedValueOnce(jsonResponse(sessionPayload));

    const session = await signUpWithPassword("ada@example.com", "secret123");

    expect(vi.mocked(fetch)).toHaveBeenCalledTimes(2);
    expect(session?.accessToken).toBe("access-1");
  });
});
