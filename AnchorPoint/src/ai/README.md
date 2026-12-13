# AI Attention Monitoring System

Sistem monitoring fokus berbasis AI untuk Study Timer yang berjalan sepenuhnya di client-side.

## Fitur Utama

1. **Computer Vision AI** - Deteksi wajah, head pose, dan eye aspect ratio menggunakan MediaPipe FaceLandmarker
2. **Multi-Signal Detection** - Deteksi berbagai jenis gangguan fokus:
   - Wajah tidak terdeteksi (meninggalkan meja)
   - Head pose menoleh/menunduk (melihat HP/ke arah lain)
   - Mata tertutup terlalu lama (mengantuk)
   - Tab/window switching
3. **Real-time Notification** - Notifikasi visual dan audio saat terdeteksi gangguan
4. **Privacy-First** - Semua pemrosesan dilakukan lokal di browser, tanpa data dikirim ke server
5. **Graceful Fallback** - Tetap berfungsi tanpa kamera menggunakan tab visibility detection

## Komponen Utama

### 1. `useAttentionMonitor` Hook
Hook React utama yang menangani semua logika monitoring.

```typescript
import { useAttentionMonitor } from './useAttentionMonitor';

function MyComponent() {
  const attentionMonitor = useAttentionMonitor({
    detectionFps: 8,                    // FPS untuk deteksi
    distractionBufferMs: 4000,          // Buffer 4 detik sebelum notifikasi
    headPoseThreshold: 25,              // Threshold sudut kepala
    eyeAspectRatioThreshold: 0.2,       // Threshold EAR untuk mata tertutup
    notificationCooldownMs: 10000,      // Cooldown notifikasi 10 detik
  });

  // Gunakan di timer lifecycle
  const startTimer = async () => {
    await attentionMonitor.startMonitoring();
  };

  const stopTimer = () => {
    attentionMonitor.stopMonitoring();
  };

  // Setup callbacks
  useEffect(() => {
    attentionMonitor.setOnAttentionEvent((event) => {
      console.log('Attention event:', event);
    });

    attentionMonitor.setOnNotification((message, type) => {
      // Tampilkan notifikasi ke user
      showToast(message, type);
    });
  }, [attentionMonitor]);
}
```

### 2. `StudyTimer` Component
Komponen timer siap pakai yang sudah terintegrasi dengan AI monitoring.

```tsx
import { StudyTimer } from './StudyTimer';

function App() {
  return (
    <div className="app">
      <StudyTimer />
    </div>
  );
}
```

### 3. `AttentionNotification` Component
Sistem notifikasi toast untuk menampilkan alert dari AI monitoring.

## Integrasi dengan Timer yang Sudah Ada

Jika Anda sudah memiliki komponen timer, berikut cara mengintegrasikannya:

```tsx
import { useAttentionMonitor } from './ai/useAttentionMonitor';
import { showNotification } from './ai/AttentionNotification';

function ExistingTimer() {
  const [isRunning, setIsRunning] = useState(false);
  const attentionMonitor = useAttentionMonitor();

  // Integrasi dengan timer lifecycle
  const handleStartTimer = async () => {
    setIsRunning(true);
    
    // Start AI monitoring
    try {
      await attentionMonitor.startMonitoring();
      showNotification('Monitoring AI dimulai', 'info');
    } catch (error) {
      console.error('Camera access failed, using fallback');
      showNotification('Monitoring tanpa kamera aktif', 'info');
    }
  };

  const handlePauseTimer = () => {
    setIsRunning(false);
    attentionMonitor.stopMonitoring();
    showNotification('Monitoring dijeda', 'info');
  };

  const handleResetTimer = () => {
    setIsRunning(false);
    attentionMonitor.stopMonitoring();
    attentionMonitor.resetCounters();
  };

  // Setup event handlers
  useEffect(() => {
    attentionMonitor.setOnAttentionEvent((event) => {
      if (event.type === 'distracted' && isRunning) {
        // Log distraction untuk analytics
        logDistraction(event.data.reason, event.data.message);
      }
    });

    attentionMonitor.setOnNotification((message, type) => {
      // Integrasi dengan sistem notifikasi yang sudah ada
      yourNotificationSystem.show(message, type);
    });
  }, [attentionMonitor, isRunning]);

  // Render camera preview (opsional)
  const renderCameraPreview = () => (
    <div className="camera-preview">
      <video ref={attentionMonitor.videoRef} autoPlay playsInline muted />
      <div className="status-badge">
        Status: {attentionMonitor.attentionState}
      </div>
    </div>
  );

  return (
    <div>
      {/* Timer UI yang sudah ada */}
      <button onClick={handleStartTimer}>Start</button>
      <button onClick={handlePauseTimer}>Pause</button>
      <button onClick={handleResetTimer}>Reset</button>
      
      {/* Camera preview (opsional) */}
      {isRunning && renderCameraPreview()}
      
      {/* Session summary */}
      {!isRunning && attentionMonitor.distractionCount > 0 && (
        <div className="session-summary">
          <h3>Ringkasan Sesi</h3>
          <p>Gangguan terdeteksi: {attentionMonitor.distractionCount}x</p>
        </div>
      )}
    </div>
  );
}
```

