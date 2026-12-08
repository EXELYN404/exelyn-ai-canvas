import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import {
  ArrowLeft,
  ArrowRight,
  Eye,
  EyeOff,
  LoaderCircle,
  ShieldCheck,
} from "lucide-react";
import { describeAuthError, signInWithGitHub } from "../supabase-auth";
import { useExelynSession } from "../ExelynSessionProvider";
import { buildAgentCanvasPath } from "#/utils/base-path";
import { isExelynAppShell, withExelynAppShell } from "../app-shell";
import Threads from "./Threads";
import { GithubIcon } from "./GithubIcon";
import "./landing.css";

type AuthMode = "login" | "register";
type BusyState = "password" | "github" | null;

export function AuthView({ mode }: { mode: AuthMode }) {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { session, ready, configured, signInWithPassword, signUpWithPassword } =
    useExelynSession();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState<BusyState>(null);
  const [error, setError] = useState<string | null>(null);

  const isRegister = mode === "register";
  const isAppShell = isExelynAppShell(searchParams.toString());
  const next = (() => {
    const raw = searchParams.get("next");
    if (!raw || !raw.startsWith("/") || raw.startsWith("//")) {
      return "/conversations";
    }
    if (raw === "/" || raw === "/login" || raw === "/register") {
      return "/conversations";
    }
    return raw;
  })();

  useEffect(() => {
    const queryError = searchParams.get("error");
    if (queryError) setError(describeAuthError(queryError));
    const hash = new URLSearchParams(window.location.hash.replace(/^#/, ""));
    const hashError = hash.get("error_description") ?? hash.get("error");
    if (hashError) setError(describeAuthError(hashError));
  }, [searchParams]);

  useEffect(() => {
    if (ready && session) navigate(next, { replace: true });
  }, [ready, session, next, navigate]);

  const handleGitHub = () => {
    setError(null);
    setBusy("github");
    try {
      signInWithGitHub(next);
    } catch (githubError) {
      setError(
        describeAuthError(
          githubError instanceof Error ? githubError.message : null,
        ),
      );
      setBusy(null);
    }
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);

    if (!email.trim() || !password) {
      setError("Enter your email and password.");
      return;
    }
    if (password.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }
    if (!configured) {
      setError("Authentication is not configured on this deployment.");
      return;
    }

    setBusy("password");
    try {
      if (isRegister) {
        await signUpWithPassword(
          email.trim(),
          password,
          name.trim() || undefined,
        );
      } else {
        await signInWithPassword(email.trim(), password);
      }
      navigate(next, { replace: true });
    } catch (authError) {
      setError(
        describeAuthError(
          authError instanceof Error ? authError.message : null,
        ),
      );
      setBusy(null);
    }
  };

  return (
    <div className="exelyn-landing relative flex h-dvh overflow-y-auto bg-[#050507] px-4 py-4 text-zinc-100 sm:py-5">
      <div
        className="pointer-events-none fixed inset-0 hidden sm:block"
        aria-hidden="true"
      >
        <Threads
          color={[1, 1, 1]}
          accentColor={[0.45, 0.45, 0.48]}
          lineCount={38}
          speed={0.3}
          amplitude={1.35}
          distance={0.4}
          waves={1.05}
          split={0.04}
          fray={0.5}
          thickness={0.55}
          softness={1.25}
          angle={25}
          taper={0.85}
          brightness={1.15}
          fade={0.24}
          opacity={0.24}
        />
      </div>

      <div className="pointer-events-none fixed inset-0 z-[1]">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_70%_55%_at_50%_-8%,rgba(255,255,255,0.1),transparent_60%)]" />
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_45%_40%_at_85%_80%,rgba(161,161,170,0.08),transparent_70%)]" />
        <div className="exelyn-grid absolute inset-0 opacity-45" />
        <div className="absolute left-1/2 top-16 h-[380px] w-[560px] -translate-x-1/2 rounded-full bg-white/[0.035] blur-[120px]" />
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_46%_42%_at_50%_46%,rgba(5,5,7,0.6),rgba(5,5,7,0.15)_58%,transparent_78%)]" />
      </div>

      <div className="relative z-10 mx-auto flex w-full max-w-5xl flex-col">
        <div className="flex items-center justify-between">
          <Link
            to={isAppShell ? "/login?app=1" : "/"}
            className="flex items-center gap-2"
          >
            <img
              src={buildAgentCanvasPath("/exelyn-logo.svg")}
              alt="EXELYN AI"
              width={180}
              height={40}
              className="h-8 w-auto"
            />
          </Link>
          {!isAppShell ? (
            <Link
              to="/"
              className="flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.03] px-3 py-2 text-[11px] text-zinc-400 transition hover:border-white/20 hover:text-zinc-100"
            >
              <ArrowLeft size={12} /> Back to home
            </Link>
          ) : null}
        </div>

        <div className="flex flex-1 items-center justify-center py-4 sm:py-5">
          <div className="w-full max-w-[420px]">
            <div className="glass-panel-strong relative overflow-hidden rounded-[26px] p-4 sm:p-6">
              <div className="pointer-events-none absolute inset-x-8 top-0 h-px bg-gradient-to-r from-transparent via-white/45 to-transparent" />
              <div className="pointer-events-none absolute -right-16 -top-20 h-44 w-44 rounded-full bg-white/[0.06] blur-3xl" />

              <div className="relative">
                <div className="grid grid-cols-2 rounded-xl border border-white/10 bg-black/25 p-0.5">
                  <Link
                    to={isAppShell ? withExelynAppShell("/login") : "/login"}
                    className={`rounded-lg px-3 py-1.5 text-center text-[11.5px] font-medium transition ${
                      !isRegister
                        ? "bg-white/10 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]"
                        : "text-zinc-500 hover:text-zinc-200"
                    }`}
                  >
                    Sign in
                  </Link>
                  <Link
                    to={
                      isAppShell ? withExelynAppShell("/register") : "/register"
                    }
                    className={`rounded-lg px-3 py-1.5 text-center text-[11.5px] font-medium transition ${
                      isRegister
                        ? "bg-white/10 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]"
                        : "text-zinc-500 hover:text-zinc-200"
                    }`}
                  >
                    Create account
                  </Link>
                </div>

                <div className="mt-4">
                  <div className="text-[9.5px] font-medium uppercase tracking-[0.18em] text-zinc-500">
                    Your account
                  </div>
                  <h1 className="mt-2 text-[22px] font-semibold leading-tight tracking-[-0.04em] text-white">
                    {isRegister ? "Create your workspace" : "Welcome back"}
                  </h1>
                  <p className="mt-1.5 text-[12px] leading-5 text-zinc-500">
                    {isRegister
                      ? "Email and password. No OTP, no verification email."
                      : "Sign in to continue building with EXELYN AI."}
                  </p>
                </div>

                {error ? (
                  <div
                    role="alert"
                    className="mt-3 rounded-xl border border-red-500/20 bg-red-500/[0.07] px-3 py-2 text-[11.5px] leading-5 text-red-300"
                  >
                    {error}
                  </div>
                ) : null}

                <form onSubmit={handleSubmit} className="mt-4 space-y-2.5">
                  {isRegister ? (
                    <label className="block">
                      <span className="mb-1 block text-[10.5px] font-medium text-zinc-400">
                        Name
                      </span>
                      <input
                        value={name}
                        onChange={(event) => setName(event.target.value)}
                        autoComplete="name"
                        maxLength={80}
                        placeholder="Your name (optional)"
                        className="w-full rounded-xl border border-white/10 bg-white/[0.035] px-3 py-2.5 text-base text-zinc-100 outline-none transition placeholder:text-zinc-600 focus:border-white/25 focus:bg-white/[0.05] focus:ring-4 focus:ring-white/[0.04] sm:rounded-lg sm:py-2 sm:text-[13px]"
                      />
                    </label>
                  ) : null}

                  <label className="block">
                    <span className="mb-1 block text-[10.5px] font-medium text-zinc-400">
                      Email
                    </span>
                    <input
                      type="email"
                      value={email}
                      onChange={(event) => setEmail(event.target.value)}
                      autoComplete="email"
                      required
                      placeholder="you@example.com"
                      className="w-full rounded-xl border border-white/10 bg-white/[0.035] px-3 py-2.5 text-base text-zinc-100 outline-none transition placeholder:text-zinc-600 focus:border-white/25 focus:bg-white/[0.05] focus:ring-4 focus:ring-white/[0.04] sm:rounded-lg sm:py-2 sm:text-[13px]"
                    />
                  </label>

                  <label className="block">
                    <span className="mb-1 block text-[10.5px] font-medium text-zinc-400">
                      Password
                    </span>
                    <span className="relative block">
                      <input
                        type={showPassword ? "text" : "password"}
                        value={password}
                        onChange={(event) => setPassword(event.target.value)}
                        autoComplete={
                          isRegister ? "new-password" : "current-password"
                        }
                        required
                        minLength={8}
                        placeholder={
                          isRegister ? "At least 8 characters" : "Your password"
                        }
                        className="w-full rounded-xl border border-white/10 bg-white/[0.035] px-3 py-2.5 pr-11 text-base text-zinc-100 outline-none transition placeholder:text-zinc-600 focus:border-white/25 focus:bg-white/[0.05] focus:ring-4 focus:ring-white/[0.04] sm:rounded-lg sm:py-2 sm:pr-10 sm:text-[13px]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((value) => !value)}
                        className="absolute right-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-zinc-500 transition hover:bg-white/[0.05] hover:text-zinc-200"
                        aria-label={
                          showPassword ? "Hide password" : "Show password"
                        }
                      >
                        {showPassword ? (
                          <EyeOff size={14} />
                        ) : (
                          <Eye size={14} />
                        )}
                      </button>
                    </span>
                  </label>

                  <button
                    type="submit"
                    disabled={busy !== null}
                    className="sheen flex w-full items-center justify-center gap-2 rounded-xl bg-zinc-100 px-4 py-2.5 text-sm font-semibold text-zinc-950 sm:rounded-lg sm:py-2 sm:text-[13px] shadow-[inset_0_1px_0_rgba(255,255,255,0.8),0_10px_30px_-14px_rgba(255,255,255,0.6)] transition hover:bg-white disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {busy === "password" ? (
                      <LoaderCircle size={15} className="animate-spin" />
                    ) : null}
                    {isRegister ? "Create account" : "Sign in"}
                    {busy !== "password" ? <ArrowRight size={14} /> : null}
                  </button>
                </form>

                <div className="my-3.5 flex items-center gap-3">
                  <span className="h-px flex-1 bg-white/[0.08]" />
                  <span className="text-[9px] uppercase tracking-[0.14em] text-zinc-500">
                    Or continue with
                  </span>
                  <span className="h-px flex-1 bg-white/[0.08]" />
                </div>

                <button
                  type="button"
                  onClick={handleGitHub}
                  disabled={busy !== null}
                  className="sheen flex w-full items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/[0.035] px-3 py-2.5 text-sm font-medium text-zinc-200 sm:rounded-lg sm:py-2 sm:text-[11.5px] transition hover:border-white/20 hover:bg-white/[0.06] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {busy === "github" ? (
                    <LoaderCircle size={15} className="animate-spin" />
                  ) : (
                    <GithubIcon />
                  )}
                  Continue with GitHub
                </button>

                <div className="mt-3.5 flex items-start gap-2 rounded-lg border border-white/[0.07] bg-black/20 px-3 py-2 text-[9.5px] leading-4 text-zinc-400">
                  <ShieldCheck
                    size={13}
                    className="mt-0.5 shrink-0 text-zinc-400"
                  />
                  <span>
                    Your password is hashed by Supabase Auth. Email signup is
                    confirmed instantly, so no OTP is required.
                  </span>
                </div>

                <p className="mt-3.5 text-center text-[10.5px] text-zinc-500">
                  {isRegister ? "Already have an account?" : "New here?"}{" "}
                  <Link
                    to={
                      isAppShell
                        ? withExelynAppShell(
                            isRegister ? "/login" : "/register",
                          )
                        : isRegister
                          ? "/login"
                          : "/register"
                    }
                    className="font-medium text-zinc-300 underline-offset-4 hover:text-white hover:underline"
                  >
                    {isRegister ? "Sign in" : "Create an account"}
                  </Link>
                </p>
              </div>
            </div>

            <p className="mt-3 text-center text-[9.5px] text-zinc-500">
              By continuing you agree to the EXELYN AI terms of service.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

export default AuthView;
