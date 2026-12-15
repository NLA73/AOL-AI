// Contoh integrasi langsung ke FocusTimer.tsx yang sudah ada
// File ini menunjukkan perubahan yang perlu dibuat ke FocusTimer.tsx

import { useEffect, useState } from 'react';
import { useAttentionMonitor, showNotification, type AttentionState } from './index';

// Asumsi: Ini adalah wrapper untuk komponen FocusTimer existing
// Anda bisa menggabungkan kode ini langsung ke FocusTimer.tsx

interface FocusTimerAIIntegrationProps {
  // Props dari FocusTimer yang sudah ada
  running: boolean;
  phase: 'focus' | 'break';
  selectedTaskId: string;
  selectedTaskTitle?: string;
  remainingSeconds: number;
  customMinutes: number;
  customBreakMinutes: number;
  
  // Existing callbacks
  onToggleRunning: () => void;
  onTakeBreak: () => void;
  onReset: () => void;
  onCompleteSession: () => void;
  onDeviceNote?: (note: { title: string; subtitle: string }) => void;
  
  // AI-specific callbacks
  onAIDistractionDetected?: (count: number, reason: string) => void;
  onAISessionSummary?: (summary: {
    distractionCount: number;
    focusEfficiency: number;
    sessionDuration: number;
    hasCamera: boolean;
  }) => void;
}

