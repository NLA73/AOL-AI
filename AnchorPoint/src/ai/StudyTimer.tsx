import React, { useState, useEffect, useCallback } from 'react';
import { useAttentionMonitor } from './useAttentionMonitor';
import { AttentionNotification, showNotification } from './AttentionNotification';
import type { AttentionEvent, SessionSummary } from './attentionTypes';

interface TimerMode {
  id: string;
  label: string;
  duration: number; // in minutes
  color: string;
}

const TIMER_MODES: TimerMode[] = [
  { id: 'focus', label: 'Fokus Intens', duration: 25, color: 'bg-blue-500' },
  { id: 'short_break', label: 'Istirahat Pendek', duration: 5, color: 'bg-green-500' },
  { id: 'long_break', label: 'Istirahat Panjang', duration: 15, color: 'bg-purple-500' },
  { id: 'custom', label: 'Kustom', duration: 30, color: 'bg-gray-500' },
];

export function StudyTimer() {
  // Timer state
  const [selectedMode, setSelectedMode] = useState<TimerMode>(TIMER_MODES[0]);
  const [customMinutes, setCustomMinutes] = useState(30);
  const [timeLeft, setTimeLeft] = useState(0); // in seconds
  const [isRunning, setIsRunning] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [completedSessions, setCompletedSessions] = useState(0);
  
  // Session state
  const [sessionStartedAt, setSessionStartedAt] = useState<number | null>(null);
  const [sessionEndedAt, setSessionEndedAt] = useState<number | null>(null);
  const [showSummary, setShowSummary] = useState(false);

  // Initialize attention monitor
  const attentionMonitor = useAttentionMonitor();

  // Setup callbacks untuk attention monitor
  useEffect(() => {
    attentionMonitor.setOnAttentionEvent((event: AttentionEvent) => {
      console.log('Attention event:', event);
      
      if (event.type === 'distracted' && isRunning) {
        // Log distraction ke session log
        console.log(`Distraction detected: ${event.data.message}`);
      }
    });

    attentionMonitor.setOnNotification((message: string, type) => {
      showNotification(message, type);
    });
  }, [attentionMonitor, isRunning]);

  // Format waktu untuk display
  const formatTime = (seconds: number): string => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  // Hitung progress persentase
  const getProgressPercentage = (): number => {
    const totalSeconds = selectedMode.id === 'custom' 
      ? customMinutes * 60 
      : selectedMode.duration * 60;
    
    if (totalSeconds === 0) return 0;
    return ((totalSeconds - timeLeft) / totalSeconds) * 100;
  };

  // Start timer
  const startTimer = useCallback(async () => {
    if (isRunning) return;

    const totalSeconds = selectedMode.id === 'custom' 
      ? customMinutes * 60 
      : selectedMode.duration * 60;
    
    setTimeLeft(totalSeconds);
    setIsRunning(true);
    setIsPaused(false);
    setSessionStartedAt(Date.now());
    setSessionEndedAt(null);
    setShowSummary(false);

    // Reset attention counters
    attentionMonitor.resetCounters();

    // Start AI monitoring
    try {
      await attentionMonitor.startMonitoring();
      showNotification('Monitoring AI dimulai. Kamera aktif untuk deteksi fokus.', 'info');
    } catch (error) {
      console.error('Failed to start monitoring:', error);
      showNotification('Monitoring dimulai tanpa kamera. Hanya deteksi pindah tab aktif.', 'info');
    }
  }, [isRunning, selectedMode, customMinutes, attentionMonitor]);

  // Pause timer
  const pauseTimer = useCallback(() => {
    if (!isRunning) return;
    
    setIsPaused(true);
    attentionMonitor.stopMonitoring();
    showNotification('Timer dijeda. Monitoring AI dihentikan.', 'info');
  }, [isRunning, attentionMonitor]);

  // Resume timer
  const resumeTimer = useCallback(async () => {
    if (!isRunning || !isPaused) return;
    
    setIsPaused(false);
    
    try {
      await attentionMonitor.startMonitoring();
      showNotification('Timer dilanjutkan. Monitoring AI aktif kembali.', 'info');
    } catch (error) {
      console.error('Failed to resume monitoring:', error);
    }
  }, [isRunning, isPaused, attentionMonitor]);

  // Reset timer
  const resetTimer = useCallback(() => {
    setIsRunning(false);
    setIsPaused(false);
    setTimeLeft(0);
    setSessionStartedAt(null);
    
    // Stop AI monitoring
    attentionMonitor.stopMonitoring();
    
    showNotification('Timer direset. Monitoring AI dihentikan.', 'info');
  }, [attentionMonitor]);

  // Complete session
  const completeSession = useCallback(() => {
    setIsRunning(false);
    setIsPaused(false);
    setSessionEndedAt(Date.now());
    
    // Stop AI monitoring
    attentionMonitor.stopMonitoring();
    
    // Show summary
    setShowSummary(true);
    
    // Increment completed sessions
    setCompletedSessions(prev => prev + 1);
    
    showNotification('Sesi belajar selesai! Lihat ringkasan performa.', 'info');
  }, [attentionMonitor]);

  // Timer countdown effect
  useEffect(() => {
    if (!isRunning || isPaused || timeLeft <= 0) return;

    const timerId = setInterval(() => {
      setTimeLeft(prev => {
        if (prev <= 1) {
          clearInterval(timerId);
          completeSession();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timerId);
  }, [isRunning, isPaused, timeLeft, completeSession]);

  // Get session summary
  const getSessionSummary = (): SessionSummary & {
    sessionDuration: number;
    focusEfficiency: number;
  } => {
    const sessionSummary = attentionMonitor.getSessionSummary();
    const sessionDuration = sessionStartedAt && sessionEndedAt 
      ? Math.round((sessionEndedAt - sessionStartedAt) / 1000)
      : 0;
    
    // Hitung efisiensi fokus (semakin sedikit distraction, semakin tinggi)
    const totalMinutes = sessionDuration / 60;
    const focusEfficiency = totalMinutes > 0 
      ? Math.max(0, 100 - (sessionSummary.distractionCount * 5))
      : 100;
    
    return {
      ...sessionSummary,
      sessionDuration,
      focusEfficiency: Math.min(100, focusEfficiency),
    };
  };

  // Render progress ring
  const renderProgressRing = () => {
    const percentage = getProgressPercentage();
    const radius = 45;
    const circumference = 2 * Math.PI * radius;
    const strokeDashoffset = circumference - (percentage / 100) * circumference;

    return (
      <div className="relative w-64 h-64 mx-auto">
        <svg className="w-full h-full transform -rotate-90">
          {/* Background circle */}
          <circle
            cx="50%"
            cy="50%"
            r={radius}
            strokeWidth="8"
            stroke="currentColor"
            className="text-gray-200"
            fill="transparent"
          />
          {/* Progress circle */}
          <circle
            cx="50%"
            cy="50%"
            r={radius}
            strokeWidth="8"
            stroke="currentColor"
            className={`${selectedMode.color.replace('bg-', 'text-')} transition-all duration-1000`}
            fill="transparent"
            strokeDasharray={circumference}
            strokeDashoffset={strokeDashoffset}
            strokeLinecap="round"
          />
        </svg>
        
        {/* Timer display */}
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <div className="text-4xl font-bold mb-2">
            {formatTime(timeLeft)}
          </div>
          <div className="text-sm text-gray-600">
            {selectedMode.label}
          </div>
          {isRunning && (
            <div className="text-xs text-gray-500 mt-2">
              {isPaused ? 'Dijeda' : 'Berjalan...'}
            </div>
          )}
        </div>
      </div>
    );
  };

  // Render mode selector
  const renderModeSelector = () => (
    <div className="grid grid-cols-2 gap-3 mb-6">
      {TIMER_MODES.map(mode => (
        <button
          key={mode.id}
          onClick={() => {
            if (!isRunning) {
              setSelectedMode(mode);
              if (mode.id === 'custom') {
                setTimeLeft(customMinutes * 60);
              } else {
                setTimeLeft(mode.duration * 60);
              }
            }
          }}
          className={`
            p-4 rounded-lg border-2 transition-all
            ${selectedMode.id === mode.id 
              ? `${mode.color} border-transparent text-white` 
              : 'bg-white border-gray-200 text-gray-700 hover:border-gray-300'
            }
            ${isRunning ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}
          `}
          disabled={isRunning}
        >
          <div className="font-medium">{mode.label}</div>
          <div className="text-sm opacity-80">{mode.duration} menit</div>
        </button>
      ))}
    </div>
  );

  // Render custom time input
  const renderCustomTimeInput = () => (
    <div className="mb-6 p-4 bg-gray-50 rounded-lg">
      <label className="block text-sm font-medium text-gray-700 mb-2">
        Durasi Kustom (menit)
      </label>
      <div className="flex items-center gap-4">
        <input
          type="range"
          min="1"
          max="120"
          value={customMinutes}
          onChange={(e) => {
            const value = parseInt(e.target.value);
            setCustomMinutes(value);
            if (selectedMode.id === 'custom' && !isRunning) {
              setTimeLeft(value * 60);
            }
          }}
          disabled={isRunning}
          className="flex-1"
        />
        <span className="text-lg font-semibold min-w-[3rem]">
          {customMinutes}m
        </span>
      </div>
      <div className="flex justify-between text-xs text-gray-500 mt-1">
        <span>1m</span>
        <span>60m</span>
        <span>120m</span>
      </div>
    </div>
  );

  // Render control buttons
  const renderControlButtons = () => {
    if (!isRunning) {
      return (
        <button
          onClick={startTimer}
          className="px-8 py-3 bg-blue-600 text-white rounded-lg font-medium hover:bg-blue-700 transition-colors"
        >
          Mulai Sesi Belajar
        </button>
      );
    }

    return (
      <div className="flex gap-3">
        {isPaused ? (
          <button
            onClick={resumeTimer}
            className="flex-1 py-3 bg-green-600 text-white rounded-lg font-medium hover:bg-green-700 transition-colors"
          >
            Lanjutkan
          </button>
        ) : (
          <button
            onClick={pauseTimer}
            className="flex-1 py-3 bg-yellow-500 text-white rounded-lg font-medium hover:bg-yellow-600 transition-colors"
          >
            Jeda
          </button>
        )}
        <button
          onClick={resetTimer}
          className="flex-1 py-3 bg-gray-500 text-white rounded-lg font-medium hover:bg-gray-600 transition-colors"
        >
          Reset
        </button>
      </div>
    );
  };

  // Render camera preview
  const renderCameraPreview = () => {
    if (attentionMonitor.cameraStatus !== 'active') return null;

    return (
      <div className="mt-6 p-4 bg-gray-50 rounded-lg">
        <div className="flex items-center justify-between mb-3">
          <div className="font-medium text-gray-700">Preview Kamera AI</div>
          <button
            onClick={() => attentionMonitor.toggleAudioMute()}
            className="text-sm px-3 py-1 bg-gray-200 rounded hover:bg-gray-300"
          >
            {attentionMonitor.isAudioMuted() ? '🔇 Unmute' : '🔊 Mute'}
          </button>
        </div>
        
        <div className="relative w-full h-48 bg-black rounded overflow-hidden">
          <video
            ref={attentionMonitor.videoRef}
            autoPlay
            playsInline
            muted
            className="w-full h-full object-cover"
          />
          <canvas
            ref={attentionMonitor.canvasRef}
            className="absolute inset-0 pointer-events-none"
          />
          
          {/* Status overlay */}
          <div className="absolute top-2 left-2 px-2 py-1 bg-black/70 text-white text-xs rounded">
            {attentionMonitor.attentionState === 'focused' ? '🎯 FOKUS' : 
             attentionMonitor.attentionState === 'distracted' ? '⚠️ TIDAK FOKUS' : 
             '🔍 MONITORING'}
          </div>
        </div>
        
        <div className="text-xs text-gray-600 mt-2">
          {attentionMonitor.error ? (
            <div className="text-red-600">{attentionMonitor.error}</div>
          ) : (
            <div>Kamera aktif untuk deteksi fokus. Video diproses lokal di browser Anda.</div>
          )}
        </div>
      </div>
    );
  };

  // Render session summary
  const renderSessionSummary = () => {
    if (!showSummary || !sessionEndedAt) return null;

    const summary = getSessionSummary();

    return (
      <div className="mt-6 p-6 bg-gradient-to-br from-blue-50 to-indigo-50 rounded-xl border border-blue-200">
        <h3 className="text-xl font-bold text-gray-800 mb-4">Ringkasan Sesi Belajar</h3>
        
        <div className="grid grid-cols-2 gap-4 mb-6">
          <div className="bg-white p-4 rounded-lg shadow-sm">
            <div className="text-sm text-gray-600">Durasi Sesi</div>
            <div className="text-2xl font-bold">
              {Math.floor(summary.sessionDuration / 60)}m {summary.sessionDuration % 60}s
            </div>
          </div>
          
          <div className="bg-white p-4 rounded-lg shadow-sm">
            <div className="text-sm text-gray-600">Efisiensi Fokus</div>
            <div className="text-2xl font-bold">
              {summary.focusEfficiency.toFixed(0)}%
            </div>
          </div>
          
          <div className="bg-white p-4 rounded-lg shadow-sm">
            <div className="text-sm text-gray-600">Gangguan Terdeteksi</div>
            <div className="text-2xl font-bold">
              {summary.distractionCount}x
            </div>
          </div>
          
          <div className="bg-white p-4 rounded-lg shadow-sm">
            <div className="text-sm text-gray-600">Notifikasi</div>
            <div className="text-2xl font-bold">
              {summary.notificationCount}x
            </div>
          </div>
        </div>
        
        <div className="bg-white p-4 rounded-lg shadow-sm">
          <div className="text-sm font-medium text-gray-700 mb-2">Status Monitoring</div>
          <div className="flex items-center gap-2">
            <div className={`w-3 h-3 rounded-full ${
              summary.cameraStatus === 'active' ? 'bg-green-500' :
              summary.cameraStatus === 'error' ? 'bg-red-500' : 'bg-yellow-500'
            }`} />
            <span>
              {summary.cameraStatus === 'active' ? 'Kamera aktif' :
               summary.cameraStatus === 'error' ? 'Kamera error' : 'Tanpa kamera'}
            </span>
          </div>
        </div>
        
        <button
          onClick={() => setShowSummary(false)}
          className="mt-4 px-4 py-2 text-blue-600 hover:text-blue-800"
        >
          Tutup Ringkasan
        </button>
      </div>
    );
  };

  // Render stats bar
  const renderStatsBar = () => (
    <div className="flex items-center justify-between text-sm text-gray-600 mb-6">
      <div className="flex items-center gap-4">
        <div className="flex items-center gap-2">
          <div className="w-3 h-3 rounded-full bg-blue-500"></div>
          <span>Sesi Selesai: {completedSessions}</span>
        </div>
        
        {isRunning && (
          <div className="flex items-center gap-2">
            <div className={`w-3 h-3 rounded-full ${
              attentionMonitor.attentionState === 'focused' ? 'bg-green-500' :
              attentionMonitor.attentionState === 'distracted' ? 'bg-red-500' :
              'bg-yellow-500'
            }`}></div>
            <span>
              Status: {
                attentionMonitor.attentionState === 'focused' ? 'Fokus' :
                attentionMonitor.attentionState === 'distracted' ? 'Tidak Fokus' :
                'Monitoring'
              }
            </span>
          </div>
        )}
      </div>
      
      {isRunning && (
        <div className="flex items-center gap-2">
          <span>Gangguan: {attentionMonitor.distractionCount}x</span>
        </div>
      )}
    </div>
  );

  return (
    <div className="max-w-2xl mx-auto p-6">
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-gray-800 mb-2">Study Timer AI</h1>
        <p className="text-gray-600">
          Timer belajar dengan monitoring fokus berbasis AI. Sistem akan mendeteksi jika Anda 
          kehilangan fokus dan memberikan notifikasi untuk kembali belajar.
        </p>
      </div>

      {renderStatsBar()}

      {/* Timer display */}
      <div className="mb-8">
        {renderProgressRing()}
      </div>

      {/* Mode selector */}
      {renderModeSelector()}

      {/* Custom time input */}
      {selectedMode.id === 'custom' && renderCustomTimeInput()}

      {/* Control buttons */}
      <div className="mb-8">
        {renderControlButtons()}
      </div>

      {/* Camera preview */}
      {renderCameraPreview()}

      {/* Session summary */}
      {renderSessionSummary()}

      {/* Tips section */}
      <div className="mt-8 p-4 bg-blue-50 rounded-lg">
        <div className="font-medium text-blue-800 mb-2">Tips untuk Fokus Maksimal:</div>
        <ul className="text-sm text-blue-700 space-y-1">
          <li>• Posisikan wajah menghadap kamera dengan pencahayaan cukup</li>
          <li>• Tutup tab/media sosial yang tidak diperlukan selama sesi</li>
          <li>• Gunakan headphone untuk mengurangi gangguan suara</li>
          <li>• Istirahat sejenak setelah setiap sesi fokus</li>
        </ul>
      </div>

      {/* Notification component */}
      <AttentionNotification />
    </div>
  );
}