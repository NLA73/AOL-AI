import type { RefObject } from "react";

export type AttentionState =
  | "idle"
  | "monitoring"
  | "monitoring_no_camera"
  | "focused"
  | "distracted"
  | "error";

export type CameraStatus = "idle" | "requesting" | "active" | "error";

export type DistractionReason =
  | "no_face"
  | "head_turn"
  | "head_tilt"
  | "drowsy"
  | "tab_switch"
  | "window_blur"
  | "unknown";

export interface DistractionRecord {
  reason: DistractionReason;
  message: string;
  timestamp: number;
}

export interface AttentionEvent {
  type: "focused" | "distracted" | "error";
  timestamp: number;
  data: {
    reason?: DistractionReason;
    message?: string;
    ear?: number;
    headPose?: {
      yaw: number;
      pitch: number;
    };
  };
}

export interface AttentionConfig {
  /** FPS untuk deteksi frame kamera (disarankan 5–10). */
  detectionFps: number;
  /** Buffer waktu (ms) sebelum kondisi no-face / head-pose dianggap distracted (default 4000ms). */
  distractionBufferMs: number;
  /** Buffer waktu (ms) mata tertutup sebelum dianggap mengantuk (default 3000ms). */
  drowsinessBufferMs: number;
  /** Batas sudut yaw / pitch (derajat) sebelum dianggap menoleh/menunduk (default 25°). */
  headPoseThreshold: number;
  /** Threshold Eye Aspect Ratio (EAR) untuk mendeteksi mata tertutup (default 0.2). */
  eyeAspectRatioThreshold: number;
  /** Cooldown notifikasi audio & toast (ms) agar tidak spam (default 10000ms). */
  notificationCooldownMs: number;
  /** Durasi maksimal kedipan mata normal (ms) agar tidak false-alarm (default 1000ms). */
  maxBlinkDurationMs: number;
  /** Izinkan bunyi notifikasi audio saat terdeteksi gangguan (default true). */
  enableAudio?: boolean;
  /** Izinkan notifikasi teks/toast saat terdeteksi gangguan (default true). */
  enableNotifications?: boolean;
  /** Grace period (ms) sebelum window blur dianggap berpindah aplikasi (default 1500ms). */
  windowBlurGraceMs?: number;
  /** Daftar domain pengganggu / media sosial dari Settings. */
  distractingDomains?: string[];
  /** Daftar domain produktif tambahan yang selalu diizinkan. */
  productiveDomains?: string[];
}

export interface StartMonitoringOptions {
  /** Set false untuk langsung berjalan dalam mode fallback (tab switching saja tanpa kamera). */
  useCamera?: boolean;
}

export interface LiveAttentionMetrics {
  attentionState: AttentionState;
  cameraStatus: CameraStatus;
  faceDetected: boolean;
  ear: number | null;
  headPose: { yaw: number; pitch: number } | null;
  lastReason: DistractionReason | null;
  activeTabDomain: string | null;
  isActiveTabDistracting: boolean;
}

export interface SessionSummary {
  distractionCount: number;
  notificationCount: number;
  attentionState: AttentionState;
  cameraStatus: CameraStatus;
  hasCamera: boolean;
  distractionLog: DistractionRecord[];
  breakdown: Partial<Record<DistractionReason, number>>;
  sessionDurationMs: number;
  focusEfficiency: number;
  timestamp: number;
}

export interface NotificationParams {
  message: string;
  reason?: DistractionReason;
  type: "warning" | "info" | "error";
  duration?: number;
}

export interface AttentionMonitorAPI {
  attentionState: AttentionState;
  cameraStatus: CameraStatus;
  distractionCount: number;
  notificationCount: number;
  lastDistractionReason: DistractionReason | null;
  lastDistractionMessage: string | null;
  distractionLog: DistractionRecord[];
  audioMuted: boolean;
  canInspectTabs: boolean;
  error: string | null;

  videoRef: RefObject<HTMLVideoElement | null>;
  canvasRef: RefObject<HTMLCanvasElement | null>;
  attachPreviewVideo: (el: HTMLVideoElement | null) => void;

  startMonitoring: (options?: StartMonitoringOptions) => Promise<void>;
  stopMonitoring: () => void;

  toggleAudioMute: () => boolean;
  isAudioMuted: () => boolean;

  setOnAttentionEvent: (callback: (event: AttentionEvent) => void) => void;
  setOnNotification: (
    callback: (
      message: string,
      type: "warning" | "info" | "error",
      reason?: DistractionReason,
    ) => void,
  ) => void;

  resetCounters: () => void;
  acknowledgeTabContinue: () => void;
  getLiveMetrics: () => LiveAttentionMetrics;
  getSessionSummary: () => SessionSummary;
}
