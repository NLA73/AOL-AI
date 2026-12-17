import {
  useEffect,
  useState,
  type FormEvent,
  type InputHTMLAttributes,
  type ReactNode,
} from "react";
import { authLogin, authSignup } from "./lib/api";
import background from "./assets/login-bg.png";

const REMEMBER_KEY = "anchorpoint.rememberEmail";
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

type Notice = { kind: "error" | "info"; text: string } | null;
type FieldName = "name" | "email" | "password";
type FieldErrors = Partial<Record<FieldName, string>>;

function readEmail(): string {
  try {
    return window.localStorage.getItem(REMEMBER_KEY) ?? "";
  } catch {
    return "";
  }
}

function EyeIcon({ off }: { off: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className="size-3.5"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z" />
      <circle cx="12" cy="12" r="3" />
      {off && <path d="M3 3l18 18" />}
    </svg>
  );
}

function Field({
  id,
  label,
  error,
  hint,
  trailing,
  ...input
}: InputHTMLAttributes<HTMLInputElement> & {
  id: string;
  label: string;
  error?: string;
  hint?: string;
  trailing?: ReactNode;
}) {
  const describedBy = error ? `${id}-error` : hint ? `${id}-hint` : undefined;

  return (
    <div>
      <label
        htmlFor={id}
        className="block text-[0.5938rem] font-semibold text-white/90"
      >
        {label}
      </label>
      <div className="relative mt-1">
        <input
          id={id}
          aria-invalid={Boolean(error)}
          aria-describedby={describedBy}
          {...input}
          className={`w-full rounded-xl border bg-black/35 px-3 py-2.5 text-[0.6875rem] text-white outline-none transition-colors placeholder:text-white/40 focus:border-accent focus:bg-black/45 ${
            trailing ? "pr-10" : ""
          } ${error ? "border-rose-400/70" : "border-white/15"}`}
        />
        {trailing && (
          <div className="absolute inset-y-0 right-1.5 flex items-center">
            {trailing}
          </div>
        )}
      </div>
      {error ? (
        <p id={`${id}-error`} className="mt-1 text-[0.5312rem] text-rose-300">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="mt-1 text-[0.5312rem] text-white/50">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

export default function LoginPage({
  onAuthenticated,
}: {
  onAuthenticated: () => void;
}) {
  const [signup, setSignup] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState(readEmail);
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [remember, setRemember] = useState(() => readEmail() !== "");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);
  const [errors, setErrors] = useState<FieldErrors>({});

  // Fokus ke kolom yang paling relevan saat dibuka / saat mode berganti
  useEffect(() => {
    const id = signup ? "name" : readEmail() ? "password" : "email";
    document.getElementById(id)?.focus();
  }, [signup]);

  const clearError = (field: FieldName) =>
    setErrors((prev) => (prev[field] ? { ...prev, [field]: undefined } : prev));

  const switchMode = () => {
    setSignup(!signup);
    setPassword("");
    setShowPassword(false);
    setNotice(null);
    setErrors({});
  };

  const validate = (): FieldErrors => {
    const next: FieldErrors = {};
    if (signup && !name.trim()) next.name = "Display name is required.";
    if (!email.trim()) next.email = "E-mail is required.";
    else if (!EMAIL_RE.test(email.trim()))
      next.email = "Enter a valid e-mail address.";
    if (!password) next.password = "Password is required.";
    else if (signup && password.length < 8)
      next.password = "Use at least 8 characters.";
    return next;
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setNotice(null);

    const found = validate();
    setErrors(found);
    const firstInvalid = (["name", "email", "password"] as const).find(
      (key) => found[key],
    );
    if (firstInvalid) {
      document.getElementById(firstInvalid)?.focus();
      return;
    }

    const cleanEmail = email.trim();
    const cleanName = name.trim();

    setBusy(true);
    try {
      const res = signup
        ? await authSignup({ email: cleanEmail, password, name: cleanName })
        : await authLogin({ email: cleanEmail, password });
      try {
        if (remember) window.localStorage.setItem(REMEMBER_KEY, cleanEmail);
        else window.localStorage.removeItem(REMEMBER_KEY);
      } catch {
        // storage unavailable
      }
      if (res.session?.access_token) {
        onAuthenticated();
      } else if (signup) {
        setSignup(false);
        setPassword("");
        setNotice({
          kind: "info",
          text: "Account created. Confirm your e-mail, then log in.",
        });
      } else {
        setNotice({
          kind: "error",
          text: "Sign in did not return an active session.",
        });
      }
    } catch (err) {
      setNotice({
        kind: "error",
        text:
          err instanceof Error
            ? err.message
            : "Unable to reach AnchorPoint server.",
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <main
      className="relative flex min-h-screen flex-col overflow-y-auto bg-bg bg-cover bg-left p-4 font-sans text-white"
      style={{ backgroundImage: `url(${background})` }}
    >
      {/* Lapisan gelap tipis supaya teks tetap terbaca di atas gambar apa pun */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-linear-to-b from-black/35 via-black/25 to-black/65"
      />

      <div className="relative z-10 m-auto w-full max-w-[18rem]">
        <div className="rounded-3xl border border-white/15 bg-white/[0.07] px-6 py-6 shadow-[0_24px_60px_rgba(0,0,0,.55)] backdrop-blur-xl transition-all duration-500 ease-out starting:translate-y-2 starting:opacity-0 motion-reduce:transition-none">

          <h1 className="mt-4 text-center text-[1.05rem] font-semibold">
            {signup ? "Create account" : "Welcome back"}
          </h1>
          <p className="mt-1 text-center text-[0.5625rem] text-white/60">
            {signup
              ? "Start syncing your tasks and focus insights."
              : "Sign in to sync your tasks and focus insights."}
          </p>

          <form onSubmit={handleSubmit} noValidate className="mt-5 grid gap-3">
            {signup && (
              <Field
                id="name"
                label="Display Name"
                value={name}
                maxLength={80}
                autoComplete="name"
                placeholder="Enter your name"
                error={errors.name}
                onChange={(e) => {
                  setName(e.target.value);
                  clearError("name");
                }}
              />
            )}
            <Field
              id="email"
              label="E-mail"
              type="email"
              value={email}
              autoComplete="email"
              placeholder="Enter your e-mail"
              error={errors.email}
              onChange={(e) => {
                setEmail(e.target.value);
                clearError("email");
              }}
            />
            <Field
              id="password"
              label="Password"
              type={showPassword ? "text" : "password"}
              value={password}
              autoComplete={signup ? "new-password" : "current-password"}
              placeholder="••••••••"
              hint={signup ? "At least 8 characters." : undefined}
              error={errors.password}
              onChange={(e) => {
                setPassword(e.target.value);
                clearError("password");
              }}
              trailing={
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  aria-pressed={showPassword}
                  className="grid size-7 cursor-pointer place-items-center rounded-lg text-white/55 hover:text-white focus-visible:outline-2 focus-visible:outline-accent"
                >
                  <EyeIcon off={showPassword} />
                </button>
              }
            />

            {!signup && (
              <div className="flex items-center justify-between text-[0.5312rem]">
                <label className="flex cursor-pointer items-center gap-1.5 text-white/65">
                  <input
                    type="checkbox"
                    checked={remember}
                    className="size-3 cursor-pointer accent-accent"
                    onChange={(e) => setRemember(e.target.checked)}
                  />
                  Remember me
                </label>
                <button
                  type="button"
                  className="cursor-pointer font-medium text-white/80 hover:text-white focus-visible:outline-2 focus-visible:outline-accent"
                  onClick={() =>
                    setNotice({
                      kind: "info",
                      text: "Password reset isn’t available yet.",
                    })
                  }
                >
                  Forgot your password?
                </button>
              </div>
            )}

            <div className="min-h-[1.5rem]">
              {notice && (
                <p
                  role={notice.kind === "error" ? "alert" : "status"}
                  className={`rounded-lg border px-2.5 py-1.5 text-[0.5625rem] ${
                    notice.kind === "error"
                      ? "border-rose-400/35 bg-rose-500/12 text-rose-200"
                      : "border-accent/35 bg-accent/12 text-accent"
                  }`}
                >
                  {notice.text}
                </p>
              )}
            </div>

            <button
              type="submit"
              disabled={busy}
              className="flex cursor-pointer items-center justify-center gap-2 rounded-xl bg-accent py-2.5 text-[0.6875rem] font-semibold text-bg shadow-[0_8px_24px_rgba(45,212,191,.25)] transition-colors hover:bg-accent/85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white disabled:cursor-not-allowed disabled:opacity-60"
            >
              {busy && (
                <span
                  aria-hidden
                  className="size-3 animate-spin rounded-full border-2 border-bg/30 border-t-bg motion-reduce:animate-none"
                />
              )}
              {busy
                ? signup
                  ? "Creating account…"
                  : "Signing in…"
                : signup
                  ? "Create Account"
                  : "Log in"}
            </button>
          </form>

          <p className="mt-3 text-center text-[0.5312rem] text-white/60">
            {signup ? "Already have an account?" : "Don’t have an account?"}{" "}
            <button
              type="button"
              onClick={switchMode}
              className="cursor-pointer font-semibold text-white hover:text-accent focus-visible:outline-2 focus-visible:outline-accent"
            >
              {signup ? "Log in here" : "Register here"}
            </button>
          </p>
        </div>

      </div>
    </main>
  );
}
