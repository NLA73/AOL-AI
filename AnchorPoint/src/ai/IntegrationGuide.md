# Panduan Integrasi AI Attention Monitoring

## Cara Mengintegrasikan ke Aplikasi AnchorPoint yang Sudah Ada

### Opsi 1: Integrasi ke FocusTimer Existing

Tambahkan AI monitoring ke komponen `FocusTimer.tsx` yang sudah ada:

```tsx
// Di FocusTimer.tsx, tambahkan import:
import { useAttentionMonitor } from './ai/useAttentionMonitor';
import { showNotification } from './ai/AttentionNotification';

// Di dalam komponen FocusTimer, tambahkan:
export function FocusTimer(props: FocusTimerProps) {
  // ... existing code ...
  
  // Inisialisasi AI monitor
  const attentionMonitor = useAttentionMonitor();
  const [distractionCount, setDistractionCount] = useState(0);
  
  // Integrasi dengan timer lifecycle
  useEffect(() => {
    if (props.running && props.phase === 'focus') {
      // Start AI monitoring saat timer fokus berjalan
      const startAI = async () => {
        try {
          await attentionMonitor.startMonitoring();
          showNotification('AI monitoring aktif untuk sesi fokus', 'info');
        } catch (error) {
          console.warn('AI monitoring fallback:', error);
        }
      };
      startAI();
    } else {
      // Stop AI monitoring saat timer berhenti atau break
      attentionMonitor.stopMonitoring();
    }
  }, [props.running, props.phase]);
  
  // Setup event handlers
  useEffect(() => {
    attentionMonitor.setOnAttentionEvent((event) => {
      if (event.type === 'distracted' && props.running) {
        setDistractionCount(prev => prev + 1);
        // Anda bisa trigger nudge engine yang sudah ada
        if (props.onDeviceNote) {
          props.onDeviceNote({
            title: 'Fokus Teralihkan',
            subtitle: event.data.message || 'Kembali ke tugas Anda'
          });
        }
      }
    });
  }, [attentionMonitor, props.running]);
  
  // Di return JSX, tambahkan status badge:
  return (
    <div className="relative">
      {/* Existing timer UI */}
      
      {/* AI Status Badge */}
      {props.running && props.phase === 'focus' && (
        <div className="absolute top-4 left-4 z-10">
          <div className="flex items-center gap-2 px-3 py-1.5 bg-gray-800/80 backdrop-blur-sm rounded-full">
            <div className={`w-2 h-2 rounded-full ${
              attentionMonitor.attentionState === 'focused' ? 'bg-green-500' :
              attentionMonitor.attentionState === 'distracted' ? 'bg-red-500' :
              'bg-blue-500'
            }`} />
            <span className="text-xs font-medium text-white">
              AI: {attentionMonitor.attentionState === 'focused' ? 'FOKUS' : 'MONITORING'}
            </span>
            {distractionCount > 0 && (
              <span className="text-xs text-gray-300 ml-2">
                Gangguan: {distractionCount}x
              </span>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
```

### Opsi 2: Tambahkan Route Baru untuk AI Demo

Tambahkan route/menu baru di App.tsx untuk AI monitoring demo:

```tsx
// Di App.tsx, update NAV array:
export type NavKey = "home" | "todo" | "timer" | "insights" | "settings" | "ai-demo";

export const NAV: { key: NavKey; label: string; icon: string }[] = [
  { key: "home", label: "Home", icon: "⌂" },
  { key: "todo", label: "To-Do List", icon: "☰" },
  { key: "timer", label: "Focus Timer", icon: "◔" },
  { key: "insights", label: "Insights", icon: "▥" },
  { key: "settings", label: "Settings", icon: "⚙" },
  { key: "ai-demo", label: "AI Demo", icon: "🤖" }, // Tambahkan menu baru
];

// Di App.tsx render function, tambahkan case untuk ai-demo:
{activeNav === 'ai-demo' && <AIAttentionDemo />}
```

### Opsi 3: Integrasi dengan Nudge Engine yang Sudah Ada

Integrasikan AI detection dengan nudge engine yang sudah ada di `nudge/nudgeEngine.ts`:

