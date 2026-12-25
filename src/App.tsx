/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  DEFAULT_ALERT_CONFIGS,
  DEFAULT_SETTINGS,
  getCategoryLabel,
  getHapticVibrationArray,
  selectActiveBannerAlert,
} from './shared/alertEngine';
import type {
  AlertConfig,
  AppSettings,
  EnvironmentProfileId,
  NavSection,
  SoundCategoryId,
  SoundEvent,
  SystemStatusResponse,
  UserFeedbackType,
} from './shared/types';
import { api } from './lib/api';
import {
  blobToBase64,
  getSupportedAudioMimeType,
  measureAudioBlobMetrics,
  triggerBrowserVibration,
} from './lib/audio';
import { AppHeader, MobileTabBar } from './components/AppHeader';
import { ActiveAlertBanner } from './components/ActiveAlertBanner';
import { OverviewView } from './components/OverviewView';
import { LiveDetectionView } from './components/LiveDetectionView';
import { GlanceModeView } from './components/GlanceModeView';
import { HistoryView } from './components/HistoryView';
import { AlertIntelligenceView } from './components/AlertIntelligenceView';
import { PersonalisationView } from './components/PersonalisationView';
import { DeviceManagementView } from './components/DeviceManagementView';
import { SettingsView } from './components/SettingsView';

function isInitialGlanceStandalone(): boolean {
  try {
    return new URLSearchParams(window.location.search).get('view') === 'glance';
  } catch {
    return false;
  }
}

