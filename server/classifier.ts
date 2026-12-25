import { GoogleGenAI } from '@google/genai';
import {
  mapExternalLabelToCategory,
} from '../src/shared/alertEngine';
import type {
  AppSettings,
  EventSource,
  InferenceEngineStatus,
  SoundCategoryId,
} from '../src/shared/types';

export interface ClassificationResult {
  category: SoundCategoryId;
  rawLabel: string;
  confidence: number;
  explanation: string;
  source: Exclude<EventSource, 'demo'>;
  modelName: string;
  latencyMs: number;
  topCandidates: Array<{ label: string; confidence: number }>;
}

const GEMINI_AUDIO_MODEL = 'gemini-helium';

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

async function probePythonService(): Promise<{
  configured: boolean;
  reachable: boolean;
  url: string | null;
  modelStatus: string;
}> {
  const configuredUrl = process.env.PYTHON_INFERENCE_URL?.trim() || '';
  if (!configuredUrl) {
    return {
      configured: false,
      reachable: false,
      url: null,
      modelStatus: 'Not configured',
    };
  }

  try {
    const parsed = new URL(configuredUrl);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return {
        configured: true,
        reachable: false,
        url: configuredUrl,
        modelStatus: 'Invalid URL protocol',
      };
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 1800);
    const res = await fetch(`${parsed.origin}/api/health`, {
      method: 'GET',
      signal: controller.signal,
      redirect: 'error',
    });
    clearTimeout(timer);

    if (!res.ok) {
      return {
        configured: true,
        reachable: false,
        url: parsed.origin,
        modelStatus: `HTTP ${res.status}`,
      };
    }

    const data = (await res.json()) as { model_loaded?: boolean; model_name?: string };
    return {
      configured: true,
      reachable: true,
      url: parsed.origin,
      modelStatus: data.model_loaded
        ? `Loaded (${data.model_name || 'YAMNet'})`
        : 'Service online (model not loaded)',
    };
  } catch {
    return {
      configured: true,
      reachable: false,
      url: configuredUrl,
      modelStatus: 'Unreachable',
    };
  }
}

export async function getInferenceStatus(
  settings: AppSettings
): Promise<InferenceEngineStatus> {
  const pythonStatus = await probePythonService();
  const geminiConfigured = Boolean(
    process.env.GEMINI_API_KEY?.trim() &&
      process.env.GEMINI_API_KEY?.trim() !== 'MY_GEMINI_API_KEY'
  );

  const prefer = settings.preferredInferenceBackend;

  const canUsePython =
    pythonStatus.reachable &&
    pythonStatus.modelStatus.startsWith('Loaded') &&
    prefer !== 'gemini_audio';

  const canUseGemini =
    geminiConfigured &&
    prefer !== 'python_yamnet' &&
    !settings.localProcessingOnly;

  if (canUsePython) {
    return {
      available: true,
      activeBackend: 'python_yamnet',
      modelName: 'YAMNet (local Python)',
      statusLabel: 'Ready',
      message: 'Local Python FastAPI + YAMNet environmental sound classifier is loaded and ready.',
      pythonService: pythonStatus,
      geminiService: {
        configured: geminiConfigured,
        modelName: GEMINI_AUDIO_MODEL,
      },
    };
  }

  // If auto mode and Gemini is configured, note whether local-only privacy setting is blocking cloud inference
  if (geminiConfigured && settings.localProcessingOnly && prefer === 'auto') {
    return {
      available: false,
      activeBackend: 'none',
      modelName: 'Local-only privacy mode',
      statusLabel: 'Unavailable',
      message:
        'Local-only processing is enabled and no local Python YAMNet service is reachable. Disable local-only mode in Settings to allow server-side Gemini audio classification, or start the Python YAMNet service.',
      pythonService: pythonStatus,
      geminiService: {
        configured: geminiConfigured,
        modelName: GEMINI_AUDIO_MODEL,
      },
    };
  }

  if (canUseGemini) {
    return {
      available: true,
      activeBackend: 'gemini_audio',
      modelName: `Gemini audio (${GEMINI_AUDIO_MODEL})`,
      statusLabel: 'Ready',
      message: 'Server-side Gemini audio classification is ready. Raw audio is never persisted.',
      pythonService: pythonStatus,
      geminiService: {
        configured: geminiConfigured,
        modelName: GEMINI_AUDIO_MODEL,
      },
    };
  }

  let message =
    'No live AI sound classification model is currently available. Live mode will not fabricate labels — use Demo Mode to simulate alerts.';
  if (prefer === 'python_yamnet' && !pythonStatus.reachable) {
    message =
      'Local Python YAMNet service is selected but unreachable. Start /python_service/main.py or switch backend preference in Settings.';
  } else if (prefer === 'gemini_audio' && settings.localProcessingOnly) {
    message =
      'Gemini audio is selected while local-only privacy mode is enabled. Toggle off local-only processing in Settings to send short audio clips for server-side classification.';
  } else if (prefer === 'gemini_audio' && !geminiConfigured) {
    message =
      'Server-side Gemini audio classification is not configured in this environment. Use Demo Mode or connect the local Python YAMNet service.';
  }

  return {
    available: false,
    activeBackend: 'none',
    modelName: 'No model loaded',
    statusLabel: 'Unavailable',
    message,
    pythonService: pythonStatus,
    geminiService: {
      configured: geminiConfigured,
      modelName: GEMINI_AUDIO_MODEL,
    },
  };
}