```typescript
// Di nudgeEngine.ts, tambahkan fungsi untuk AI-based drift detection:
export function evaluateAIDrift(
  state: NudgeEngineState,
  aiSample: AiAnalysisSample, // Gunakan tipe dari focusTelemetry.ts
  ctx: { taskTitle?: string; remainingSeconds: number; driftAfterSec?: number },
): { state: NudgeEngineState; nudge: NudgePayload | null } {
  
  if (aiSample.state !== 'focused' && aiSample.focusScore < 60) {
    // AI mendeteksi user tidak fokus
    const now = aiSample.timestamp;
    const sampleSec = aiSample.durationSec || 5;
    const needed = Math.max(1, Math.round(
      clampDriftAfterSec(ctx.driftAfterSec ?? DEFAULT_DRIFT_AFTER_SEC) / sampleSec
    ));
    
    // Logika yang sama dengan evaluateNudge, tapi berdasarkan AI sample
    return registerDrift(
      state,
      now,
      { kind: "state", state: aiSample.state, secsOff: sampleSec * needed },
      ctx
    );
  }
  
  return { state: { ...state, streak: 0 }, nudge: null };
}
```

### Opsi 4: Hybrid System (AI + Existing Nudge)

Gabungkan deteksi AI dengan sistem nudge yang sudah ada:

```typescript
// Hook hybrid yang menggabungkan keduanya
export function useHybridAttentionMonitor() {
  const aiMonitor = useAttentionMonitor();
  const [nudgeState, setNudgeState] = useState(createNudgeEngineState());
  
  // Combine AI events with nudge engine
  useEffect(() => {
    aiMonitor.setOnAttentionEvent((event) => {
      if (event.type === 'distracted') {
        // Feed ke nudge engine
        const result = evaluateAIDrift(
          nudgeState,
          {
            id: `ai-${Date.now()}`,
            timestamp: event.timestamp,
            dateIso: new Date().toISOString().split('T')[0],
            dayLabel: '',
            cameraGazeScore: 0,
            screenRelevance: 0,
            focusScore: event.data.reason === 'no_face' ? 10 : 40,
            state: 'distracted',
            durationSec: 5,
          },
          { remainingSeconds: 0 }
        );
        
        setNudgeState(result.state);
        if (result.nudge) {
          // Trigger nudge yang sudah ada
          showNudge(result.nudge);
        }
      }
    });
  }, [aiMonitor, nudgeState]);
  
  return {
    aiMonitor,
    nudgeState,
    startMonitoring: aiMonitor.startMonitoring,
    stopMonitoring: aiMonitor.stopMonitoring,
  };
}
```

## File yang Perlu Diperbarui

### 1. Update `package.json` untuk Dependensi Baru
Pastikan `@mediapipe/tasks-vision` sudah ada di dependencies.

### 2. Tambahkan Model MediaPipe
Download model dan WASM files ke `public/mediapipe/`:
```
public/mediapipe/
├── models/
│   └── face_landmarker.task
└── wasm/
    ├── vision_wasm_internal.js
    ├── vision_wasm_internal.wasm
    ├── vision_wasm_module_internal.js
    └── vision_wasm_module_internal.wasm
```

### 3. Update Type Definitions
Jika perlu, update type definitions di `src/types/` untuk mendukung AI types.

## Error Handling & Fallback

Sistem dirancang untuk graceful degradation:

1. **Camera tidak tersedia/ditolak**: Gunakan tab visibility detection
2. **MediaPipe gagal load**: Fallback ke basic distraction detection
3. **Web Audio API tidak tersedia**: Hanya notifikasi visual
4. **Performance issues**: Otomatis turunkan FPS detection

## Performance Considerations

1. **GPU Acceleration**: MediaPipe menggunakan WebGL/WebGPU
2. **Throttled Processing**: Default 8 FPS untuk menghemat CPU
3. **Automatic Cleanup**: Resource dibersihkan saat komponen unmount
4. **Memory Management**: Tidak ada memory leak

## Testing Integration

```typescript
// Test tanpa kamera
const monitor = useAttentionMonitor();
await monitor.startMonitoring(); // Should work without camera

// Test event handling
monitor.setOnAttentionEvent((event) => {
  console.log('AI Event:', event);
});

// Test session summary
const summary = monitor.getSessionSummary();
expect(summary).toHaveProperty('distractionCount');
expect(summary).toHaveProperty('cameraStatus');
```

## Deployment Notes

1. **HTTPS Required**: Kamera hanya bekerja di HTTPS (kecuali localhost)
2. **Browser Support**: Chrome/Edge full support, Firefox/Safari partial
3. **File Size**: Model file ~10MB, di-cache oleh browser
4. **Privacy**: Semua data diproses lokal, tidak ada network request

## Contoh Integrasi Lengkap

Lihat file-file di `src/ai/` untuk contoh implementasi lengkap:
- `useAttentionMonitor.ts` - Core hook
- `StudyTimer.tsx` - Komponen timer lengkap
- `FocusTimerIntegrationExample.tsx` - Contoh integrasi dengan existing
- `DemoApp.tsx` - Demo aplikasi lengkap