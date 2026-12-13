import { useEffect, useState } from "react";
import type { DistractionReason, NotificationParams } from "./attentionTypes";
import { DISTRACTION_REASON_LABELS } from "./useAttentionMonitor";

interface NotificationItem extends NotificationParams {
  id: string;
  createdAt: number;
}

export interface AttentionNotificationProps {
  audioMuted?: boolean;
  onToggleMute?: () => void;
}

type NotificationDispatcher = (
  message: string,
  type: "warning" | "info" | "error",
  reason?: DistractionReason,
) => void;

export function AttentionNotification({
  audioMuted,
  onToggleMute,
}: AttentionNotificationProps = {}) {
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [tick, setTick] = useState(() => Date.now());

  useEffect(() => {
    const addNotification: NotificationDispatcher = (message, type, reason) => {
      const id = `notif-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
      const item: NotificationItem = {
        id,
        message,
        reason,
        type,
        createdAt: Date.now(),
        duration: type === "error" ? 8000 : 5000,
      };
      setNotifications((prev) => [item, ...prev.slice(0, 3)]);
    };

    (
      window as unknown as { __addAttentionNotification?: NotificationDispatcher }
    ).__addAttentionNotification = addNotification;

    return () => {
      delete (
        window as unknown as {
          __addAttentionNotification?: NotificationDispatcher;
        }
      ).__addAttentionNotification;
    };
  }, []);

  useEffect(() => {
    if (notifications.length === 0) return;

    const interval = window.setInterval(() => {
      const now = Date.now();
      setTick(now);
      setNotifications((prev) =>
        prev.filter((n) => now - n.createdAt < (n.duration ?? 5000)),
      );
    }, 250);

    return () => window.clearInterval(interval);
  }, [notifications.length]);

  if (notifications.length === 0) return null;

  const styleFor = (type: "warning" | "info" | "error") => {
    switch (type) {
      case "warning":
        return {
          card: "border-amber-400/45 bg-[#0f1617]/95 text-zinc-100",
          badge: "border-amber-400/40 bg-amber-400/15 text-amber-300",
          bar: "bg-amber-400",
          title: "Peringatan Fokus",
          icon: "⚠",
        };
      case "error":
        return {
          card: "border-rose-400/45 bg-[#160f11]/95 text-zinc-100",
          badge: "border-rose-400/40 bg-rose-500/15 text-rose-200",
          bar: "bg-rose-400",
          title: "Info Kamera",
          icon: "!",
        };
      default:
        return {
          card: "border-accent/45 bg-[#0b1516]/95 text-zinc-100",
          badge: "border-accent/40 bg-accent/15 text-accent",
          bar: "bg-accent",
          title: "AI Attention Monitor",
          icon: "●",
        };
    }
  };

  return (
    <div
      className="fixed right-4 top-4 z-[998] flex w-full max-w-xs flex-col gap-2"
      aria-live="polite"
    >
      {notifications.map((notif) => {
        const st = styleFor(notif.type);
        const duration = notif.duration ?? 5000;
        const elapsed = Math.max(0, tick - notif.createdAt);
        const remainingPct = Math.max(0, 100 - (elapsed / duration) * 100);
        const reasonLabel = notif.reason
          ? DISTRACTION_REASON_LABELS[notif.reason]
          : null;

        return (
          <div
            key={notif.id}
            role="alert"
            className={`rounded-2xl border p-3 shadow-[0_16px_40px_rgba(0,0,0,.6)] backdrop-blur-xl transition-all duration-200 ${st.card}`}
          >
            <div className="flex items-start gap-2.5">
              <span
                className={`mt-0.5 grid size-6 shrink-0 place-items-center rounded-full border text-[0.625rem] font-bold ${st.badge}`}
              >
                {st.icon}
              </span>

              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[0.6562rem] font-semibold text-zinc-100">
                    {st.title}
                  </span>
                  {reasonLabel && (
                    <span
                      className={`rounded-full border px-1.5 py-0.25 text-[0.5rem] font-semibold ${st.badge}`}
                    >
                      {reasonLabel}
                    </span>
                  )}
                </div>
                <p className="mt-1 text-[0.5938rem] leading-snug text-zinc-300">
                  {notif.message}
                </p>
              </div>

              <div className="flex shrink-0 items-center gap-1">
                {onToggleMute && (
                  <button
                    type="button"
                    onClick={onToggleMute}
                    title={audioMuted ? "Unmute alert sound" : "Mute alert sound"}
                    aria-label={audioMuted ? "Unmute alert sound" : "Mute alert sound"}
                    className="grid size-6 cursor-pointer place-items-center rounded-full border border-white/10 bg-white/5 text-[0.5938rem] text-zinc-300 hover:border-accent/45 hover:text-accent"
                  >
                    {audioMuted ? "🔇" : "🔊"}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() =>
                    setNotifications((prev) =>
                      prev.filter((n) => n.id !== notif.id),
                    )
                  }
                  aria-label="Tutup notifikasi"
                  className="grid size-6 cursor-pointer place-items-center rounded-full border border-white/10 bg-white/5 text-[0.5938rem] text-zinc-400 hover:text-zinc-100"
                >
                  ✕
                </button>
              </div>
            </div>

            <div className="mt-2 h-1 overflow-hidden rounded-full bg-white/10">
              <div
                className={`h-full rounded-full transition-[width] duration-250 ${st.bar}`}
                style={{ width: `${remainingPct}%` }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function showNotification(
  message: string,
  type: "warning" | "info" | "error" = "warning",
  reason?: DistractionReason,
) {
  if (typeof window !== "undefined") {
    const fn = (
      window as unknown as {
        __addAttentionNotification?: NotificationDispatcher;
      }
    ).__addAttentionNotification;
    if (fn) {
      fn(message, type, reason);
      return;
    }
  }
  console.info(`[Attention Notification] ${type}${reason ? ` (${reason})` : ""}: ${message}`);
}
