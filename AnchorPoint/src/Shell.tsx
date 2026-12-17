import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import logo from "./assets/Logo&name.png";
import anchorLogo from "./assets/Logo.png";

export interface AuthBarContextValue {
  isAuthenticated: boolean;
  email: string | null;
  planTier: "free" | "pro" | null;
  syncing: boolean;
  onOpenAuth: () => void;
  onSignOut: () => void;
}

const AuthBarContext = createContext<AuthBarContextValue | null>(null);

export function AuthBarProvider({
  value,
  children,
}: {
  value: AuthBarContextValue;
  children: ReactNode;
}) {
  return (
    <AuthBarContext.Provider value={value}>{children}</AuthBarContext.Provider>
  );
}

export type NavKey = "home" | "todo" | "timer" | "insights" | "settings";

export const NAV: { key: NavKey; label: string; icon: string }[] = [
  { key: "home", label: "Home", icon: "⌂" },
  { key: "todo", label: "To-Do List", icon: "☰" },
  { key: "timer", label: "Free Timer", icon: "◔" },
  { key: "insights", label: "Insights", icon: "▥" },
  { key: "settings", label: "Settings", icon: "⚙" },
];

export const GLASS =
  "bg-linear-to-br from-white/6 to-white/[0.015] border border-white/8 backdrop-blur-xl shadow-[0_10px_30px_rgba(0,0,0,.35)]";

export const ROUND_BTN =
  "grid place-items-center rounded-full border border-white/8 bg-white/5 text-zinc-100 hover:bg-accent/15 cursor-pointer transition-colors duration-200 motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-accent";

export const SMOOTH_TRANSITION =
  "transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none";

export function GlassCard({
  className = "",
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  return (
    <section className={`relative z-0 ${GLASS} rounded-2xl p-3.5 ${className}`}>
      {children}
    </section>
  );
}

export const Dot = ({ on = true }: { on?: boolean }) => (
  <i
    className={`inline-block size-1.5 rounded-full transition-all duration-300 motion-reduce:transition-none ${
      on ? "bg-accent shadow-[0_0_8px_var(--color-accent)]" : "bg-zinc-500"
    }`}
  />
);

export const Burger = () => (
  <svg
    viewBox="0 0 24 24"
    className="size-4"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    aria-hidden
  >
    <path d="M4 7h16M4 12h16M4 17h16" />
  </svg>
);

export interface GlassModalProps {
  open: boolean;
  onClose: () => void;
  labelledBy?: string;
  maxWidthClass?: string;
  children: ReactNode;
}

export function GlassModal({
  open,
  onClose,
  labelledBy,
  maxWidthClass = "max-w-md",
  children,
}: GlassModalProps) {
  const [rendered, setRendered] = useState(open);
  const [shown, setShown] = useState(false);

  useEffect(() => {
    if (open) {
      setRendered(true);
      const raf = window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => setShown(true));
      });
      return () => window.cancelAnimationFrame(raf);
    }

    setShown(false);
    const timer = window.setTimeout(() => {
      setRendered(false);
    }, 220);
    return () => window.clearTimeout(timer);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [open, onClose]);

  if (!rendered || typeof document === "undefined") return null;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={labelledBy}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className={`fixed inset-0 z-[999] flex items-center justify-center bg-black/75 p-4 backdrop-blur-md transition-opacity duration-200 ease-out motion-reduce:transition-none ${
        shown ? "opacity-100" : "opacity-0"
      }`}
    >
      <div
        className={`w-full ${maxWidthClass} rounded-3xl border border-white/12 bg-[#0b1112]/98 p-5 text-zinc-100 shadow-[0_24px_60px_rgba(0,0,0,.75)] transition-all duration-250 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
          shown
            ? "translate-y-0 scale-100 opacity-100"
            : "translate-y-2 scale-95 opacity-0"
        }`}
      >
        {children}
      </div>
    </div>,
    document.body,
  );
}

export interface ShellProps {
  title: string;
  user: { name: string; initial: string };
  activeNav: NavKey;
  menuOpen?: boolean;
  onMenuToggle?: (open: boolean) => void;
  onNavigate?: (key: NavKey) => void;
  onSignOut?: () => void;
  onDeviceNote?: { title: string; subtitle: string };
  children: ReactNode;
}

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return (
    tag === "INPUT" ||
    tag === "TEXTAREA" ||
    tag === "SELECT" ||
    target.isContentEditable
  );
}