export function FocusTimerWithAIIntegration(props: FocusTimerAIIntegrationProps) {
  const {
    running,
    phase,
    selectedTaskTitle,
    remainingSeconds,
    onDeviceNote,
    onAIDistractionDetected,
    onAISessionSummary,
  } = props;
  
  // AI Monitoring state
  const attentionMonitor = useAttentionMonitor({
    detectionFps: 7,
    distractionBufferMs: 4500, // 4.5 detik untuk study timer
    headPoseThreshold: 22,
  });
  
  const [distractionCount, setDistractionCount] = useState(0);
  const [sessionStartTime, setSessionStartTime] = useState<number | null>(null);
  const [showAIPreview, setShowAIPreview] = useState(false);

  // Integrasi dengan timer lifecycle
  useEffect(() => {
    if (running && phase === 'focus') {
      // Start AI monitoring saat timer fokus mulai
      const startAIMonitoring = async () => {
        try {
          await attentionMonitor.startMonitoring();
          setSessionStartTime(Date.now());
          
          // Notify user
          showNotification(
            selectedTaskTitle 
              ? `AI monitoring active for: ${selectedTaskTitle}`
              : 'AI monitoring active for focus session',
            'info'
          );
          
          // Update device note if provided
          if (onDeviceNote) {
            onDeviceNote({
              title: 'AI Monitoring Active',
              subtitle: 'Detecting focus using your camera locally',
            });
          }
        } catch (error) {
          console.warn('AI monitoring fallback:', error);
          showNotification(
            'AI monitoring active without camera',
            'info'
          );
        }
      };
      
      startAIMonitoring();
    } else {
      // Stop AI monitoring saat timer berhenti atau break
      attentionMonitor.stopMonitoring();
      
      // Jika session selesai, generate summary
      if (sessionStartTime && !running) {
        const sessionDuration = Date.now() - sessionStartTime;
        const summary = attentionMonitor.getSessionSummary();
        const focusEfficiency = calculateFocusEfficiency(sessionDuration, summary.distractionCount);
        
        if (onAISessionSummary) {
          onAISessionSummary({
            distractionCount: summary.distractionCount,
            focusEfficiency,
            sessionDuration,
            hasCamera: summary.cameraStatus === 'active',
          });
        }
        
        setSessionStartTime(null);
      }
    }
    
    return () => {
      if (!running) {
        attentionMonitor.stopMonitoring();
      }
    };
  }, [running, phase, selectedTaskTitle, onDeviceNote, onAISessionSummary]);

  // Setup AI event handlers
  useEffect(() => {
    attentionMonitor.setOnAttentionEvent((event) => {
      if (event.type === 'distracted' && running && phase === 'focus') {
        const newCount = distractionCount + 1;
        setDistractionCount(newCount);
        
        // Notify parent component
        if (onAIDistractionDetected) {
          onAIDistractionDetected(newCount, event.data.reason || 'unknown');
        }
        
        // Integrasi dengan existing nudge/alert system
        if (onDeviceNote) {
          onDeviceNote({
            title: 'Focus Drifted',
            subtitle: getDistractionMessage(event.data.reason, event.data.message),
          });
        }
        
        // Log untuk analytics
        logDistractionEvent({
          reason: event.data.reason,
          message: event.data.message,
          remainingSeconds,
          taskTitle: selectedTaskTitle,
          timestamp: Date.now(),
        });
      }
      
      if (event.type === 'focused' && running) {
        // User kembali fokus
        if (onDeviceNote && distractionCount > 0) {
          onDeviceNote({
            title: 'Back in Focus',
            subtitle: 'Keep going with your focus session',
          });
        }
      }
    });
    
    attentionMonitor.setOnNotification((message, type) => {
      // Integrasi dengan sistem notifikasi yang sudah ada
      showNotification(message, type);
    });
  }, [attentionMonitor, running, phase, distractionCount, remainingSeconds, selectedTaskTitle, onDeviceNote, onAIDistractionDetected]);

  // Helper functions
  const calculateFocusEfficiency = (durationMs: number, distractions: number): number => {
    const durationMinutes = durationMs / 60000;
    if (durationMinutes <= 0) return 100;
    
    // Formula: 100% - (distractions * 2.5%)
    const efficiency = Math.max(0, 100 - (distractions * 2.5));
    return Math.min(100, Math.round(efficiency));
  };
  
  const getDistractionMessage = (reason?: string, customMessage?: string): string => {
    if (customMessage) return customMessage;
    
    const messages: Record<string, string> = {
      no_face: 'Stepped away from camera?',
      head_turn: 'Looking away from screen',
      head_tilt: 'Looking down too long',
      drowsy: 'Feeling drowsy? Eyes closed too long',
      tab_switch: 'Switched to another tab',
      window_blur: 'Switched to another window',
      unknown: 'Focus drifted',
    };
    
    return messages[reason || 'unknown'] || 'Focus drifted';
  };
  
  const logDistractionEvent = (data: any) => {
    // Implementasi logging sesuai kebutuhan
    console.log('[AI Distraction]', data);
  };

  // Render AI status overlay
  const renderAIStatusOverlay = () => {
    if (!running || phase !== 'focus') return null;
    
    const statusConfig: Record<AttentionState, { color: string; label: string; icon: string }> = {
      focused: { color: 'bg-green-500', label: 'FOCUSED', icon: '🎯' },
      distracted: { color: 'bg-red-500', label: 'DISTRACTED', icon: '⚠️' },
      monitoring: { color: 'bg-blue-500', label: 'MONITORING', icon: '🔍' },
      monitoring_no_camera: { color: 'bg-yellow-500', label: 'NO CAMERA', icon: '📱' },
      idle: { color: 'bg-gray-500', label: 'IDLE', icon: '⏸️' },
      error: { color: 'bg-red-700', label: 'ERROR', icon: '❌' },
    };

    const config = statusConfig[attentionMonitor.attentionState];
    
    return (
      <div className="absolute top-4 left-4 z-50">
        <div className="flex items-center gap-2 px-3 py-1.5 bg-gray-900/90 backdrop-blur-sm rounded-full border border-gray-700 shadow-lg">
          <div className={`w-2.5 h-2.5 rounded-full ${config.color} animate-pulse`} />
          <span className="text-xs font-medium text-white">
            {config.icon} AI: {config.label}
          </span>
          
          {distractionCount > 0 && (
            <span className="text-xs text-gray-300 ml-2 px-1.5 py-0.5 bg-gray-800 rounded">
              {distractionCount}×
            </span>
          )}
          
          {/* Camera preview toggle */}
          {attentionMonitor.cameraStatus === 'active' && (
            <button
              onClick={() => setShowAIPreview(!showAIPreview)}
              className="ml-2 text-xs text-gray-400 hover:text-white transition-colors"
              title={showAIPreview ? 'Hide preview' : 'Show preview'}
            >
              {showAIPreview ? '👁️‍🗨️' : '👁️'}
            </button>
          )}
          
          {/* Audio toggle */}
          <button
            onClick={() => {
              const isMuted = attentionMonitor.toggleAudioMute();
              showNotification(
                isMuted ? 'Notification sound muted' : 'Notification sound enabled',
                'info'
              );
            }}
            className="ml-1 text-xs text-gray-400 hover:text-white transition-colors"
            title={attentionMonitor.isAudioMuted() ? 'Enable audio' : 'Mute audio'}
          >
            {attentionMonitor.isAudioMuted() ? '🔇' : '🔊'}
          </button>
        </div>
        
        {/* Camera preview */}
        {showAIPreview && attentionMonitor.cameraStatus === 'active' && (
          <div className="mt-2 w-40 h-30 bg-black rounded-lg overflow-hidden border border-gray-700 shadow-xl">
            <video
              ref={attentionMonitor.videoRef}
              autoPlay
              playsInline
              muted
              className="w-full h-full object-cover"
            />
            <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/80 to-transparent p-1.5">
              <div className="text-[10px] text-white/80">AI Vision Active</div>
            </div>
          </div>
        )}
      </div>
    );
  };

  // Render session summary modal
  const renderSessionSummary = () => {
    if (running || !sessionStartTime) return null;
    
    const summary = attentionMonitor.getSessionSummary();
    const sessionDuration = sessionStartTime ? Date.now() - sessionStartTime : 0;
    const focusEfficiency = calculateFocusEfficiency(sessionDuration, summary.distractionCount);
    
    return (
      <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
        <div className="bg-gray-900 rounded-xl border border-gray-700 shadow-2xl max-w-md w-full p-6">
          <div className="flex items-center justify-between mb-6">
            <h3 className="text-xl font-bold text-white">AI Session Summary</h3>
            <button
              onClick={() => setSessionStartTime(null)}
              className="text-gray-400 hover:text-white"
            >
              ✕
            </button>
          </div>
          
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="bg-gray-800/50 p-4 rounded-lg">
                <div className="text-sm text-gray-400">Duration</div>
                <div className="text-lg font-bold text-white">
                  {Math.floor(sessionDuration / 60000)}m {Math.floor((sessionDuration % 60000) / 1000)}s
                </div>
              </div>
              
              <div className="bg-gray-800/50 p-4 rounded-lg">
                <div className="text-sm text-gray-400">Efficiency</div>
                <div className="text-lg font-bold text-white">
                  {focusEfficiency}%
                </div>
              </div>
            </div>
            
            <div className="bg-gray-800/50 p-4 rounded-lg">
              <div className="text-sm text-gray-400 mb-2">Distractions Detected</div>
              <div className="flex items-center justify-between">
                <div className="text-2xl font-bold text-white">
                  {summary.distractionCount} {summary.distractionCount === 1 ? 'time' : 'times'}
                </div>
                <div className={`text-sm px-2 py-1 rounded ${
                  summary.distractionCount === 0 
                    ? 'bg-green-900/30 text-green-400' 
                    : summary.distractionCount <= 2
                    ? 'bg-yellow-900/30 text-yellow-400'
                    : 'bg-red-900/30 text-red-400'
                }`}>
                  {summary.distractionCount === 0 ? 'Excellent' :
                   summary.distractionCount <= 2 ? 'Good' : 'Needs Improvement'}
                </div>
              </div>
            </div>
            
            <div className="bg-gray-800/50 p-4 rounded-lg">
              <div className="text-sm text-gray-400 mb-2">Monitoring Status</div>
              <div className="flex items-center gap-2">
                <div className={`w-3 h-3 rounded-full ${
                  summary.cameraStatus === 'active' ? 'bg-green-500' :
                  summary.cameraStatus === 'error' ? 'bg-red-500' : 'bg-yellow-500'
                }`} />
                <span className="text-white">
                  {summary.cameraStatus === 'active' ? 'Camera active for accurate detection' :
                   summary.cameraStatus === 'error' ? 'Running in fallback mode' :
                   'Monitoring inactive'}
                </span>
              </div>
            </div>
          </div>
          
          <div className="mt-6 pt-6 border-t border-gray-800">
            <div className="text-sm text-gray-400">
              💡 Tip: For best results, ensure good lighting and
              position your camera at eye level.
            </div>
          </div>
        </div>
      </div>
    );
  };

  // Render error state
  const renderErrorState = () => {
    if (!attentionMonitor.error) return null;
    
    return (
      <div className="absolute bottom-4 right-4 z-50 max-w-xs">
        <div className="p-3 bg-yellow-900/30 border border-yellow-700/50 rounded-lg backdrop-blur-sm">
          <div className="flex items-start gap-2">
            <div className="text-yellow-400 mt-0.5">⚠️</div>
            <div className="flex-1">
              <div className="text-sm font-medium text-yellow-300">AI Monitoring Alert</div>
              <div className="text-xs text-yellow-400/80 mt-1">
                {attentionMonitor.error}
              </div>
              <div className="text-xs text-yellow-500/60 mt-2">
                Tab-switch detection remains active.
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  };

  return (
    <>
      {/* AI Status Overlay */}
      {renderAIStatusOverlay()}
      
      {/* Error State */}
      {renderErrorState()}
      
      {/* Session Summary Modal */}
      {renderSessionSummary()}
      
      {/* Catatan: Komponen FocusTimer yang sudah ada akan di-render di parent */}
      {/* AI integration hanya menambahkan overlay di atas existing UI */}
    </>
  );
}

// Hook untuk integrasi yang lebih sederhana
export function useFocusTimerAIWrapper() {
  const attentionMonitor = useAttentionMonitor();
  const [isMonitoring, setIsMonitoring] = useState(false);
  const [distractions, setDistractions] = useState(0);

  const start = async (taskTitle?: string) => {
    try {
      await attentionMonitor.startMonitoring();
      setIsMonitoring(true);
      showNotification(
        taskTitle ? `AI monitoring active for: ${taskTitle}` : 'AI monitoring active',
        'info'
      );
      return true;
    } catch (error) {
      console.warn('AI monitoring fallback:', error);
      setIsMonitoring(true); // Masih monitoring, tapi tanpa kamera
      return false;
    }
  };

  const stop = () => {
    attentionMonitor.stopMonitoring();
    setIsMonitoring(false);
    const summary = attentionMonitor.getSessionSummary();
    return summary;
  };

  const reset = () => {
    attentionMonitor.resetCounters();
    setDistractions(0);
  };

  return {
    // State
    isMonitoring,
    distractions,
    setDistractions,
    attentionState: attentionMonitor.attentionState,
    cameraStatus: attentionMonitor.cameraStatus,
    error: attentionMonitor.error,
    
    // Actions
    startMonitoring: start,
    stopMonitoring: stop,
    resetMonitoring: reset,
    toggleAudioMute: attentionMonitor.toggleAudioMute,
    isAudioMuted: attentionMonitor.isAudioMuted,
    
    // Event handlers
    setOnAttentionEvent: attentionMonitor.setOnAttentionEvent,
    setOnNotification: attentionMonitor.setOnNotification,
    
    // UI refs
    videoRef: attentionMonitor.videoRef,
    canvasRef: attentionMonitor.canvasRef,
    
    // Helper
    getStats: () => attentionMonitor.getSessionSummary(),
  };
}