export default function App() {
  const [glanceStandalone, setGlanceStandalone] = useState<boolean>(isInitialGlanceStandalone);
  const [activeSection, setActiveSection] = useState<NavSection>(() =>
    isInitialGlanceStandalone() ? 'glance' : 'overview'
  );

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [status, setStatus] = useState<SystemStatusResponse | null>(null);
  const [events, setEvents] = useState<SoundEvent[]>([]);
  const [configs, setConfigs] = useState<AlertConfig[]>(DEFAULT_ALERT_CONFIGS);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [wsConnected, setWsConnected] = useState(false);

  // Microphone & audio pipeline state
  const [micActive, setMicActive] = useState(false);
  const [micPaused, setMicPaused] = useState(false);
  const [micPermission, setMicPermission] = useState<'prompt' | 'granted' | 'denied'>('prompt');
  const [micLevel, setMicLevel] = useState(0);
  const [micError, setMicError] = useState<string | null>(null);
  const [isClassifying, setIsClassifying] = useState(false);
  const [classifyError, setClassifyError] = useState<string | null>(null);
  const [analyserNode, setAnalyserNode] = useState<AnalyserNode | null>(null);
  const [latestSessionEventId, setLatestSessionEventId] = useState<string | null>(null);

  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number>(0);
  const chunkTimerRef = useRef<number | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const statusRef = useRef<SystemStatusResponse | null>(null);
  const settingsRef = useRef<AppSettings>(DEFAULT_SETTINGS);

  useEffect(() => {
    statusRef.current = status;
  }, [status]);

  useEffect(() => {
    settingsRef.current = settings;
  }, [settings]);

  // Sync Tailwind dark class on <html>
  useEffect(() => {
    document.documentElement.classList.toggle('dark', settings.theme === 'dark');
  }, [settings.theme]);

  const upsertEvent = useCallback((incoming: SoundEvent) => {
    setEvents((prev) => {
      const idx = prev.findIndex((e) => e.id === incoming.id);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = incoming;
        return copy;
      }
      return [incoming, ...prev];
    });
  }, []);

  const notifyForDeliveredEvent = useCallback((ev: SoundEvent) => {
    if (ev.alertStatus !== 'delivered' || ev.acknowledged) return;
    const currentSettings = settingsRef.current;

    if (currentSettings.browserNotifications && typeof Notification !== 'undefined') {
      if (Notification.permission === 'granted') {
        try {
          new Notification(
            `${ev.source === 'demo' ? '[DEMO] ' : ''}${getCategoryLabel(ev.category)} detected`,
            {
              body: `${Math.round(ev.confidence * 100)}% confidence · ${ev.recommendedAction}`,
            }
          );
        } catch {
          // Ignore browser notification restrictions inside sandboxed iframes
        }
      }
    }

    if (ev.priority === 'critical' || ev.priority === 'high') {
      triggerBrowserVibration(
        getHapticVibrationArray(ev.hapticPattern, currentSettings.hapticIntensity)
      );
    }
  }, []);

  // Load initial backend data from SQLite
  useEffect(() => {
    let active = true;
    async function boot() {
      try {
        const [st, evRes, cfgRes, setRes] = await Promise.all([
          api.getStatus(),
          api.listEvents({ limit: 250 }),
          api.getAlertConfigs(),
          api.getSettings(),
        ]);
        if (!active) return;
        setStatus(st);
        setEvents(evRes.events);
        setConfigs(cfgRes.configs);
        setSettings(setRes.settings);
        setLoadError(null);
      } catch (err) {
        if (!active) return;
        setLoadError(
          err instanceof Error
            ? err.message
            : 'Unable to connect to SoundHalo backend server.'
        );
      } finally {
        if (active) setLoading(false);
      }
    }
    boot();
    return () => {
      active = false;
    };
  }, []);

  // WebSocket real-time updates with automatic reconnection
  useEffect(() => {
    let disposed = false;
    let socket: WebSocket | null = null;
    let reconnectTimer: number | null = null;

    const connect = () => {
      if (disposed) return;
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${protocol}//${window.location.host}/ws/events`;
      socket = new WebSocket(wsUrl);

      socket.onopen = () => {
        if (!disposed) setWsConnected(true);
      };

      socket.onmessage = (msg) => {
        try {
          const data = JSON.parse(String(msg.data)) as {
            type: string;
            payload: Record<string, unknown>;
          };
          switch (data.type) {
            case 'init':
              setStatus(data.payload as unknown as SystemStatusResponse);
              break;
            case 'event:created': {
              const ev = data.payload.event as SoundEvent | undefined;
              const counts = data.payload.counts as SystemStatusResponse['counts'] | undefined;
              if (ev) {
                upsertEvent(ev);
                setLatestSessionEventId(ev.id);
                notifyForDeliveredEvent(ev);
              }
              if (counts) {
                setStatus((prev) => (prev ? { ...prev, counts } : prev));
              }
              break;
            }
            case 'event:updated': {
              const ev = data.payload.event as SoundEvent | undefined;
              const counts = data.payload.counts as SystemStatusResponse['counts'] | undefined;
              if (ev) upsertEvent(ev);
              if (counts) {
                setStatus((prev) => (prev ? { ...prev, counts } : prev));
              }
              break;
            }
            case 'events:cleared': {
              const counts = data.payload.counts as SystemStatusResponse['counts'] | undefined;
              setEvents([]);
              setLatestSessionEventId(null);
              if (counts) {
                setStatus((prev) => (prev ? { ...prev, counts } : prev));
              }
              break;
            }
            case 'config:updated': {
              const nextConfigs = data.payload.configs as AlertConfig[] | undefined;
              if (nextConfigs) setConfigs(nextConfigs);
              break;
            }
            case 'settings:updated': {
              const nextSettings = data.payload.settings as AppSettings | undefined;
              const nextInference = data.payload.inference as SystemStatusResponse['inference'] | undefined;
              const nextDevice = data.payload.device as SystemStatusResponse['device'] | undefined;
              if (nextSettings) setSettings(nextSettings);
              setStatus((prev) =>
                prev
                  ? {
                      ...prev,
                      inference: nextInference ?? prev.inference,
                      device: nextDevice ?? prev.device,
                    }
                  : prev
              );
              break;
            }
            case 'device:updated': {
              const nextDevice = data.payload as unknown as SystemStatusResponse['device'];
              setStatus((prev) => (prev ? { ...prev, device: nextDevice } : prev));
              break;
            }
            case 'detection:updated': {
              const nextDet = data.payload as unknown as SystemStatusResponse['detection'];
              setStatus((prev) => (prev ? { ...prev, detection: nextDet } : prev));
              break;
            }
          }
        } catch {
          // Ignore malformed frame
        }
      };

      socket.onclose = () => {
        if (!disposed) {
          setWsConnected(false);
          reconnectTimer = window.setTimeout(connect, 2500);
        }
      };

      socket.onerror = () => {
        socket?.close();
      };
    };

    connect();
    return () => {
      disposed = true;
      if (reconnectTimer !== null) window.clearTimeout(reconnectTimer);
      socket?.close();
    };
  }, [upsertEvent, notifyForDeliveredEvent]);

  const stopAudioTracks = useCallback(() => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = 0;
    }
    if (chunkTimerRef.current !== null) {
      window.clearInterval(chunkTimerRef.current);
      chunkTimerRef.current = null;
    }
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      try {
        recorderRef.current.stop();
      } catch {
        // Ignore already-stopped recorder
      }
    }
    recorderRef.current = null;

    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => undefined);
      audioCtxRef.current = null;
    }
    setAnalyserNode(null);
    setMicLevel(0);
  }, []);

  useEffect(() => {
    return () => {
      stopAudioTracks();
    };
  }, [stopAudioTracks]);

  const classifyBlob = useCallback(
    async (blob: Blob, recordUnknown = false) => {
      if (!blob || blob.size === 0) return;
      if (!statusRef.current?.inference.available) {
        return;
      }
      setIsClassifying(true);
      setClassifyError(null);
      try {
        const [base64, metrics] = await Promise.all([
          blobToBase64(blob),
          measureAudioBlobMetrics(blob),
        ]);
        const res = await api.classifyAudio(
          base64,
          blob.type || 'audio/webm',
          recordUnknown,
          metrics
        );
        if (res.event) {
          upsertEvent(res.event);
          setLatestSessionEventId(res.event.id);
        }
      } catch (err) {
        setClassifyError(
          err instanceof Error ? err.message : 'Unable to classify audio clip.'
        );
      } finally {
        setIsClassifying(false);
      }
    },
    [upsertEvent]
  );

  const handleStartMic = useCallback(async () => {
    setMicError(null);
    setClassifyError(null);

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setMicError('This browser does not support Web Audio microphone capture.');
      return;
    }

    try {
      stopAudioTracks();
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      setMicPermission('granted');

      const AudioContextCtor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      const ctx = new AudioContextCtor();
      audioCtxRef.current = ctx;
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 1024;
      analyser.smoothingTimeConstant = 0.78;
      source.connect(analyser);
      setAnalyserNode(analyser);

      const levelBuffer = new Uint8Array(analyser.frequencyBinCount);
      const meterLoop = () => {
        analyser.getByteFrequencyData(levelBuffer);
        let sum = 0;
        for (let i = 0; i < levelBuffer.length; i++) {
          sum += levelBuffer[i] * levelBuffer[i];
        }
        const rms = Math.sqrt(sum / levelBuffer.length) / 255;
        setMicLevel(Math.min(1, rms * 1.8));
        rafRef.current = requestAnimationFrame(meterLoop);
      };
      rafRef.current = requestAnimationFrame(meterLoop);

      // Record short 3.2s audio windows ONLY when an actual AI model is available
      const mimeType = getSupportedAudioMimeType();
      const captureWindow = () => {
        if (!streamRef.current || !statusRef.current?.inference.available) return;
        try {
          const recorder = mimeType
            ? new MediaRecorder(streamRef.current, { mimeType })
            : new MediaRecorder(streamRef.current);
          recorderRef.current = recorder;
          const chunks: BlobPart[] = [];
          recorder.ondataavailable = (ev) => {
            if (ev.data.size > 0) chunks.push(ev.data);
          };
          recorder.onstop = () => {
            if (chunks.length > 0) {
              const blob = new Blob(chunks, { type: recorder.mimeType || 'audio/webm' });
              classifyBlob(blob, false).catch(() => undefined);
            }
          };
          recorder.start();
          window.setTimeout(() => {
            if (recorder.state === 'recording') {
              recorder.stop();
            }
          }, 3200);
        } catch {
          // Ignore recorder errors on unsupported codecs
        }
      };

      if (statusRef.current?.inference.available && typeof MediaRecorder !== 'undefined') {
        chunkTimerRef.current = window.setInterval(captureWindow, 4800);
      }

      setMicActive(true);
      setMicPaused(false);
      await api.startDetection(false).catch(() => undefined);
    } catch (err) {
      const msg =
        err instanceof Error && err.name === 'NotAllowedError'
          ? 'Microphone permission was denied. Allow microphone access in browser settings or use Demo Mode.'
          : err instanceof Error
            ? `Unable to access microphone: ${err.message}`
            : 'Unable to access microphone.';
      setMicPermission('denied');
      setMicError(msg);
      setMicActive(false);
      setMicPaused(false);
    }
  }, [stopAudioTracks, classifyBlob]);

  const handlePauseMic = useCallback(async () => {
    stopAudioTracks();
    setMicActive(false);
    setMicPaused(true);
    await api.startDetection(true).catch(() => undefined);
  }, [stopAudioTracks]);

  const handleStopMic = useCallback(async () => {
    stopAudioTracks();
    setMicActive(false);
    setMicPaused(false);
    await api.stopDetection().catch(() => undefined);
  }, [stopAudioTracks]);

  const handleUploadAudio = useCallback(
    async (file: File) => {
      setClassifyError(null);
      if (!statusRef.current?.inference.available) {
        setClassifyError(
          statusRef.current?.inference.message ||
            'No live AI sound model is currently available. Configure the local Python YAMNet service or disable local-only mode in Settings to allow Gemini audio classification.'
        );
        return;
      }
      await classifyBlob(file, true);
    },
    [classifyBlob]
  );

  const handleNavigate = useCallback((section: NavSection) => {
    setActiveSection(section);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const handleTriggerDemo = useCallback(
    async (category: Exclude<SoundCategoryId, 'unknown'>) => {
      const res = await api.triggerDemo(category, true);
      upsertEvent(res.event);
      setLatestSessionEventId(res.event.id);
      setStatus((prev) => (prev ? { ...prev, counts: res.counts } : prev));
      if (res.event.priority === 'critical' || res.event.alertStatus === 'delivered') {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    },
    [upsertEvent]
  );

  const handleAcknowledge = useCallback(
    async (id: string, nextValue = true) => {
      const res = await api.acknowledgeEvent(id, nextValue);
      upsertEvent(res.event);
      setStatus((prev) => (prev ? { ...prev, counts: res.counts } : prev));
    },
    [upsertEvent]
  );

  const handleFeedback = useCallback(
    async (
      id: string,
      feedback: UserFeedbackType,
      correctedCategory?: SoundCategoryId
    ) => {
      const res = await api.submitFeedback(id, feedback, correctedCategory);
      upsertEvent(res.event);
      setStatus((prev) => (prev ? { ...prev, counts: res.counts } : prev));
    },
    [upsertEvent]
  );

  const handleApplyProfile = useCallback(async (profileId: EnvironmentProfileId) => {
    const res = await api.applyProfile(profileId);
    setSettings(res.settings);
    setConfigs(res.configs);
    setStatus((prev) =>
      prev ? { ...prev, inference: res.inference, device: res.device } : prev
    );
  }, []);

  const handleToggleGlanceStandalone = useCallback(() => {
    setGlanceStandalone((prev) => {
      const next = !prev;
      try {
        const url = new URL(window.location.href);
        if (next) {
          url.searchParams.set('view', 'glance');
        } else {
          url.searchParams.delete('view');
        }
        window.history.replaceState({}, '', url.toString());
      } catch {
        // Ignore history restriction
      }
      if (!next) {
        setActiveSection('overview');
      } else {
        setActiveSection('glance');
      }
      return next;
    });
  }, []);

  const handleClearHistory = useCallback(async () => {
    const res = await api.clearEvents();
    setEvents([]);
    setLatestSessionEventId(null);
    setStatus((prev) => (prev ? { ...prev, counts: res.counts } : prev));
  }, []);

  const handleSaveConfigs = useCallback(async (nextConfigs: AlertConfig[]) => {
    const res = await api.saveAlertConfigs(nextConfigs);
    setConfigs(res.configs);
  }, []);

  const handleSaveSettings = useCallback(async (nextSettings: AppSettings) => {
    const res = await api.saveSettings(nextSettings);
    setSettings(res.settings);
    setStatus((prev) =>
      prev
        ? { ...prev, inference: res.inference, device: res.device }
        : prev
    );
  }, []);

  const handleToggleTheme = useCallback(() => {
    const nextTheme = settings.theme === 'dark' ? 'light' : 'dark';
    const next = { ...settings, theme: nextTheme } as AppSettings;
    setSettings(next);
    api.saveSettings(next).catch(() => undefined);
  }, [settings]);

  const handleSendDeviceAlert = useCallback(
    async (sound: Exclude<SoundCategoryId, 'unknown'>) => {
      const res = await api.sendDeviceAlert(sound, 0.94);
      setStatus((prev) => (prev ? { ...prev, device: res.device } : prev));
      return { payload: res.payload, transport: res.transport };
    },
    []
  );

  const activeBannerEvent = useMemo(
    () => selectActiveBannerAlert(events),
    [events]
  );

  const latestSessionEvent = useMemo(
    () => events.find((e) => e.id === latestSessionEventId) ?? null,
    [events, latestSessionEventId]
  );

  const unacknowledgedCount = useMemo(
    () =>
      events.filter((e) => !e.acknowledged && e.alertStatus === 'delivered').length,
    [events]
  );

  if (glanceStandalone) {
    return (
      <div className={settings.highContrast ? 'contrast-125' : ''}>
        <GlanceModeView
          activeEvent={activeBannerEvent}
          latestEvent={latestSessionEvent ?? events[0] ?? null}
          settings={settings}
          wsConnected={wsConnected}
          micActive={micActive}
          standalone
          onAcknowledge={(id) => handleAcknowledge(id, true)}
          onFeedback={(id, feedback) => handleFeedback(id, feedback)}
          onToggleStandalone={handleToggleGlanceStandalone}
          onExit={handleToggleGlanceStandalone}
        />
      </div>
    );
  }

  return (
    <div
      className={`app-ground min-h-screen text-slate-900 dark:text-slate-100 ${
        settings.highContrast ? 'contrast-125' : ''
      }`}
    >
      <AppHeader
        active={activeSection}
        status={status}
        wsConnected={wsConnected}
        micActive={micActive}
        theme={settings.theme}
        userName={settings.userName}
        unacknowledgedCount={unacknowledgedCount}
        onToggleTheme={handleToggleTheme}
        onNavigate={handleNavigate}
      />

        <main className="mx-auto w-full max-w-[1360px] space-y-6 px-4 pb-32 pt-5 sm:px-6 lg:px-8 lg:pb-10 lg:pt-7">
          {loadError && (
            <div
              role="alert"
              className="rounded-xl border border-red-500/30 bg-red-500/10 px-5 py-4 text-sm text-red-700 dark:text-red-300"
            >
              {loadError}
            </div>
          )}

          {activeBannerEvent && activeSection !== 'glance' && activeSection !== 'overview' && (
            <ActiveAlertBanner
              event={activeBannerEvent}
              settings={settings}
              onAcknowledge={(id) => handleAcknowledge(id, true)}
            />
          )}

          {loading ? (
            <div className="space-y-6 animate-pulse" aria-busy="true" aria-label="Loading SoundHalo">
              <div className="h-24 rounded-xl bg-slate-200 dark:bg-slate-800" />
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                <div className="h-28 rounded-xl bg-slate-200 dark:bg-slate-800" />
                <div className="h-28 rounded-xl bg-slate-200 dark:bg-slate-800" />
                <div className="h-28 rounded-xl bg-slate-200 dark:bg-slate-800" />
                <div className="h-28 rounded-xl bg-slate-200 dark:bg-slate-800" />
              </div>
              <div className="h-72 rounded-xl bg-slate-200 dark:bg-slate-800" />
            </div>
          ) : (
            <>
              {activeSection === 'overview' && (
                <OverviewView
                  events={events}
                  activeEvent={activeBannerEvent}
                  configs={configs}
                  status={status}
                  settings={settings}
                  micActive={micActive}
                  micPaused={micPaused}
                  micError={micError}
                  onStartMic={handleStartMic}
                  onPauseMic={handlePauseMic}
                  onStopMic={handleStopMic}
                  onAcknowledge={(id) => handleAcknowledge(id, true)}
                  onFeedback={(id, feedback) => {
                    handleFeedback(id, feedback).catch(() => undefined);
                  }}
                  onSaveConfigs={handleSaveConfigs}
                  onApplyProfile={(profileId) => {
                    handleApplyProfile(profileId).catch(() => undefined);
                  }}
                  onNavigate={handleNavigate}
                />
              )}

              {activeSection === 'live' && (
                <LiveDetectionView
                  status={status}
                  settings={settings}
                  micActive={micActive}
                  micPaused={micPaused}
                  micPermission={micPermission}
                  micLevel={micLevel}
                  micError={micError}
                  analyserNode={analyserNode}
                  isClassifying={isClassifying}
                  lastError={classifyError}
                  latestEvent={latestSessionEvent}
                  onStartMic={handleStartMic}
                  onPauseMic={handlePauseMic}
                  onStopMic={handleStopMic}
                  onUploadAudio={handleUploadAudio}
                  onTriggerDemo={handleTriggerDemo}
                  onFeedback={(id, feedback, correctedCategory) => {
                    handleFeedback(id, feedback, correctedCategory).catch(() => undefined);
                  }}
                />
              )}

              {activeSection === 'glance' && (
                <GlanceModeView
                  activeEvent={activeBannerEvent}
                  latestEvent={latestSessionEvent ?? events[0] ?? null}
                  settings={settings}
                  wsConnected={wsConnected}
                  micActive={micActive}
                  onAcknowledge={(id) => handleAcknowledge(id, true)}
                  onFeedback={(id, feedback) => {
                    handleFeedback(id, feedback).catch(() => undefined);
                  }}
                  onToggleStandalone={handleToggleGlanceStandalone}
                  onExit={() => handleNavigate('overview')}
                />
              )}

              {activeSection === 'history' && (
                <HistoryView
                  events={events}
                  onAcknowledge={handleAcknowledge}
                  onFeedback={(id, feedback, correctedCategory) => {
                    handleFeedback(id, feedback, correctedCategory).catch(() => undefined);
                  }}
                  onClearHistory={handleClearHistory}
                />
              )}

              {activeSection === 'alerts' && (
                <AlertIntelligenceView
                  configs={configs}
                  settings={settings}
                  events={events}
                  onSaveConfigs={handleSaveConfigs}
                  onSaveSettings={handleSaveSettings}
                  onTestAlert={handleTriggerDemo}
                />
              )}

              {activeSection === 'personalisation' && (
                <PersonalisationView
                  settings={settings}
                  configs={configs}
                  onSaveSettings={handleSaveSettings}
                  onSaveConfigs={handleSaveConfigs}
                  onApplyProfile={handleApplyProfile}
                  onTestAlert={handleTriggerDemo}
                />
              )}

              {activeSection === 'devices' && (
                <DeviceManagementView
                  device={status?.device ?? null}
                  settings={settings}
                  onSaveSettings={handleSaveSettings}
                  onSendDeviceAlert={handleSendDeviceAlert}
                />
              )}

              {activeSection === 'settings' && (
                <SettingsView
                  settings={settings}
                  status={status}
                  onSaveSettings={handleSaveSettings}
                />
              )}
            </>
          )}

          <footer className="border-t border-line pt-5 text-sm text-slate-600 dark:text-slate-300">
            SoundHalo is an assistive awareness tool, not a certified emergency-warning device.
          </footer>
        </main>

      <MobileTabBar
        active={activeSection}
        unacknowledgedCount={unacknowledgedCount}
        onNavigate={handleNavigate}
      />
    </div>
  );
}
