import React, { useState } from 'react';
import { StudyTimer } from './StudyTimer';
import { FocusTimerWithAI, useFocusTimerAI } from './FocusTimerIntegrationExample';
import { showNotification } from './AttentionNotification';

// Demo app untuk menunjukkan berbagai cara integrasi
export function AIAttentionDemoApp() {
  const [demoMode, setDemoMode] = useState<'full' | 'integrated' | 'hook'>('full');
  const [showTips, setShowTips] = useState(true);

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-50 to-gray-100 p-4 md:p-8">
      <div className="max-w-6xl mx-auto">
        {/* Header */}
        <header className="mb-8 md:mb-12">
          <h1 className="text-3xl md:text-4xl font-bold text-gray-800 mb-2">
            🎯 AI Attention Monitoring Demo
          </h1>
          <p className="text-gray-600">
            Sistem monitoring fokus berbasis AI yang berjalan 100% di browser Anda.
            Tidak ada data yang dikirim ke server - semua diproses lokal.
          </p>
        </header>

        {/* Demo Mode Selector */}
        <div className="mb-8 p-6 bg-white rounded-xl shadow-sm border border-gray-200">
          <div className="flex flex-wrap gap-4 items-center justify-between mb-6">
            <div>
              <h2 className="text-lg font-semibold text-gray-800 mb-1">Pilih Mode Demo</h2>
              <p className="text-sm text-gray-600">
                Lihat berbagai cara mengintegrasikan AI monitoring ke aplikasi Anda
              </p>
            </div>
            
            <div className="flex gap-2">
              <button
                onClick={() => setDemoMode('full')}
                className={`px-4 py-2 rounded-lg font-medium transition-colors ${
                  demoMode === 'full'
                    ? 'bg-blue-600 text-white'
                    : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                }`}
              >
                🎯 Full Study Timer
              </button>
              <button
                onClick={() => setDemoMode('integrated')}
                className={`px-4 py-2 rounded-lg font-medium transition-colors ${
                  demoMode === 'integrated'
                    ? 'bg-blue-600 text-white'
                    : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                }`}
              >
                🔌 Integration Example
              </button>
              <button
                onClick={() => setDemoMode('hook')}
                className={`px-4 py-2 rounded-lg font-medium transition-colors ${
                  demoMode === 'hook'
                    ? 'bg-blue-600 text-white'
                    : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                }`}
              >
                ⚛️ Hook Only
              </button>
            </div>
          </div>

          {/* Tips Panel */}
          {showTips && (
            <div className="mb-6 p-4 bg-blue-50 border border-blue-200 rounded-lg">
              <div className="flex items-start justify-between">
                <div className="flex-1">
                  <div className="font-medium text-blue-800 mb-1">Tips Demo:</div>
                  <ul className="text-sm text-blue-700 space-y-1">
                    <li>• Izinkan akses kamera untuk pengalaman lengkap (opsional)</li>
                    <li>• Coba pindah tab/buka aplikasi lain saat timer berjalan</li>
                    <li>• Menjauhlah dari kamera atau menoleh untuk trigger detection</li>
                    <li>• Semua pemrosesan dilakukan lokal di browser Anda</li>
                  </ul>
                </div>
                <button
                  onClick={() => setShowTips(false)}
                  className="text-blue-600 hover:text-blue-800 ml-4"
                >
                  ✕
                </button>
              </div>
            </div>
          )}

          {/* Feature Highlights */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="p-4 bg-gradient-to-br from-green-50 to-emerald-50 rounded-lg border border-green-200">
              <div className="text-green-600 text-lg mb-2">👁️ Computer Vision</div>
              <div className="text-sm text-green-700">
                Deteksi wajah, head pose, dan eye aspect ratio menggunakan MediaPipe
              </div>
            </div>
            <div className="p-4 bg-gradient-to-br from-purple-50 to-violet-50 rounded-lg border border-purple-200">
              <div className="text-purple-600 text-lg mb-2">🔒 Privacy First</div>
              <div className="text-sm text-purple-700">
                100% client-side processing. Tidak ada data dikirim ke server.
              </div>
            </div>
            <div className="p-4 bg-gradient-to-br from-amber-50 to-orange-50 rounded-lg border border-amber-200">
              <div className="text-amber-600 text-lg mb-2">🎯 Smart Detection</div>
              <div className="text-sm text-amber-700">
                Deteksi berbagai jenis gangguan fokus dengan buffer time untuk mengurangi false alarm
              </div>
            </div>
          </div>
        </div>

        {/* Demo Content */}
        <div className="mb-12">
          {demoMode === 'full' && (
            <div>
              <div className="mb-6">
                <h2 className="text-2xl font-bold text-gray-800 mb-2">🎯 Full Study Timer dengan AI</h2>
                <p className="text-gray-600 mb-4">
                  Komponen timer lengkap dengan semua fitur AI monitoring terintegrasi.
                  Cocok untuk aplikasi baru atau replace komponen timer yang sudah ada.
                </p>
              </div>
              <div className="bg-white rounded-xl shadow-lg border border-gray-200 overflow-hidden">
                <StudyTimer />
              </div>
            </div>
          )}

          {demoMode === 'integrated' && (
            <div>
              <div className="mb-6">
                <h2 className="text-2xl font-bold text-gray-800 mb-2">🔌 Integrasi dengan Timer Existing</h2>
                <p className="text-gray-600 mb-4">
                  Contoh bagaimana mengintegrasikan AI monitoring ke komponen timer yang sudah ada.
                  Hanya tambahkan wrapper component tanpa mengubah logika timer utama.
                </p>
              </div>
              <div className="bg-white rounded-xl shadow-lg border border-gray-200 p-6">
                {/* Mock timer untuk demonstrasi */}
                <MockTimerWithIntegration />
              </div>
            </div>
          )}

          {demoMode === 'hook' && (
            <div>
              <div className="mb-6">
                <h2 className="text-2xl font-bold text-gray-800 mb-2">⚛️ Hook-Only Integration</h2>
                <p className="text-gray-600 mb-4">
                  Integrasi paling fleksibel menggunakan custom hook. Cocok untuk aplikasi
                  dengan arsitektur yang kompleks atau kebutuhan kustom.
                </p>
              </div>
              <div className="bg-white rounded-xl shadow-lg border border-gray-200 p-6">
                <HookOnlyDemo />
              </div>
            </div>
          )}
        </div>

        {/* Technical Details */}
        <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6 mb-8">
          <h2 className="text-xl font-bold text-gray-800 mb-4">🛠️ Detail Teknis</h2>
          
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <h3 className="font-semibold text-gray-700 mb-3">Teknologi yang Digunakan</h3>
              <ul className="space-y-2">
                <li className="flex items-center gap-2">
                  <div className="w-2 h-2 bg-blue-500 rounded-full"></div>
                  <span className="text-sm">@mediapipe/tasks-vision 1.4.0</span>
                </li>
                <li className="flex items-center gap-2">
                  <div className="w-2 h-2 bg-blue-500 rounded-full"></div>
                  <span className="text-sm">Web Audio API untuk notifikasi audio</span>
                </li>
                <li className="flex items-center gap-2">
                  <div className="w-2 h-2 bg-blue-500 rounded-full"></div>
                  <span className="text-sm">React Hooks untuk state management</span>
                </li>
                <li className="flex items-center gap-2">
                  <div className="w-2 h-2 bg-blue-500 rounded-full"></div>
                  <span className="text-sm">TypeScript untuk type safety</span>
                </li>
              </ul>
            </div>
            
            <div>
              <h3 className="font-semibold text-gray-700 mb-3">Deteksi yang Didukung</h3>
              <ul className="space-y-2">
                <li className="flex items-center gap-2">
                  <div className="w-2 h-2 bg-green-500 rounded-full"></div>
                  <span className="text-sm">Face detection & head pose estimation</span>
                </li>
                <li className="flex items-center gap-2">
                  <div className="w-2 h-2 bg-green-500 rounded-full"></div>
                  <span className="text-sm">Eye aspect ratio (EAR) untuk deteksi kantuk</span>
                </li>
                <li className="flex items-center gap-2">
                  <div className="w-2 h-2 bg-green-500 rounded-full"></div>
                  <span className="text-sm">Tab/window switching detection</span>
                </li>
                <li className="flex items-center gap-2">
                  <div className="w-2 h-2 bg-green-500 rounded-full"></div>
                  <span className="text-sm">Smart buffer time untuk mengurangi false positive</span>
                </li>
              </ul>
            </div>
          </div>
        </div>

        {/* CTA untuk implementasi */}
        <div className="bg-gradient-to-r from-blue-600 to-indigo-600 rounded-xl p-8 text-white">
          <div className="max-w-2xl">
            <h2 className="text-2xl font-bold mb-4">Siap Integrasikan ke Aplikasi Anda?</h2>
            <p className="mb-6 opacity-90">
              Sistem ini mudah diintegrasikan ke aplikasi React/TypeScript yang sudah ada.
              Pilih mode integrasi yang sesuai dengan kebutuhan Anda.
            </p>
            <div className="flex flex-wrap gap-4">
              <button
                onClick={() => {
                  showNotification('Check README.md untuk dokumentasi lengkap!', 'info');
                }}
                className="px-6 py-3 bg-white text-blue-600 font-semibold rounded-lg hover:bg-gray-100 transition-colors"
              >
                📚 Lihat Dokumentasi
              </button>
              <button
                onClick={() => {
                  showNotification('File implementasi tersedia di /src/ai/', 'info');
                }}
                className="px-6 py-3 bg-blue-700 text-white font-semibold rounded-lg hover:bg-blue-800 transition-colors"
              >
                💻 Lihat Source Code
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// Mock timer untuk demonstrasi integrasi
function MockTimerWithIntegration() {
  const [running, setRunning] = useState(false);
  const [remainingSeconds, setRemainingSeconds] = useState(1500); // 25 menit
  const [phase, setPhase] = useState<'focus' | 'break'>('focus');
  const [taskTitle, setTaskTitle] = useState('Belajar Machine Learning');

  const handleStart = () => {
    setRunning(true);
    // Timer countdown logic akan di sini
  };

  const handleStop = () => {
    setRunning(false);
  };

  const handleComplete = () => {
    setRunning(false);
    setPhase('break');
    setRemainingSeconds(300); // 5 menit break
  };

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  return (
    <div>
      <div className="mb-6">
        <h3 className="text-lg font-semibold text-gray-800 mb-2">Timer Mock dengan AI Integration</h3>
        <p className="text-sm text-gray-600 mb-4">
          Timer existing dengan wrapper AI monitoring. Perhatikan status AI di badge atas kiri.
        </p>
      </div>

      {/* Timer display */}
      <div className="flex items-center justify-between mb-6 p-4 bg-gray-50 rounded-lg">
        <div>
          <div className="text-3xl font-bold text-gray-800">{formatTime(remainingSeconds)}</div>
          <div className="text-sm text-gray-600 mt-1">
            {phase === 'focus' ? 'Fokus Session' : 'Break Time'} • {taskTitle}
          </div>
        </div>
        
        <div className="flex gap-2">
          {!running ? (
            <button
              onClick={handleStart}
              className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
            >
              Start Timer
            </button>
          ) : (
            <>
              <button
                onClick={handleStop}
                className="px-4 py-2 bg-gray-500 text-white rounded-lg hover:bg-gray-600"
              >
                Stop
              </button>
              <button
                onClick={handleComplete}
                className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700"
              >
                Selesai
              </button>
            </>
          )}
        </div>
      </div>

      {/* AI Integration Wrapper */}
      <FocusTimerWithAI
        running={running}
        remainingSeconds={remainingSeconds}
        phase={phase}
        selectedTaskTitle={taskTitle}
        onDistractionDetected={(count) => {
          console.log(`Distractions: ${count}`);
        }}
        onSessionSummary={(summary) => {
          showNotification(
            `Sesi selesai! ${summary.distractionCount} gangguan terdeteksi. Efisiensi: ${summary.focusEfficiency.toFixed(0)}%`,
            'info'
          );
        }}
      />

      {/* Task selector */}
      <div className="mt-6">
        <label className="block text-sm font-medium text-gray-700 mb-2">
          Pilih Task untuk Demo:
        </label>
        <div className="flex gap-2">
          {['Belajar Machine Learning', 'Baca Research Paper', 'Kerjakan Coding Challenge', 'Review Meeting Notes'].map((task) => (
            <button
              key={task}
              onClick={() => setTaskTitle(task)}
              className={`px-3 py-1.5 text-sm rounded-lg transition-colors ${
                taskTitle === task
                  ? 'bg-blue-100 text-blue-700 border border-blue-300'
                  : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
              }`}
            >
              {task}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

// Hook-only demo
function HookOnlyDemo() {
  const [running, setRunning] = useState(false);
  const [distractions, setDistractions] = useState(0);
  const aiMonitor = useFocusTimerAI();

  const handleStart = async () => {
    setRunning(true);
    const hasCamera = await aiMonitor.startMonitoring('Demo Session');
    
    aiMonitor.setOnAttentionEvent((event) => {
      if (event.type === 'distracted') {
        setDistractions(prev => prev + 1);
        console.log('Distraction detected:', event.data);
      }
    });

    aiMonitor.setOnNotification((message, type) => {
      showNotification(`[Hook Demo] ${message}`, type);
    });
  };

  const handleStop = () => {
    setRunning(false);
    aiMonitor.stopMonitoring();
    
    const stats = aiMonitor.getSessionStats();
    showNotification(
      `Session stats: ${stats.distractionCount} distractions, ${stats.notificationCount} notifications`,
      'info'
    );
  };

  return (
    <div>
      <div className="mb-6">
        <h3 className="text-lg font-semibold text-gray-800 mb-2">Custom Hook Integration</h3>
        <p className="text-sm text-gray-600 mb-4">
          Menggunakan hook langsung untuk kontrol penuh. Cocok untuk aplikasi dengan logika timer kustom.
        </p>
      </div>

      <div className="space-y-6">
        {/* Control panel */}
        <div className="p-4 bg-gray-50 rounded-lg">
          <div className="flex items-center justify-between mb-4">
            <div>
              <div className="font-medium text-gray-800">Hook Demo Controls</div>
              <div className="text-sm text-gray-600">
                Status: {running ? 'Running' : 'Stopped'}
              </div>
            </div>
            
            <div className="flex gap-2">
              <button
                onClick={handleStart}
                disabled={running}
                className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Start Monitoring
              </button>
              <button
                onClick={handleStop}
                disabled={!running}
                className="px-4 py-2 bg-gray-500 text-white rounded-lg hover:bg-gray-600 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Stop Monitoring
              </button>
            </div>
          </div>

          {/* Stats */}
          <div className="grid grid-cols-2 gap-4">
            <div className="bg-white p-3 rounded border">
              <div className="text-xs text-gray-500">Distractions</div>
              <div className="text-2xl font-bold">{distractions}</div>
            </div>
            <div className="bg-white p-3 rounded border">
              <div className="text-xs text-gray-500">AI State</div>
              <div className="text-lg font-semibold">{aiMonitor.getAttentionState()}</div>
            </div>
          </div>
        </div>

        {/* Camera preview (jika aktif) */}
        {running && aiMonitor.getCameraStatus() === 'active' && (
          <div className="p-4 bg-gray-50 rounded-lg">
            <div className="flex items-center justify-between mb-3">
              <div className="font-medium text-gray-800">Camera Preview</div>
              <button
                onClick={() => aiMonitor.toggleAudioMute()}
                className="text-sm px-3 py-1 bg-gray-200 rounded hover:bg-gray-300"
              >
                {aiMonitor.isAudioMuted() ? '🔇 Unmute Audio' : '🔊 Mute Audio'}
              </button>
            </div>
            
            <div className="w-full h-48 bg-black rounded overflow-hidden">
              <video
                ref={aiMonitor.videoRef}
                autoPlay
                playsInline
                muted
                className="w-full h-full object-cover"
              />
            </div>
          </div>
        )}

        {/* Error display */}
        {aiMonitor.error && (
          <div className="p-4 bg-yellow-50 border border-yellow-200 rounded-lg">
            <div className="font-medium text-yellow-800 mb-1">⚠️ Warning</div>
            <div className="text-sm text-yellow-700">{aiMonitor.error}</div>
          </div>
        )}

        {/* Code snippet */}
        <div className="p-4 bg-gray-900 rounded-lg">
          <div className="text-sm text-gray-300 font-mono">
            <div className="text-green-400">// Contoh penggunaan hook</div>
            <div className="text-blue-400">const</div> aiMonitor = <div className="text-yellow-400">useFocusTimerAI</div>();
            <br />
            <br />
            <div className="text-green-400">// Start monitoring</div>
            <div className="text-blue-400">await</div> aiMonitor.<div className="text-yellow-400">startMonitoring</div>();
            <br />
            <br />
            <div className="text-green-400">// Handle events</div>
            aiMonitor.<div className="text-yellow-400">setOnAttentionEvent</div>(event {<div className="text-blue-400">=></div>} {'{'}
            <br />
            &nbsp;&nbsp;<div className="text-blue-400">if</div> (event.type === <div className="text-green-400">'distracted'</div>) {'{'}
            <br />
            &nbsp;&nbsp;&nbsp;&nbsp;<div className="text-green-400">// Handle distraction</div>
            <br />
            &nbsp;&nbsp;{'}'}
            <br />
            {'}'});
          </div>
        </div>
      </div>
    </div>
  );
}