import { useCallback, useEffect, useRef, useState } from "react";
import {
  FaceLandmarker,
  FilesetResolver,
  type NormalizedLandmark,
} from "@mediapipe/tasks-vision";
import type {
  AttentionConfig,
  AttentionEvent,
  AttentionMonitorAPI,
  AttentionState,
  CameraStatus,
  DistractionReason,
  DistractionRecord,
  LiveAttentionMetrics,
  SessionSummary,
  StartMonitoringOptions,
} from "./attentionTypes";
import { classifyTabActivity } from "./tabClassifier";

export const DEFAULT_ATTENTION_CONFIG: AttentionConfig = {
  detectionFps: 8,
  distractionBufferMs: 4000,
  drowsinessBufferMs: 3000,
  headPoseThreshold: 25,
  eyeAspectRatioThreshold: 0.2,
  notificationCooldownMs: 10000,
  maxBlinkDurationMs: 1000,
  enableAudio: true,
  enableNotifications: true,
  windowBlurGraceMs: 1500,
};

export const DISTRACTION_REASON_LABELS: Record<DistractionReason, string> = {
  no_face: "No Face Detected",
  head_turn: "Looking Away",
  head_tilt: "Looking Down",
  drowsy: "Drowsy",
  tab_switch: "Tab Switched",
  window_blur: "Switched Window",
  unknown: "Distracted",
};

function resolveMediaPipeAssetUrl(relativePath: string): string {
  const clean = relativePath.replace(/^\/+/, "");
  if (typeof chrome !== "undefined" && chrome.runtime?.getURL) {
    return chrome.runtime.getURL(clean);
  }
  return `./${clean}`;
}

class AudioNotification {
  private audioContext: AudioContext | null = null;
  private muted = false;

  setMuted(next: boolean) {
    this.muted = next;
  }

  getMuted(): boolean {
    return this.muted;
  }

  playBeep() {
    if (this.muted || typeof window === "undefined") return;

    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return;

      if (!this.audioContext) {
        this.audioContext = new AudioCtx();
      }
      if (this.audioContext.state === "suspended") {
        void this.audioContext.resume();
      }

      const now = this.audioContext.currentTime;
      const osc = this.audioContext.createOscillator();
      const gain = this.audioContext.createGain();

      osc.type = "sine";
      osc.frequency.setValueAtTime(784, now);
      osc.frequency.setValueAtTime(659.25, now + 0.12);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.exponentialRampToValueAtTime(0.12, now + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);

      osc.connect(gain);
      gain.connect(this.audioContext.destination);

      osc.start(now);
      osc.stop(now + 0.35);
    } catch (error) {
      console.warn("[AttentionMonitor] Web Audio API unavailable:", error);
    }
  }
}

function pointDistance2D(p1: NormalizedLandmark, p2: NormalizedLandmark): number {
  const dx = p1.x - p2.x;
  const dy = p1.y - p2.y;
  return Math.hypot(dx, dy);
}

function calculateEyeAspectRatio(landmarks: NormalizedLandmark[]): number {
  if (landmarks.length <= 387) return 1.0;

  const leftEye = [
    landmarks[33],
    landmarks[160],
    landmarks[158],
    landmarks[133],
    landmarks[153],
    landmarks[144],
  ];
  const rightEye = [
    landmarks[362],
    landmarks[385],
    landmarks[387],
    landmarks[263],
    landmarks[373],
    landmarks[380],
  ];

  const earForEye = (pts: NormalizedLandmark[]) => {
    const v1 = pointDistance2D(pts[1], pts[5]);
    const v2 = pointDistance2D(pts[2], pts[4]);
    const h = Math.max(0.0001, pointDistance2D(pts[0], pts[3]));
    return (v1 + v2) / (2 * h);
  };

  return (earForEye(leftEye) + earForEye(rightEye)) / 2;
}

function calculateHeadPoseAngles(
  landmarks: NormalizedLandmark[],
): { yaw: number; pitch: number } {
  if (landmarks.length <= 263) return { yaw: 0, pitch: 0 };

  const leftEye = landmarks[33];
  const rightEye = landmarks[263];
  const forehead = landmarks[10];
  const chin = landmarks[152];

  // Yaw: 0 deg saat wajah menghadap lurus, membesar saat menoleh kiri/kanan.
  const eyeDx = Math.max(0.01, Math.abs(rightEye.x - leftEye.x));
  const eyeDz = rightEye.z - leftEye.z;
  const yaw = Math.atan2(eyeDz, eyeDx) * (180 / Math.PI);

  // Pitch: positif membesar saat kepala menunduk tajam (mis. melihat HP).
  const faceDy = Math.max(0.01, chin.y - forehead.y);
  const faceDz = chin.z - forehead.z;
  const pitch = Math.atan2(faceDz, faceDy) * (180 / Math.PI);

  return { yaw, pitch };
}

