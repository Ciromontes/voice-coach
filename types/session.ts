import type { Pair } from '@/lib/bilingual';
import type { ProviderId } from '@/lib/providers/types';

export type { ProviderId };

export interface SubtitleEntry {
  id: string;
  speaker: 'user' | 'coach';
  text: string;
  level?: string;
  isFinal: boolean;
  help?: {
    questionEs?: string;
    coach?: Pair[];
    answers?: Pair[];
    starter?: Pair;
    loading?: boolean;
    failed?: boolean;
  };
  timestamp?: number; // Timestamp relativo al inicio de la sesión (en ms)
  audio?: Blob;
  sourceText?: string;
  goal?: string;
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
    description: 'Conexión de voz pendiente de implementación.',
  },
  {
    id: 'nvidia-cascade',
    label: 'Práctica por turnos (NVIDIA NIM)',
    description: 'Cada servicio usa su propia cuota. Saldo sin verificar.',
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
    description: 'Síntesis de voz.',
    available: true,
  },
  {
    id: 'deepgram',
    label: 'Deepgram Aura-2',
    description: 'Síntesis de voz.',
    available: true,
  },
  {
    id: 'cartesia',
    label: 'Cartesia Sonic',
    description: 'Síntesis de voz.',
    available: true,
  },
  {
    id: 'kokoro',
    label: 'Kokoro / fal.ai',
    description: 'Síntesis de voz.',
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
  partial?: boolean;
  strengths: string[];
  improvements: Array<{
    question?: string;
    original: string;
    improved: string;
    note: string;
  }>;
  closing: string;
}