export function AppShell({
  title,
  user,
  activeNav,
  menuOpen,
  onMenuToggle,
  onNavigate,
  onSignOut,
  onDeviceNote,
  children,
}: ShellProps) {
  const [innerOpen, setInnerOpen] = useState(false);
  const authBar = useContext(AuthBarContext);
  const resolvedSignOut = onSignOut ?? authBar?.onSignOut;

  const open = menuOpen ?? innerOpen;

  const setOpen = (next: boolean) => {
    if (onMenuToggle) {
      onMenuToggle(next);
    } else {
      setInnerOpen(next);
    }
  };

  const toggle = () => setOpen(!open);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (document.querySelector('[role="dialog"]')) return;
      if (e.key === "Tab" && !e.ctrlKey && !e.metaKey && !e.altKey) {
        if (isTypingTarget(e.target)) return;
        e.preventDefault();
        setOpen(!open);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, onMenuToggle]);

  const renderAuthControls = () =>
    authBar && (
      <div className="flex items-center gap-2">
        {authBar.isAuthenticated ? (
          <>
            <span
              title={authBar.email ?? user.name}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-black/35 px-2.5 py-0.5 text-[0.5625rem] text-zinc-200"
            >
              <span className="grid size-4 place-items-center rounded-full bg-accent/20 text-[0.5rem] font-semibold text-accent">
                {user.initial}
              </span>
              <span className="max-w-28 truncate">{user.name}</span>
              {authBar.planTier && (
                <span
                  className={`rounded-full px-1.5 py-0.25 text-[0.4688rem] font-semibold uppercase ${
                    authBar.planTier === "pro"
                      ? "bg-amber-400/20 text-amber-300"
                      : "bg-white/10 text-zinc-300"
                  }`}
                >
                  {authBar.planTier}
                </span>
              )}
            </span>
            {authBar.syncing && (
              <span className="text-[0.5rem] text-accent">Syncing…</span>
            )}
            {resolvedSignOut && (
              <button
                type="button"
                onClick={resolvedSignOut}
                className={`cursor-pointer rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-[0.5625rem] font-semibold text-zinc-300 hover:border-rose-400/40 hover:bg-rose-500/12 hover:text-rose-200 ${SMOOTH_TRANSITION}`}
              >
                Sign out
              </button>
            )}
          </>
        ) : (
          <button
            type="button"
            onClick={authBar.onOpenAuth}
            className={`cursor-pointer rounded-full border border-accent/45 bg-accent/15 px-3 py-1 text-[0.5625rem] font-semibold text-accent hover:bg-accent/25 ${SMOOTH_TRANSITION}`}
          >
            Sign in · Cloud Sync
          </button>
        )}
      </div>
    );

  return (
    <div className="relative flex min-h-screen flex-col bg-bg bg-[radial-gradient(900px_400px_at_50%_-10%,rgba(45,212,191,.10),transparent_60%),radial-gradient(40rem_30rem_at_8%_28%,rgba(45,212,191,.07),transparent_70%)] p-3.5 font-sans text-xs text-zinc-100 md:px-6 md:py-3">
      {/* Desktop Top Floating Pill Header */}
      <header
        className={`relative z-30 mx-auto mb-3 hidden w-full max-w-6xl shrink-0 items-center justify-between gap-4 rounded-full border border-white/10 bg-[#0d1413]/85 px-4 py-1.5 shadow-[0_12px_32px_rgba(0,0,0,0.45)] backdrop-blur-xl md:flex`}
      >
        <div className="flex items-center gap-2.5 pl-1">
          <div className="grid size-8 place-items-center rounded-full border border-accent/35 bg-accent/15">
            <img
              src={anchorLogo}
              alt="AnchorPoint"
              className="size-4.5 object-contain select-none"
              draggable={false}
            />
          </div>
          <div className="leading-tight">
            <div className="text-[0.6875rem] font-bold tracking-wider text-zinc-100">
              ANCHORPOINT
            </div>
            <div className="text-[0.4688rem] font-medium tracking-widest text-muted uppercase">
              ATTENTION ANALYSIS &amp; FOCUS
            </div>
          </div>
        </div>

        <nav className="flex items-center gap-1" aria-label="Primary">
          {NAV.map((n) => {
            const active = n.key === activeNav;
            return (
              <button
                key={n.key}
                type="button"
                onClick={() => onNavigate?.(n.key)}
                className={`flex cursor-pointer items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[0.6875rem] font-medium ${SMOOTH_TRANSITION} ${
                  active
                    ? "border border-accent/30 bg-accent/15 text-zinc-100 shadow-[0_0_16px_rgba(45,212,191,0.12)]"
                    : "border border-transparent text-zinc-400 hover:bg-white/5 hover:text-zinc-200"
                }`}
              >
                <em className={`not-italic ${active ? "text-accent" : "text-zinc-500"}`}>
                  {n.icon}
                </em>
                {n.label}
              </button>
            );
          })}
        </nav>

        <div className="pr-1">{renderAuthControls()}</div>
      </header>

      {/* Mobile Sidebar + Header */}
      <div className="flex flex-1 items-stretch md:hidden">
        <div
          aria-hidden={!open}
          className={`shrink-0 overflow-hidden ${SMOOTH_TRANSITION} ${
            open
              ? "mr-3 w-40 opacity-100"
              : "pointer-events-none mr-0 w-0 opacity-0"
          }`}
        >
          <aside
            aria-label="Menu"
            className={`${GLASS} flex h-full w-40 flex-col gap-4 rounded-2xl bg-linear-to-b from-accent/15 to-bg/85 p-3 ${SMOOTH_TRANSITION} ${
              open ? "translate-x-0" : "-translate-x-4"
            }`}
          >
            <img
              src={logo}
              alt="AnchorPoint"
              className="mx-auto w-24 select-none"
              draggable={false}
            />
            <div className="flex items-center justify-between gap-2 text-[0.5625rem] tracking-wider text-zinc-300">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={toggle}
                  aria-label="Close menu"
                  className={`${ROUND_BTN} size-8`}
                >
                  <Burger />
                </button>
                MENU
              </div>
              <kbd className="rounded border border-white/12 bg-black/35 px-1.5 py-0.5 text-[0.5rem] font-medium text-muted">
                TAB
              </kbd>
            </div>
            <nav className="grid gap-1">
              {NAV.map((n) => (
                <button
                  key={n.key}
                  type="button"
                  onClick={() => onNavigate?.(n.key)}
                  className={`flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 text-left text-[0.625rem] ${SMOOTH_TRANSITION} ${
                    n.key === activeNav
                      ? "border-accent/40 bg-accent/15 text-zinc-100"
                      : "border-transparent text-zinc-300 hover:bg-white/5"
                  }`}
                >
                  <em className="w-3 not-italic text-muted">{n.icon}</em>
                  {n.label}
                </button>
              ))}
            </nav>
            {onDeviceNote && (
              <div className="mt-auto flex items-center gap-2 rounded-xl bg-black/30 p-2 text-[0.5625rem]">
                <Dot />
                <div>
                  <b className="block">{onDeviceNote.title}</b>
                  <small className="text-[0.5312rem] text-muted">
                    {onDeviceNote.subtitle}
                  </small>
                </div>
              </div>
            )}
          </aside>
        </div>

        <div className="flex min-w-0 flex-1 flex-col">
          <div className="relative z-30 flex items-center">
            <div
              className={`overflow-hidden ${SMOOTH_TRANSITION} ${
                !open
                  ? "mr-3 w-10 opacity-100"
                  : "pointer-events-none mr-0 w-0 opacity-0"
              }`}
            >
              <button
                type="button"
                onClick={toggle}
                title="Toggle menu (Tab)"
                aria-label="Open menu"
                aria-expanded={open}
                className={`${ROUND_BTN} size-10 shrink-0`}
              >
                <Burger />
              </button>
            </div>

            <header
              className={`${GLASS} flex flex-1 items-center gap-2.5 rounded-full bg-linear-to-r from-accent/12 via-white/2 to-white/2 px-4 py-2.5`}
            >
              <h1 className="flex flex-1 items-center gap-2 text-[0.8125rem] font-semibold">
                <Dot /> {title}
              </h1>
              {renderAuthControls()}
            </header>
          </div>

          <div className="relative z-0 mt-3 flex flex-1 flex-col">
            {children}
          </div>
        </div>
      </div>

      {/* Desktop Main Content */}
      <main className="relative z-0 mx-auto hidden min-h-0 w-full max-w-6xl flex-1 flex-col md:flex">
        {children}
      </main>

      {/* Desktop Bottom Privacy Footer */}
      <footer className="mx-auto mt-2 hidden w-full max-w-6xl shrink-0 items-center justify-center gap-2 pb-1 text-[0.625rem] text-zinc-400 md:flex">
        <Dot />
        <span>
          <strong className="font-semibold text-zinc-200">On-device privacy:</strong>{" "}
          Camera video is processed locally on your device.
        </span>
      </footer>
    </div>
  );
}