export function useAttentionMonitor(
  customConfig: Partial<AttentionConfig> = {},
): AttentionMonitorAPI {
  const config: AttentionConfig = {
    ...DEFAULT_ATTENTION_CONFIG,
    ...customConfig,
  };

  const [attentionState, setAttentionState] = useState<AttentionState>("idle");
  const [cameraStatus, setCameraStatus] = useState<CameraStatus>("idle");
  const [distractionCount, setDistractionCount] = useState(0);
  const [notificationCount, setNotificationCount] = useState(0);
  const [lastDistractionReason, setLastDistractionReason] =
    useState<DistractionReason | null>(null);
  const [lastDistractionMessage, setLastDistractionMessage] = useState<
    string | null
  >(null);
  const [distractionLog, setDistractionLog] = useState<DistractionRecord[]>([]);
  const [audioMuted, setAudioMuted] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const bgVideoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const faceLandmarkerRef = useRef<FaceLandmarker | null>(null);
  const detectionIntervalRef = useRef<number | null>(null);
  const tabCheckIntervalRef = useRef<number | null>(null);
  const audioNotificationRef = useRef(new AudioNotification());

  const configRef = useRef<AttentionConfig>(config);
  configRef.current = config;

  const isMonitoringRef = useRef(false);
  const sessionTokenRef = useRef(0);
  const sessionStartRef = useRef<number | null>(null);
  const cameraStatusRef = useRef<CameraStatus>("idle");
  const attentionStateRef = useRef<AttentionState>("idle");

  // Buffer terpisah agar sinyal tidak saling menimpa
  const noFaceStartRef = useRef<number>(0);
  const headPoseStartRef = useRef<number>(0);
  const drowsinessStartRef = useRef<number>(0);
  const distractingTabStartRef = useRef<number>(0);
  const lastNotificationTimeRef = useRef<number>(0);
  const lastVideoTimestampRef = useRef<number>(0);

  const canInspectTabs =
    typeof chrome !== "undefined" && Boolean(chrome.tabs?.query);

  // Ref metrik real-time untuk integrasi telemetri & preview
  const liveMetricsRef = useRef<LiveAttentionMetrics>({
    attentionState: "idle",
    cameraStatus: "idle",
    faceDetected: false,
    ear: null,
    headPose: null,
    lastReason: null,
    activeTabDomain: null,
    isActiveTabDistracting: false,
  });

  const distractionLogRef = useRef<DistractionRecord[]>([]);
  const distractionCountRef = useRef(0);
  const notificationCountRef = useRef(0);

  const onAttentionEventRef = useRef<(event: AttentionEvent) => void>(() => {});
  const onNotificationRef = useRef<
    (
      message: string,
      type: "warning" | "info" | "error",
      reason?: DistractionReason,
    ) => void
  >(() => {});

  const updateAttentionState = useCallback((next: AttentionState) => {
    attentionStateRef.current = next;
    liveMetricsRef.current.attentionState = next;
    setAttentionState(next);
  }, []);

  const updateCameraStatus = useCallback((next: CameraStatus) => {
    cameraStatusRef.current = next;
    liveMetricsRef.current.cameraStatus = next;
    setCameraStatus(next);
  }, []);

  const attachPreviewVideo = useCallback((el: HTMLVideoElement | null) => {
    videoRef.current = el;
    if (el && streamRef.current) {
      if (el.srcObject !== streamRef.current) {
        el.srcObject = streamRef.current;
      }
      void el.play().catch(() => {
        // autoplay preview ditangani browser
      });
    }
  }, []);

  const triggerDistraction = useCallback(
    (reason: DistractionReason, message: string) => {
      if (!isMonitoringRef.current) return;

      const now = Date.now();
      const cfg = configRef.current;

      // Terapkan cooldown agar tidak spam bunyi & notifikasi berulang
      if (now - lastNotificationTimeRef.current < cfg.notificationCooldownMs) {
        return;
      }

      noFaceStartRef.current = 0;
      headPoseStartRef.current = 0;
      drowsinessStartRef.current = 0;
      distractingTabStartRef.current = 0;
      lastNotificationTimeRef.current = now;

      liveMetricsRef.current.lastReason = reason;
      updateAttentionState("distracted");

      distractionCountRef.current += 1;
      notificationCountRef.current += 1;
      setDistractionCount(distractionCountRef.current);
      setNotificationCount(notificationCountRef.current);
      setLastDistractionReason(reason);
      setLastDistractionMessage(message);

      const record: DistractionRecord = { reason, message, timestamp: now };
      distractionLogRef.current = [...distractionLogRef.current, record];
      setDistractionLog(distractionLogRef.current);

      onAttentionEventRef.current({
        type: "distracted",
        timestamp: now,
        data: {
          reason,
          message,
          ear: liveMetricsRef.current.ear ?? undefined,
          headPose: liveMetricsRef.current.headPose ?? undefined,
        },
      });

      if (cfg.enableAudio !== false) {
        audioNotificationRef.current.playBeep();
      }
      if (cfg.enableNotifications !== false) {
        onNotificationRef.current(message, "warning", reason);
        if (
          typeof document !== "undefined" &&
          document.hidden &&
          "Notification" in window &&
          Notification.permission === "granted"
        ) {
          try {
            new Notification("AnchorPoint · Focus Drifted", {
              body: message,
              tag: "anchorpoint-attention",
            });
          } catch {
            // ignore notification errors
          }
        }
      }
    },
    [updateAttentionState],
  );

  const initializeFaceLandmarker = useCallback(async (): Promise<boolean> => {
    try {
      if (faceLandmarkerRef.current) return true;

      const wasmDir = resolveMediaPipeAssetUrl("mediapipe/wasm");
      const modelPath = resolveMediaPipeAssetUrl(
        "mediapipe/models/face_landmarker.task",
      );

      const vision = await FilesetResolver.forVisionTasks(wasmDir);
      try {
        faceLandmarkerRef.current = await FaceLandmarker.createFromOptions(
          vision,
          {
            baseOptions: {
              modelAssetPath: modelPath,
              delegate: "GPU",
            },
            runningMode: "VIDEO",
            numFaces: 1,
            outputFaceBlendshapes: true,
          },
        );
      } catch (gpuErr) {
        console.warn(
          "[AttentionMonitor] GPU delegate failed, falling back to CPU:",
          gpuErr,
        );
        faceLandmarkerRef.current = await FaceLandmarker.createFromOptions(
          vision,
          {
            baseOptions: {
              modelAssetPath: modelPath,
              delegate: "CPU",
            },
            runningMode: "VIDEO",
            numFaces: 1,
            outputFaceBlendshapes: true,
          },
        );
      }
      return true;
    } catch (err) {
      console.error("[AttentionMonitor] Failed to initialize FaceLandmarker:", err);
      setError(
        "Failed to load camera AI model. Falling back to tab-switch detection.",
      );
      return false;
    }
  }, []);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (bgVideoRef.current) {
      bgVideoRef.current.srcObject = null;
      bgVideoRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    liveMetricsRef.current.faceDetected = false;
    liveMetricsRef.current.ear = null;
    liveMetricsRef.current.headPose = null;
    updateCameraStatus("idle");
  }, [updateCameraStatus]);

  const setupCamera = useCallback(
    async (token: number): Promise<boolean> => {
      if (
        typeof navigator === "undefined" ||
        !navigator.mediaDevices?.getUserMedia
      ) {
        updateCameraStatus("error");
        setError(
          "Camera access is not supported on this device or browser. Tab-switch detection is active.",
        );
        return false;
      }

      try {
        updateCameraStatus("requesting");
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            width: { ideal: 640 },
            height: { ideal: 480 },
            facingMode: "user",
          },
          audio: false,
        });

        // Jika timer di-stop/pause saat prompt izin masih berlangsung, matikan stream seketika
        if (token !== sessionTokenRef.current || !isMonitoringRef.current) {
          stream.getTracks().forEach((track) => track.stop());
          updateCameraStatus("idle");
          return false;
        }

        const bgVideo = document.createElement("video");
        bgVideo.muted = true;
        bgVideo.playsInline = true;
        bgVideo.srcObject = stream;
        await bgVideo.play();

        if (token !== sessionTokenRef.current || !isMonitoringRef.current) {
          stream.getTracks().forEach((track) => track.stop());
          bgVideo.srcObject = null;
          updateCameraStatus("idle");
          return false;
        }

        streamRef.current = stream;
        bgVideoRef.current = bgVideo;

        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play().catch(() => {});
        }

        updateCameraStatus("active");
        setError(null);
        return true;
      } catch (err) {
        console.warn("[AttentionMonitor] Unable to access camera:", err);
        updateCameraStatus("error");
        setError(
          "Camera access denied or webcam not found. Tab-switch detection is active.",
        );
        return false;
      }
    },
    [updateCameraStatus],
  );

  const detectFrame = useCallback(() => {
    if (!isMonitoringRef.current) return;

    const video = bgVideoRef.current;
    const faceLandmarker = faceLandmarkerRef.current;
    if (!video || !faceLandmarker || cameraStatusRef.current !== "active") {
      return;
    }
    if (
      video.readyState < 2 ||
      video.videoWidth === 0 ||
      video.videoHeight === 0
    ) {
      return;
    }

    const now = Date.now();
    const cfg = configRef.current;
    const rawPerfNow = performance.now();
    const detectTs =
      rawPerfNow > lastVideoTimestampRef.current
        ? rawPerfNow
        : lastVideoTimestampRef.current + 1;
    lastVideoTimestampRef.current = detectTs;

    let results;
    try {
      results = faceLandmarker.detectForVideo(video, detectTs);
    } catch (err) {
      console.warn("[AttentionMonitor] Failed to detect camera frame:", err);
      return;
    }

    // 1. Cek keberadaan wajah (buffer > 4 detik)
    if (!results.faceLandmarks || results.faceLandmarks.length === 0) {
      liveMetricsRef.current.faceDetected = false;
      liveMetricsRef.current.ear = null;
      liveMetricsRef.current.headPose = null;
      headPoseStartRef.current = 0;
      drowsinessStartRef.current = 0;

      if (noFaceStartRef.current === 0) {
        noFaceStartRef.current = now;
      } else if (now - noFaceStartRef.current > cfg.distractionBufferMs) {
        triggerDistraction(
          "no_face",
          "Focus drifted! Return to your session. (No face detected)",
        );
      }
      return;
    }

    noFaceStartRef.current = 0;
    liveMetricsRef.current.faceDetected = true;

    const landmarks = results.faceLandmarks[0];
    const ear = calculateEyeAspectRatio(landmarks);
    const headPose = calculateHeadPoseAngles(landmarks);
    liveMetricsRef.current.ear = ear;
    liveMetricsRef.current.headPose = headPose;

    let anyDistractionPending = false;

    // 2. Cek kantuk / mata tertutup terus-menerus (> 3 detik, abaikan kedipan < maxBlinkDurationMs)
    if (ear < cfg.eyeAspectRatioThreshold) {
      anyDistractionPending = true;
      if (drowsinessStartRef.current === 0) {
        drowsinessStartRef.current = now;
      } else if (
        now - drowsinessStartRef.current > cfg.maxBlinkDurationMs &&
        now - drowsinessStartRef.current > cfg.drowsinessBufferMs
      ) {
        triggerDistraction(
          "drowsy",
          "Focus drifted! Return to your session. (Eyes closing / drowsy)",
        );
        return;
      }
    } else {
      drowsinessStartRef.current = 0;
    }

    // 3. Cek Head Pose (Yaw / Pitch > threshold terus-menerus > 4 detik)
    const yawExceeded = Math.abs(headPose.yaw) > cfg.headPoseThreshold;
    const pitchExceeded = Math.abs(headPose.pitch) > cfg.headPoseThreshold;
    if (yawExceeded || pitchExceeded) {
      anyDistractionPending = true;
      if (headPoseStartRef.current === 0) {
        headPoseStartRef.current = now;
      } else if (now - headPoseStartRef.current > cfg.distractionBufferMs) {
        const reason: DistractionReason = yawExceeded
          ? "head_turn"
          : "head_tilt";
        const detail = yawExceeded
          ? "Looking away from screen"
          : "Looking down too long";
        triggerDistraction(
          reason,
          `Focus drifted! Return to your session. (${detail})`,
        );
        return;
      }
    } else {
      headPoseStartRef.current = 0;
    }

    if (!anyDistractionPending && attentionStateRef.current !== "focused") {
      updateAttentionState("focused");
      liveMetricsRef.current.lastReason = null;
      onAttentionEventRef.current({
        type: "focused",
        timestamp: now,
        data: { ear, headPose },
      });
    }
  }, [triggerDistraction, updateAttentionState]);

  const detectFrameRef = useRef(detectFrame);
  detectFrameRef.current = detectFrame;

  const inspectActiveTab = useCallback(async () => {
    if (!isMonitoringRef.current || !canInspectTabs) return;

    try {
      const tabs = await chrome.tabs.query({
        active: true,
        lastFocusedWindow: true,
      });
      if (!isMonitoringRef.current) return;

      const tab = tabs[0];
      const cfg = configRef.current;
      const result = classifyTabActivity({
        url: tab?.url,
        title: tab?.title,
        distractingDomains: cfg.distractingDomains,
        productiveDomains: cfg.productiveDomains,
      });

      liveMetricsRef.current.activeTabDomain = result.domain;
      liveMetricsRef.current.isActiveTabDistracting =
        result.classification === "distracting";

      if (result.classification === "distracting") {
        const now = Date.now();
        if (distractingTabStartRef.current === 0) {
          distractingTabStartRef.current = now;
        } else if (
          now - distractingTabStartRef.current >= cfg.distractionBufferMs
        ) {
          const siteLabel = result.reasonLabel ?? "a distracting site";
          triggerDistraction(
            "tab_switch",
            `Focus drifted! Return to your session. (Opened ${siteLabel})`,
          );
        }
        return;
      }

      // Tab produktif / belajar (Docs, Notion, GitHub, PDF, dll.) atau tab netral: tidak diberi warning
      distractingTabStartRef.current = 0;
      if (
        cameraStatusRef.current !== "active" &&
        attentionStateRef.current !== "focused"
      ) {
        updateAttentionState("focused");
        liveMetricsRef.current.lastReason = null;
      }
    } catch {
      // ignore tab query errors
    }
  }, [canInspectTabs, triggerDistraction, updateAttentionState]);

  const inspectActiveTabRef = useRef(inspectActiveTab);
  inspectActiveTabRef.current = inspectActiveTab;

  const stopMonitoring = useCallback(() => {
    sessionTokenRef.current += 1;
    isMonitoringRef.current = false;

    if (detectionIntervalRef.current !== null) {
      window.clearInterval(detectionIntervalRef.current);
      detectionIntervalRef.current = null;
    }
    if (tabCheckIntervalRef.current !== null) {
      window.clearInterval(tabCheckIntervalRef.current);
      tabCheckIntervalRef.current = null;
    }

    stopCamera();
    noFaceStartRef.current = 0;
    headPoseStartRef.current = 0;
    drowsinessStartRef.current = 0;
    distractingTabStartRef.current = 0;
    liveMetricsRef.current.activeTabDomain = null;
    liveMetricsRef.current.isActiveTabDistracting = false;
    updateAttentionState("idle");
  }, [stopCamera, updateAttentionState]);

  const startMonitoring = useCallback(
    async (options: StartMonitoringOptions = {}) => {
      const useCamera = options.useCamera ?? true;

      if (isMonitoringRef.current) {
        return;
      }

      const token = sessionTokenRef.current + 1;
      sessionTokenRef.current = token;
      isMonitoringRef.current = true;
      sessionStartRef.current = Date.now();
      setError(null);

      if (canInspectTabs && tabCheckIntervalRef.current === null) {
        tabCheckIntervalRef.current = window.setInterval(() => {
          void inspectActiveTabRef.current();
        }, 1000);
      }

      if (!useCamera) {
        updateCameraStatus("idle");
        updateAttentionState("monitoring_no_camera");
        if (canInspectTabs) void inspectActiveTabRef.current();
        return;
      }

      updateAttentionState("monitoring");
      const [modelOk, cameraOk] = await Promise.all([
        initializeFaceLandmarker(),
        setupCamera(token),
      ]);

      if (token !== sessionTokenRef.current || !isMonitoringRef.current) {
        return;
      }

      if (modelOk && cameraOk) {
        const clampedFps = Math.max(
          5,
          Math.min(10, configRef.current.detectionFps || 8),
        );
        const intervalMs = Math.round(1000 / clampedFps);
        detectionIntervalRef.current = window.setInterval(() => {
          detectFrameRef.current();
        }, intervalMs);
      } else {
        // Fallback: kamera tidak tersedia/ditolak atau model gagal dimuat
        if (cameraOk) stopCamera();
        updateAttentionState("monitoring_no_camera");
      }

      if (canInspectTabs) void inspectActiveTabRef.current();
    },
    [
      canInspectTabs,
      initializeFaceLandmarker,
      setupCamera,
      stopCamera,
      updateAttentionState,
      updateCameraStatus,
    ],
  );

  // Deteksi tab cerdas: hanya beri warning jika tab yang dibuka adalah media sosial / daftar distraksi.
  // Membuka Google Docs, materi belajar, atau tab produktif lainnya tidak memicu warning.
  useEffect(() => {
    const onVisibilityChange = () => {
      if (!isMonitoringRef.current) return;
      if (canInspectTabs) {
        void inspectActiveTabRef.current();
        return;
      }
      if (!document.hidden && cameraStatusRef.current !== "active") {
        updateAttentionState("focused");
      }
    };

    const onWindowFocus = () => {
      if (!isMonitoringRef.current) return;
      if (canInspectTabs) {
        void inspectActiveTabRef.current();
        return;
      }
      if (cameraStatusRef.current !== "active") {
        updateAttentionState("focused");
      }
    };

    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("focus", onWindowFocus);

    const onTabActivated = () => {
      if (isMonitoringRef.current) void inspectActiveTabRef.current();
    };
    const onTabUpdated = (
      _tabId: number,
      changeInfo: { url?: string; status?: string },
    ) => {
      if (
        isMonitoringRef.current &&
        (changeInfo.url || changeInfo.status === "complete")
      ) {
        void inspectActiveTabRef.current();
      }
    };
    const onWindowFocusChanged = () => {
      if (isMonitoringRef.current) void inspectActiveTabRef.current();
    };

    if (canInspectTabs) {
      chrome.tabs.onActivated?.addListener(onTabActivated);
      chrome.tabs.onUpdated?.addListener(onTabUpdated);
      chrome.windows?.onFocusChanged?.addListener(onWindowFocusChanged);
    }

    return () => {
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("focus", onWindowFocus);
      if (canInspectTabs) {
        chrome.tabs.onActivated?.removeListener(onTabActivated);
        chrome.tabs.onUpdated?.removeListener(onTabUpdated);
        chrome.windows?.onFocusChanged?.removeListener(onWindowFocusChanged);
      }
    };
  }, [canInspectTabs, updateAttentionState]);

  useEffect(() => {
    return () => {
      stopMonitoring();
    };
  }, [stopMonitoring]);

  const toggleAudioMute = useCallback(() => {
    const nextMuted = !audioNotificationRef.current.getMuted();
    audioNotificationRef.current.setMuted(nextMuted);
    setAudioMuted(nextMuted);
    return nextMuted;
  }, []);

  const resetCounters = useCallback(() => {
    distractionCountRef.current = 0;
    notificationCountRef.current = 0;
    distractionLogRef.current = [];
    lastNotificationTimeRef.current = 0;
    sessionStartRef.current = isMonitoringRef.current ? Date.now() : null;
    setDistractionCount(0);
    setNotificationCount(0);
    setLastDistractionReason(null);
    setLastDistractionMessage(null);
    setDistractionLog([]);
  }, []);

  const getLiveMetrics = useCallback((): LiveAttentionMetrics => {
    return { ...liveMetricsRef.current };
  }, []);

  const getSessionSummary = useCallback((): SessionSummary => {
    const log = distractionLogRef.current;
    const breakdown: Partial<Record<DistractionReason, number>> = {};
    for (const item of log) {
      breakdown[item.reason] = (breakdown[item.reason] ?? 0) + 1;
    }

    const sessionDurationMs = sessionStartRef.current
      ? Math.max(0, Date.now() - sessionStartRef.current)
      : 0;
    const count = distractionCountRef.current;
    const focusEfficiency = Math.max(0, Math.min(100, 100 - count * 5));

    return {
      distractionCount: count,
      notificationCount: notificationCountRef.current,
      attentionState: attentionStateRef.current,
      cameraStatus: cameraStatusRef.current,
      hasCamera: cameraStatusRef.current === "active",
      distractionLog: [...log],
      breakdown,
      sessionDurationMs,
      focusEfficiency,
      timestamp: Date.now(),
    };
  }, []);

  return {
    attentionState,
    cameraStatus,
    distractionCount,
    notificationCount,
    lastDistractionReason,
    lastDistractionMessage,
    distractionLog,
    audioMuted,
    canInspectTabs,
    error,

    videoRef,
    canvasRef,
    attachPreviewVideo,

    startMonitoring,
    stopMonitoring,

    toggleAudioMute,
    isAudioMuted: () => audioNotificationRef.current.getMuted(),

    setOnAttentionEvent: (callback) => {
      onAttentionEventRef.current = callback;
    },
    setOnNotification: (callback) => {
      onNotificationRef.current = callback;
    },

    resetCounters,
    getLiveMetrics,
    getSessionSummary,
  };
}
