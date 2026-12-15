import { FaceLandmarker, FilesetResolver } from "@mediapipe/tasks-vision";
import type { AttentionState } from "./focusTelemetry";
import { classifyTabActivity } from "./tabClassifier";

export interface ScreenContextInput {
  urlOrDomain: string;
  isTabVisible: boolean;
  distractingDomains: string[];
  /** True ketika ekstensi dapat membaca URL tab aktif saat ini. */
  canInspectTab?: boolean;
}

function resolveExtensionAssetUrl(relativePath: string): string {
  const cleanPath = relativePath.replace(/^\/+/, "");
  if (typeof chrome !== "undefined" && chrome.runtime?.getURL) {
    return chrome.runtime.getURL(cleanPath);
  }
  return `./${cleanPath}`;
}

export class LocalAttentionAnalyzer {
  private landmarker: FaceLandmarker | null = null;

  async init() {
    if (this.landmarker) return;

    const wasmDir = resolveExtensionAssetUrl("mediapipe/wasm");
    const modelPath = resolveExtensionAssetUrl(
      "mediapipe/models/face_landmarker.task",
    );

    const vision = await FilesetResolver.forVisionTasks(wasmDir);

    this.landmarker = await FaceLandmarker.createFromOptions(vision, {
      baseOptions: {
        modelAssetPath: modelPath,
        delegate: "GPU",
      },
      runningMode: "VIDEO",
      numFaces: 1,
      outputFaceBlendshapes: true,
    });
  }

  analyzeCameraFrame(
    video: HTMLVideoElement,
    timestampMs: number,
  ): {
    faceDetected: boolean;
    cameraGazeScore: number;
  } {
    if (!this.landmarker || video.readyState < 2) {
      return { faceDetected: false, cameraGazeScore: 0 };
    }

    const result = this.landmarker.detectForVideo(video, timestampMs);
    const hasFace = Boolean(
      result.faceLandmarks && result.faceLandmarks.length > 0,
    );

    if (!hasFace) {
      return { faceDetected: false, cameraGazeScore: 0 };
    }

    const categories = result.faceBlendshapes?.[0]?.categories ?? [];
    const lookAwayScore = categories
      .filter((c) =>
        [
          "eyeLookOutLeft",
          "eyeLookOutRight",
          "eyeLookDownLeft",
          "eyeLookDownRight",
        ].includes(c.categoryName),
      )
      .reduce((max, c) => Math.max(max, c.score), 0);

    const gazeScore = Math.max(
      0,
      Math.min(100, Math.round((1 - lookAwayScore) * 100)),
    );
    return { faceDetected: true, cameraGazeScore: gazeScore };
  }

  evaluateScreenRelevance(screen: ScreenContextInput): number {
    // Dalam mode web biasa (bukan ekstensi), tab tersembunyi tidak bisa dibaca URL-nya;
    // jangan langsung anggap user teralihkan karena bisa saja membuka Docs / materi belajar.
    if (!screen.isTabVisible && !screen.canInspectTab) {
      return 85;
    }

    const result = classifyTabActivity({
      url: screen.urlOrDomain,
      distractingDomains: screen.distractingDomains,
    });

    if (result.classification === "distracting") return 15;
    if (result.classification === "productive") return 100;
    return 85;
  }

  fuseSignals(params: {
    faceDetected: boolean;
    cameraGazeScore: number;
    screenRelevance: number;
    cameraEnabled: boolean;
    minFocusScore?: number;
  }): { focusScore: number; state: AttentionState } {
    if (params.cameraEnabled && !params.faceDetected) {
      return { focusScore: 10, state: "away" };
    }

    const focusScore = params.cameraEnabled
      ? Math.round(params.cameraGazeScore * 0.6 + params.screenRelevance * 0.4)
      : params.screenRelevance;

    if (params.screenRelevance <= 20) {
      return { focusScore, state: "distracted" };
    }
    if (focusScore < (params.minFocusScore ?? 60)) {
      return { focusScore, state: "zoning_out" };
    }
    return { focusScore, state: "focused" };
  }
}
