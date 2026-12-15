import { useEffect, useState } from 'react';
import { useAttentionMonitor } from './useAttentionMonitor';
import { showNotification } from './AttentionNotification';
import type { AttentionEvent } from './attentionTypes';

// Contoh integrasi dengan komponen FocusTimer yang sudah ada
// Asumsi: Anda memiliki komponen FocusTimer dengan props seperti di atas

interface FocusTimerIntegrationProps {
  // Props dari FocusTimer yang sudah ada
  running: boolean;
  remainingSeconds: number;
  phase: 'focus' | 'break';
  selectedTaskTitle?: string;
  
  // Callbacks untuk integrasi
  onDistractionDetected?: (count: number) => void;
  onSessionSummary?: (summary: {
    distractionCount: number;
    focusEfficiency: number;
    sessionDuration: number;
  }) => void;
}

export function FocusTimerWithAI(props: FocusTimerIntegrationProps) {
  const { running, remainingSeconds, phase, selectedTaskTitle } = props;
  
  // State untuk AI monitoring
  const [distractionCount, setDistractionCount] = useState(0);
  const [showCameraPreview, setShowCameraPreview] = useState(false);
  const [sessionStartTime, setSessionStartTime] = useState<number | null>(null);

  // Inisialisasi attention monitor
  const attentionMonitor = useAttentionMonitor({
    detectionFps: 6, // Lebih rendah untuk fokus mode
    distractionBufferMs: 5000, // 5 detik buffer untuk fokus intens
    headPoseThreshold: 20, // Lebih sensitif untuk study timer
  });

  // Effect untuk sinkronisasi dengan timer lifecycle
  useEffect(() => {
    if (running && phase === 'focus') {
      // Timer mulai - start AI monitoring
      const startMonitoring = async () => {
        try {
          await attentionMonitor.startMonitoring();
          setSessionStartTime(Date.now());
          showNotification(
            `AI focus monitoring active. ${selectedTaskTitle ? `Stay focused on: ${selectedTaskTitle}` : 'Ready to focus!'}`,
            'info'
          );
        } catch (error) {
          console.warn('AI monitoring fallback:', error);
          showNotification(
            'Monitoring active without camera. Tab-switch detection is enabled.',
            'info'
          );
        }
      };

      startMonitoring();
    } else if (!running || phase === 'break') {
      // Timer berhenti atau break - stop AI monitoring
      attentionMonitor.stopMonitoring();
      
      // Jika session selesai, tampilkan summary
      if (sessionStartTime && !running) {
        const sessionDuration = Date.now() - sessionStartTime;
        const summary = {
          distractionCount: attentionMonitor.distractionCount,
          focusEfficiency: calculateFocusEfficiency(sessionDuration, attentionMonitor.distractionCount),
          sessionDuration,
        };
        
        props.onSessionSummary?.(summary);
        setSessionStartTime(null);
      }
    }

    // Cleanup
    return () => {
      if (!running) {
        attentionMonitor.stopMonitoring();
      }
    };
  }, [running, phase, selectedTaskTitle]);

  // Setup event handlers untuk attention monitor
  useEffect(() => {
    attentionMonitor.setOnAttentionEvent((event: AttentionEvent) => {
      if (event.type === 'distracted' && running && phase === 'focus') {
        // Update distraction count
        const newCount = distractionCount + 1;
        setDistractionCount(newCount);
        
        // Notify parent component
        props.onDistractionDetected?.(newCount);
        
        // Log untuk analytics
        console.log(`Distraction #${newCount}: ${event.data.message}`, {
          reason: event.data.reason,
          remainingSeconds,
          task: selectedTaskTitle,
        });
      }
    });

    attentionMonitor.setOnNotification((message, type) => {
      // Integrasi dengan sistem notifikasi yang sudah ada
      showNotification(message, type);
      
      // Anda juga bisa mengintegrasikan dengan sistem alert yang sudah ada
      // misalnya: props.onShowAlert?.(message, type);
    });
  }, [attentionMonitor, running, phase, remainingSeconds, selectedTaskTitle, distractionCount]);

  // Helper untuk menghitung efisiensi fokus
  const calculateFocusEfficiency = (durationMs: number, distractions: number): number => {
    const durationMinutes = durationMs / 60000;
    if (durationMinutes <= 0) return 100;
    
    // Formula: 100% - (distractions * penalty)
    const penaltyPerDistraction = 3; // 3% penalty per distraction
    const efficiency = Math.max(0, 100 - (distractions * penaltyPerDistraction));
    
    return Math.min(100, efficiency);
  };

  // Render AI status badge
  const renderAIStatusBadge = () => {
    if (!running || phase !== 'focus') return null;

    const statusConfig = {
      focused: { label: 'FOCUSED', color: 'bg-green-500', icon: '🎯' },
      distracted: { label: 'DISTRACTED', color: 'bg-red-500', icon: '⚠️' },
      monitoring: { label: 'MONITORING', color: 'bg-blue-500', icon: '🔍' },
      monitoring_no_camera: { label: 'NO CAMERA', color: 'bg-yellow-500', icon: '📱' },
      idle: { label: 'IDLE', color: 'bg-gray-500', icon: '⏸️' },
      error: { label: 'ERROR', color: 'bg-gray-500', icon: '❌' },
    };

    const config = statusConfig[attentionMonitor.attentionState] || statusConfig.idle;

    return (
      <div className="flex items-center gap-2 px-3 py-1.5 bg-gray-800/80 backdrop-blur-sm rounded-full">
        <div className={`w-2 h-2 rounded-full ${config.color}`} />
        <span className="text-xs font-medium text-white">
          {config.icon} {config.label}
        </span>
        {distractionCount > 0 && (
          <span className="text-xs text-gray-300 ml-2">
            Distractions: {distractionCount}x
          </span>
        )}
        
        {/* Toggle camera preview button */}
        <button
          onClick={() => setShowCameraPreview(!showCameraPreview)}
          className="ml-2 text-xs text-gray-400 hover:text-white"
          title="Toggle camera preview"
        >
          {showCameraPreview ? '👁️‍🗨️ Hide' : '👁️ Show'}
        </button>
        
        {/* Audio mute toggle */}
        <button
          onClick={() => {
            const isMuted = attentionMonitor.toggleAudioMute();
            showNotification(
              isMuted ? 'Notification sound muted' : 'Notification sound enabled',
              'info'
            );
          }}
          className="ml-1 text-xs text-gray-400 hover:text-white"
          title="Toggle audio notifications"
        >
          {attentionMonitor.isAudioMuted() ? '🔇' : '🔊'}
        </button>
      </div>
    );
  };

  // Render camera preview panel
  const renderCameraPreview = () => {
    if (!showCameraPreview || attentionMonitor.cameraStatus !== 'active') return null;

    return (
      <div className="absolute right-4 top-20 w-48 h-36 bg-black rounded-lg overflow-hidden border border-gray-700 shadow-xl">
        <video
          ref={attentionMonitor.videoRef}
          autoPlay
          playsInline
          muted
          className="w-full h-full object-cover"
        />
        
        {/* Overlay status */}
        <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/80 to-transparent p-2">
          <div className="text-xs text-white">
            {attentionMonitor.error ? (
              <span className="text-red-300">⚠️ {attentionMonitor.error}</span>
            ) : (
              <span>AI Monitoring Active</span>
            )}
          </div>
        </div>
      </div>
    );
  };

  // Render distraction alert (inline notification)
  const renderDistractionAlert = () => {
    if (!running || phase !== 'focus' || distractionCount === 0) return null;

    return (
      <div className="mt-4 p-3 bg-red-50 border border-red-200 rounded-lg">
        <div className="flex items-center gap-2">
          <span className="text-red-500">⚠️</span>
          <div className="flex-1">
            <div className="text-sm font-medium text-red-800">
              Distraction Detected
            </div>
            <div className="text-xs text-red-600">
              {distractionCount} {distractionCount === 1 ? 'distraction' : 'distractions'} detected during this session.
              Try keeping your eyes on the screen and avoiding tab switches.
            </div>
          </div>
        </div>
      </div>
    );
  };

  // Render session summary saat timer selesai
  const renderSessionSummary = () => {
    if (running || !sessionStartTime) return null;

    const summary = attentionMonitor.getSessionSummary();
    const hasCamera = summary.cameraStatus === 'active';

    return (
      <div className="mt-6 p-4 bg-gradient-to-r from-blue-50 to-indigo-50 rounded-xl">
        <h4 className="font-medium text-gray-800 mb-3">AI Monitoring Summary</h4>
        
        <div className="grid grid-cols-2 gap-3">
          <div className="bg-white p-3 rounded-lg">
            <div className="text-xs text-gray-500">Distractions</div>
            <div className="text-lg font-bold">{summary.distractionCount}x</div>
          </div>
          
          <div className="bg-white p-3 rounded-lg">
            <div className="text-xs text-gray-500">Notifications</div>
            <div className="text-lg font-bold">{summary.notificationCount}x</div>
          </div>
          
          <div className="bg-white p-3 rounded-lg col-span-2">
            <div className="text-xs text-gray-500">Camera Status</div>
            <div className="flex items-center gap-2">
              <div className={`w-2 h-2 rounded-full ${
                hasCamera ? 'bg-green-500' : 'bg-yellow-500'
              }`} />
              <span className="text-sm">
                {hasCamera ? 'Camera active for focus detection' : 'Running in fallback mode'}
              </span>
            </div>
          </div>
        </div>
        
        {summary.distractionCount > 0 && (
          <div className="mt-3 text-xs text-gray-600">
            💡 Tip: Try 25-minute Pomodoro blocks with short breaks
            to keep your focus steady.
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="relative">
      {/* Komponen FocusTimer yang sudah ada akan di-render di sini */}
      {/* Anda akan me-render children atau menggunakan render props pattern */}
      
      {/* AI Status Badge */}
      <div className="absolute top-4 left-4 z-10">
        {renderAIStatusBadge()}
      </div>
      
      {/* Camera Preview */}
      {renderCameraPreview()}
      
      {/* Distraction Alert */}
      {renderDistractionAlert()}
      
      {/* Session Summary */}
      {renderSessionSummary()}
      
      {/* Error display */}
      {attentionMonitor.error && (
        <div className="mt-4 p-3 bg-yellow-50 border border-yellow-200 rounded-lg">
          <div className="flex items-center gap-2">
            <span className="text-yellow-600">⚠️</span>
            <div className="text-sm text-yellow-700">
              {attentionMonitor.error}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// Hook wrapper untuk integrasi yang lebih sederhana
export function useFocusTimerAI() {
  const attentionMonitor = useAttentionMonitor();
  const [distractionCount, setDistractionCount] = useState(0);

  const startMonitoring = async (taskTitle?: string) => {
    try {
      await attentionMonitor.startMonitoring();
      showNotification(
        taskTitle ? `Focusing on: ${taskTitle}` : 'Focus monitoring started',
        'info'
      );
      return true;
    } catch (error) {
      console.warn('Monitoring fallback:', error);
      showNotification('Monitoring active without camera', 'info');
      return false;
    }
  };

  const stopMonitoring = () => {
    attentionMonitor.stopMonitoring();
  };

  const getSessionStats = () => {
    const summary = attentionMonitor.getSessionSummary();
    return {
      distractionCount: summary.distractionCount,
      notificationCount: summary.notificationCount,
      hasCamera: summary.cameraStatus === 'active',
      attentionState: summary.attentionState,
    };
  };

  return {
    // State
    distractionCount,
    setDistractionCount,
    
    // Actions
    startMonitoring,
    stopMonitoring,
    resetCounters: attentionMonitor.resetCounters,
    toggleAudioMute: attentionMonitor.toggleAudioMute,
    isAudioMuted: attentionMonitor.isAudioMuted,
    
    // Getters
    getSessionStats,
    getAttentionState: () => attentionMonitor.attentionState,
    getCameraStatus: () => attentionMonitor.cameraStatus,
    
    // Event handlers
    setOnAttentionEvent: attentionMonitor.setOnAttentionEvent,
    setOnNotification: attentionMonitor.setOnNotification,
    
    // Refs untuk UI
    videoRef: attentionMonitor.videoRef,
    canvasRef: attentionMonitor.canvasRef,
    
    // Error state
    error: attentionMonitor.error,
  };
}

// Contoh penggunaan dengan hook sederhana:
/*
function SimpleTimerWithAI() {
  const [isRunning, setIsRunning] = useState(false);
  const aiMonitor = useFocusTimerAI();

  const handleStart = async () => {
    setIsRunning(true);
    await aiMonitor.startMonitoring('Belajar Matematika');
    
    aiMonitor.setOnAttentionEvent((event) => {
      if (event.type === 'distracted') {
        aiMonitor.setDistractionCount(prev => prev + 1);
      }
    });
  };

  const handleStop = () => {
    setIsRunning(false);
    aiMonitor.stopMonitoring();
    
    const stats = aiMonitor.getSessionStats();
    console.log('Session stats:', stats);
  };

  return (
    <div>
      <button onClick={handleStart}>Start</button>
      <button onClick={handleStop}>Stop</button>
      
      {isRunning && (
        <div>
          <div>Gangguan: {aiMonitor.distractionCount}</div>
          <div>Status: {aiMonitor.getAttentionState()}</div>
        </div>
      )}
    </div>
  );
}
*/