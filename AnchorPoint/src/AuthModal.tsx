import { useState, type FormEvent } from "react";
import { ApiError, authLogin, authSignup } from "./lib/api";
import { GlassModal, ROUND_BTN, SMOOTH_TRANSITION } from "./Shell";

export interface AuthModalProps {
  open: boolean;
  onClose: () => void;
  onAuthenticated: () => void;
}

export default function AuthModal({
  open,
  onClose,
  onAuthenticated,
}: AuthModalProps) {
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [infoMsg, setInfoMsg] = useState("");

  const resetMessages = () => {
    setErrorMsg("");
    setInfoMsg("");
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    resetMessages();

    const cleanEmail = email.trim();
    if (!cleanEmail || !password) {
      setErrorMsg("Email and password are required.");
      return;
    }

    if (mode === "signup" && password.length < 8) {
      setErrorMsg("Password must be at least 8 characters.");
      return;
    }

    setBusy(true);
    try {
      if (mode === "login") {
        const res = await authLogin({ email: cleanEmail, password });
        if (!res.session?.access_token) {
          setErrorMsg("Sign in did not return an active session.");
          return;
        }
        setPassword("");
        onAuthenticated();
        onClose();
      } else {
        const res = await authSignup({
          email: cleanEmail,
          password,
          ...(name.trim() ? { name: name.trim() } : {}),
        });
        if (res.session?.access_token) {
          setPassword("");
          onAuthenticated();
          onClose();
        } else {
          setInfoMsg(
            "Account created. Check your inbox to confirm your email, then sign in.",
          );
          setMode("login");
        }
      }
    } catch (err) {
      if (err instanceof ApiError) {
        setErrorMsg(err.message);
      } else if (err instanceof Error) {
        setErrorMsg(err.message);
      } else {
        setErrorMsg("Unable to reach AnchorPoint server.");
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <GlassModal
      open={open}
      onClose={onClose}
      labelledBy="auth-modal-title"
      maxWidthClass="max-w-sm"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 id="auth-modal-title" className="text-[0.875rem] font-semibold">
            {mode === "login"
              ? "Sign in to AnchorPoint"
              : "Create your AnchorPoint account"}
          </h2>
          <p className="mt-0.5 text-[0.5625rem] text-muted">
            Sync tasks, settings, and focus insights across sessions.
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close modal"
          className={`${ROUND_BTN} size-6 text-[0.625rem] text-zinc-300`}
        >
          ✕
        </button>
      </div>

      <div className="mt-3 inline-flex w-full rounded-full border border-white/10 bg-black/35 p-0.5">
        <button
          type="button"
          onClick={() => {
            setMode("login");
            resetMessages();
          }}
          className={`flex-1 cursor-pointer rounded-full py-1 text-[0.5938rem] font-semibold ${SMOOTH_TRANSITION} ${
            mode === "login"
              ? "bg-accent/22 text-accent"
              : "text-zinc-400 hover:text-zinc-200"
          }`}
        >
          Sign In
        </button>
        <button
          type="button"
          onClick={() => {
            setMode("signup");
            resetMessages();
          }}
          className={`flex-1 cursor-pointer rounded-full py-1 text-[0.5938rem] font-semibold ${SMOOTH_TRANSITION} ${
            mode === "signup"
              ? "bg-accent/22 text-accent"
              : "text-zinc-400 hover:text-zinc-200"
          }`}
        >
          Create Account
        </button>
      </div>

      <form onSubmit={handleSubmit} className="mt-3 grid gap-2.5">
        {mode === "signup" && (
          <div>
            <label
              htmlFor="auth-name-input"
              className="mb-1 block text-[0.5625rem] font-semibold text-zinc-200"
            >
              Display name
            </label>
            <input
              id="auth-name-input"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Maya"
              maxLength={80}
              className="w-full rounded-xl border border-white/10 bg-black/35 px-3 py-1.5 text-[0.625rem] text-zinc-100 placeholder:text-muted focus-visible:outline-2 focus-visible:outline-accent"
            />
          </div>
        )}

        <div>
          <label
            htmlFor="auth-email-input"
            className="mb-1 block text-[0.5625rem] font-semibold text-zinc-200"
          >
            Email
          </label>
          <input
            id="auth-email-input"
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            className="w-full rounded-xl border border-white/10 bg-black/35 px-3 py-1.5 text-[0.625rem] text-zinc-100 placeholder:text-muted focus-visible:outline-2 focus-visible:outline-accent"
          />
        </div>

        <div>
          <label
            htmlFor="auth-password-input"
            className="mb-1 block text-[0.5625rem] font-semibold text-zinc-200"
          >
            Password
          </label>
          <input
            id="auth-password-input"
            type="password"
            required
            autoComplete={mode === "login" ? "current-password" : "new-password"}
            minLength={mode === "signup" ? 8 : 1}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder={mode === "signup" ? "At least 8 characters" : "••••••••"}
            className="w-full rounded-xl border border-white/10 bg-black/35 px-3 py-1.5 text-[0.625rem] text-zinc-100 placeholder:text-muted focus-visible:outline-2 focus-visible:outline-accent"
          />
        </div>

        {errorMsg && (
          <p className="rounded-lg border border-rose-400/35 bg-rose-500/12 px-2.5 py-1.5 text-[0.5625rem] text-rose-200">
            {errorMsg}
          </p>
        )}

        {infoMsg && (
          <p className="rounded-lg border border-accent/35 bg-accent/12 px-2.5 py-1.5 text-[0.5625rem] text-accent">
            {infoMsg}
          </p>
        )}

        <button
          type="submit"
          disabled={busy}
          className={`mt-1 w-full cursor-pointer rounded-xl border border-accent/55 bg-accent/22 py-2 text-[0.625rem] font-semibold text-accent hover:bg-accent/30 disabled:cursor-not-allowed disabled:opacity-50 ${SMOOTH_TRANSITION}`}
        >
          {busy
            ? mode === "login"
              ? "Signing in..."
              : "Creating account..."
            : mode === "login"
              ? "Sign In"
              : "Create Account"}
        </button>
      </form>
    </GlassModal>
  );
}