export async function classifyAudioClip(params: {
  audioBase64: string;
  mimeType: string;
  settings: AppSettings;
}): Promise<ClassificationResult> {
  const { audioBase64, mimeType, settings } = params;
  const status = await getInferenceStatus(settings);

  if (!status.available || status.activeBackend === 'none') {
    throw new Error(status.message);
  }

  if (status.activeBackend === 'python_yamnet' && status.pythonService.url) {
    const startMs = Date.now();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);
    try {
      const res = await fetch(`${status.pythonService.url}/api/audio/classify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ audio_base64: audioBase64, mime_type: mimeType }),
        signal: controller.signal,
        redirect: 'error',
      });
      if (!res.ok) {
        const errBody = await res.text();
        throw new Error(`Python YAMNet service error (${res.status}): ${errBody.slice(0, 200)}`);
      }
      const data = (await res.json()) as {
        raw_label: string;
        confidence: number;
        category?: string;
        explanation?: string;
        model_name?: string;
        top_candidates?: Array<{ label: string; confidence: number }>;
      };
      const mapped = mapExternalLabelToCategory(data.category || data.raw_label || '');
      return {
        category: mapped,
        rawLabel: data.raw_label || 'Unrecognized sound',
        confidence: Math.max(0, Math.min(1, Number(data.confidence ?? 0))),
        explanation:
          data.explanation ||
          `Classified locally by ${data.model_name || 'YAMNet'} as "${data.raw_label}".`,
        source: 'ai_yamnet',
        modelName: data.model_name || 'yamnet-tflite',
        latencyMs: Math.max(1, Date.now() - startMs),
        topCandidates: Array.isArray(data.top_candidates) ? data.top_candidates.slice(0, 5) : [],
      };
    } finally {
      clearTimeout(timer);
    }
  }

  // Server-side Gemini audio classification via Interactions API (store: false)
  const ai = getGeminiClient();
  if (!ai) {
    throw new Error(
      'Server-side Gemini audio classification is unavailable because GEMINI_API_KEY is not configured on the server.'
    );
  }

  const normalizedMime = mimeType.split(';')[0].trim().toLowerCase();
  const allowedMimes = [
    'audio/wav',
    'audio/x-wav',
    'audio/wave',
    'audio/webm',
    'audio/ogg',
    'audio/mp4',
    'audio/mpeg',
    'audio/mp3',
    'audio/aac',
    'audio/flac',
  ];
  const safeMime = allowedMimes.includes(normalizedMime) ? normalizedMime : 'audio/webm';

  const startMs = Date.now();
  const interaction = await ai.interactions.create({
    model: GEMINI_AUDIO_MODEL,
    store: false,
    system_instruction:
      'You are an environmental sound classification model for an assistive accessibility tool called SoundHalo. Listen carefully to the provided short audio clip and classify the dominant environmental sound. Map ONLY genuinely heard sounds to one of these category keys: "doorbell", "vehicle_horn", "fire_alarm", "baby_crying", "glass_breaking", or "unknown" (use "unknown" for silence, background room noise, speech, music, or uncertain sounds). Never guess a hazard if it is not clearly audible. Report calibrated honest confidence between 0.0 and 1.0.',
    input: [
      {
        type: 'audio',
        mime_type: safeMime,
        data: audioBase64,
      },
      {
        type: 'text',
        text: 'Classify the dominant environmental sound in this clip and return the structured JSON prediction.',
      },
    ],
    generation_config: {
      thinking_level: 'low',
    },
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          category: {
            type: 'string',
            enum: [
              'doorbell',
              'vehicle_horn',
              'fire_alarm',
              'baby_crying',
              'glass_breaking',
              'unknown',
            ],
          },
          raw_label: {
            type: 'string',
            description: 'Short acoustic description of what was actually heard (e.g. Electronic doorbell chime, Silence / room tone).',
          },
          confidence: {
            type: 'number',
            description: 'Calibrated confidence score between 0 and 1.',
          },
          explanation: {
            type: 'string',
            description: 'Concise 1-sentence explanation describing the acoustic cue heard.',
          },
          top_candidates: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                label: { type: 'string' },
                confidence: { type: 'number' },
              },
              required: ['label', 'confidence'],
            },
          },
        },
        required: ['category', 'raw_label', 'confidence', 'explanation'],
      },
    },
  });

  const text = interaction.output_text?.trim();
  if (!text) {
    throw new Error('The audio classifier returned an empty response.');
  }

  const parsed = JSON.parse(text) as {
    category: string;
    raw_label: string;
    confidence: number;
    explanation: string;
    top_candidates?: Array<{ label: string; confidence: number }>;
  };

  const mapped = mapExternalLabelToCategory(parsed.category || parsed.raw_label || '');
  return {
    category: mapped,
    rawLabel: String(parsed.raw_label || 'Environmental sound'),
    confidence: Math.max(0, Math.min(1, Number(parsed.confidence ?? 0))),
    explanation: String(
      parsed.explanation || 'Audio clip classified via server-side Gemini audio model.'
    ),
    source: 'ai_gemini',
    modelName: GEMINI_AUDIO_MODEL,
    latencyMs: Math.max(1, Date.now() - startMs),
    topCandidates: Array.isArray(parsed.top_candidates)
      ? parsed.top_candidates.slice(0, 5).map((c) => ({
          label: String(c.label),
          confidence: Math.max(0, Math.min(1, Number(c.confidence))),
        }))
      : [],
  };
}
