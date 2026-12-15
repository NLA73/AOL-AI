import { useEffect, useRef } from "react";
import type { AiAnalysisSample } from "./focusTelemetry";
import { LocalAttentionAnalyzer } from "./visionAndScreenAnalyzer";

export interface UseFocusTelemetryLoopOptions {
  enabled: boolean;
  cameraEnabled: boolean;
  distractingDomains: string[];
  intervalMs?: number;
  minFocusScore?: number;
  onPresence?: (present: boolean) => void;
  onSample: (sample: AiAnalysisSample) => void;
}

const pad2 = (n: number) => String(n).padStart(2, "0");

async function getScreenContext(): Promise<{
  urlOrDomain: string;
  isTabVisible: boolean;
  canInspectTab: boolean;
}> {
  try {
    if (typeof chrome !== "undefined" && chrome.tabs?.query) {
      const tabs = await chrome.tabs.query({
        active: true,
        lastFocusedWindow: true,
      });
      const tab = tabs[0];
      if (tab) {
        return {
          urlOrDomain: tab.url ?? "",
          isTabVisible: true,
          canInspectTab: true,
        };
      }
    }
  } catch {
    // fall through to window-based context
  }
  return {
    urlOrDomain: window.location.href,
    isTabVisible: document.visibilityState === "visible",
    canInspectTab: false,
  };
}

export function useFocusTelemetryLoop(options: UseFocusTelemetryLoopOptions) {
  const { enabled, cameraEnabled, intervalMs = 5000 } = options;

  // Simpan opsi terbaru di ref supaya interval tidak di-reset tiap render.
  const latest = useRef(options);
  latest.current = options;

  const analyzerRef = useRef<LocalAttentionAnalyzer | null>(null);

  useEffect(() => {
    if (!enabled) return;

    let cancelled = false;
    let stream: MediaStream | null = null;
    let video: HTMLVideoElement | null = null;
    let timerId: number | undefined;
    let cameraActive = false;
    let faceTimerId: number | undefined;
    let lastSeen = 0;

    // Cek wajah tiap 1 detik; dianggap hilang setelah 3 detik tanpa wajah.
    const checkFace = () => {
      const live = stream?.getVideoTracks()[0]?.readyState === "live";
      if (cameraActive && live && video) {
        const now = performance.now();
        if (analyzer.analyzeCameraFrame(video, now).faceDetected)
          lastSeen = now;
        latest.current.onPresence?.(lastSeen > 0 && now - lastSeen < 3000);
      } else {
        latest.current.onPresence?.(false);
      }
    };

    if (!analyzerRef.current) {
      analyzerRef.current = new LocalAttentionAnalyzer();
    }
    const analyzer = analyzerRef.current;

    const tick = async () => {
      const { distractingDomains, onSample } = latest.current;
      const screen = await getScreenContext();
      if (cancelled) return;

      const screenRelevance = analyzer.evaluateScreenRelevance({
        ...screen,
        distractingDomains,
      });

      let faceDetected = true;
      let cameraGazeScore = 0;
      if (cameraActive && video) {
        const res = analyzer.analyzeCameraFrame(video, performance.now());
        faceDetected = res.faceDetected;
        cameraGazeScore = res.cameraGazeScore;
      }

      const { focusScore, state } = analyzer.fuseSignals({
        faceDetected,
        cameraGazeScore,
        screenRelevance,
        cameraEnabled: cameraActive,
        minFocusScore: latest.current.minFocusScore,
      });

      const ts = Date.now();
      const d = new Date(ts);
      onSample({
        id: `${ts}-${Math.random().toString(36).slice(2, 8)}`,
        timestamp: ts,
        dateIso: `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`,
        dayLabel: d.toLocaleDateString("en-US", { weekday: "short" }),
        cameraGazeScore,
        screenRelevance,
        focusScore,
        state,
        durationSec: intervalMs / 1000,
      });
    };

    const start = async () => {
      if (cameraEnabled) {
        try {
          await analyzer.init();
          stream = await navigator.mediaDevices.getUserMedia({
            video: { width: 320, height: 240, facingMode: "user" },
            audio: false,
          });
          if (cancelled) {
            stream.getTracks().forEach((t) => t.stop());
            return;
          }
          video = document.createElement("video");
          video.muted = true;
          video.playsInline = true;
          video.srcObject = stream;
          await video.play();
          cameraActive = true;
        } catch (err) {
          // Kamera ditolak / model gagal dimuat → lanjut hanya dengan sinyal layar.
          console.warn("[focus-telemetry] camera unavailable:", err);
          cameraActive = false;
        }
      }
      if (cancelled) return;
      faceTimerId = window.setInterval(checkFace, 1000);
      timerId = window.setInterval(() => void tick(), intervalMs);
    };

    void start();

    return () => {
      cancelled = true;
      if (timerId !== undefined) window.clearInterval(timerId);
      window.clearInterval(faceTimerId);
      latest.current.onPresence?.(false);
      if (video) video.srcObject = null;
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [enabled, cameraEnabled, intervalMs]);
}