## Konfigurasi

### Konfigurasi Default
```typescript
const DEFAULT_CONFIG = {
  detectionFps: 8,              // 8 FPS (ringan untuk CPU)
  distractionBufferMs: 4000,    // 4 detik buffer
  drowsinessBufferMs: 3000,     // 3 detik untuk deteksi kantuk
  headPoseThreshold: 25,        // 25 derajat threshold
  eyeAspectRatioThreshold: 0.2, // EAR threshold untuk mata tertutup
  notificationCooldownMs: 10000,// 10 detik cooldown
  maxBlinkDurationMs: 1000,     // 1 detik maksimal berkedip normal
};
```

### Custom Configuration
```typescript
const attentionMonitor = useAttentionMonitor({
  detectionFps: 5,              // Lebih ringan untuk perangkat rendah
  distractionBufferMs: 6000,    // 6 detik buffer (kurang sensitif)
  headPoseThreshold: 30,        // Lebih toleran terhadap gerakan kepala
});
```

## Error Handling

Sistem memiliki built-in error handling untuk berbagai skenario:

1. **Camera Access Denied** - Fallback ke tab visibility detection
2. **No Webcam Available** - Tetap berfungsi tanpa kamera
3. **MediaPipe Load Failed** - Fallback ke basic detection
4. **Web Audio API Unavailable** - Notifikasi visual saja

```typescript
// Cek error state
if (attentionMonitor.error) {
  console.error('Monitoring error:', attentionMonitor.error);
  // Tampilkan fallback UI
}

// Cek camera status
if (attentionMonitor.cameraStatus === 'error') {
  // Kamera tidak tersedia, gunakan mode tanpa kamera
}
```

## Performance Considerations

1. **GPU Acceleration** - MediaPipe menggunakan WebGL/WebGPU untuk inferensi cepat
2. **Throttled Detection** - Default 8 FPS untuk menghemat CPU
3. **Automatic Cleanup** - Stream kamera dihentikan otomatis saat timer berhenti
4. **Memory Management** - Semua resource dibersihkan saat komponen unmount

## Browser Support

- **Chrome/Edge**: Full support (WebGL, Web Audio API, MediaStream)
- **Firefox**: Full support
- **Safari**: Support dengan beberapa batasan (perlu https untuk kamera)
- **Mobile**: Support terbatas (bergantung pada performa perangkat)

## Persyaratan MediaPipe

Pastikan file model dan WASM tersedia di:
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

File model dapat di-download dari [MediaPipe Model Zoo](https://developers.google.com/mediapipe/solutions/vision/face_landmarker#models).

## Testing

```typescript
// Test tanpa kamera
const attentionMonitor = useAttentionMonitor();
attentionMonitor.startMonitoring(); // Akan fallback ke tab detection

// Test dengan mock events
attentionMonitor.setOnAttentionEvent((event) => {
  // Verify event structure
  expect(event.type).toBeOneOf(['focused', 'distracted', 'error']);
});

// Test session summary
const summary = attentionMonitor.getSessionSummary();
expect(summary).toHaveProperty('distractionCount');
expect(summary).toHaveProperty('cameraStatus');
```

## Troubleshooting

### 1. Camera Tidak Bekerja
- Pastikan situs menggunakan HTTPS (kecuali localhost)
- Periksa izin kamera di browser
- Coba browser lain untuk debugging

### 2. AI Detection Tidak Akurat
- Perbaiki pencahayaan ruangan
- Posisikan kamera setinggi mata
- Kurangi jarak dengan kamera

### 3. Performance Issues
- Kurangi `detectionFps` menjadi 5
- Nonaktifkan preview kamera jika tidak perlu
- Pastikan tidak ada aplikasi lain yang menggunakan GPU berat

## Lisensi

Sistem ini menggunakan MediaPipe yang berlisensi Apache 2.0. Pastikan compliance dengan ketentuan lisensi yang berlaku.