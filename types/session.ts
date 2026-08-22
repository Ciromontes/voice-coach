import type { ProviderId } from '@/lib/providers/types';

export type { ProviderId };

export interface SubtitleEntry {
  id: string;
  speaker: 'user' | 'coach';
  text: string;
  isFinal: boolean;
  timestamp?: number; // Timestamp relativo al inicio de la sesión (en ms)
  audioUrl?: string; // URL del audio para reproducir (solo para coach)
}

export interface ProviderOption {
  id: ProviderId;
  label: string;
  description: string;
}

export const PROVIDER_OPTIONS: ProviderOption[] = [
  {
    id: 'openai-realtime',
    label: 'Fluidez (OpenAI)',
    description: 'Voz-a-voz nativa, baja latencia. Costo aprox. $0.03–0.05/min.',
  },
  {
    id: 'nvidia-cascade',
    label: 'Gratis (NVIDIA NIM)',
    description: 'Costo $0. Cascada por turnos, con pequeñas pausas entre respuestas.',
  },
];

export type TTSEngineId =
  | 'cascade'
  | 'fish-audio'
  | 'deepgram'
  | 'cartesia'
  | 'kokoro'
  | 'gemini';

export interface TTSEngineOption {
  id: TTSEngineId;
  label: string;
  description: string;
  available: boolean;
}

export const TTS_ENGINE_OPTIONS: TTSEngineOption[] = [
  {
    id: 'cascade',
    label: 'Cascada NVIDIA + ElevenLabs',
    description: 'Ruta actual de la sesión. Síntesis con ElevenLabs.',
    available: true,
  },
  {
    id: 'fish-audio',
    label: 'Fish Audio',
    description: 'Solo TTS, vía /api/tts-benchmark.',
    available: true,
  },
  {
    id: 'deepgram',
    label: 'Deepgram Aura-2',
    description: 'Solo TTS, vía /api/tts-benchmark.',
    available: true,
  },
  {
    id: 'cartesia',
    label: 'Cartesia Sonic',
    description: 'Solo TTS, vía /api/tts-benchmark.',
    available: true,
  },
  {
    id: 'kokoro',
    label: 'Kokoro / fal.ai',
    description: 'Solo TTS, vía /api/tts-benchmark.',
    available: true,
  },
  {
    id: 'gemini',
    label: 'Gemini',
    description: 'Próximamente',
    available: false,
  },
];

export interface LanguageReview {
  strengths: string[];
  improvements: Array<{
    original: string;
    improved: string;
    note: string;
  }>;
  closing: string;
}
