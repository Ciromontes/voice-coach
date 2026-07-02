import type { ProviderId } from '@/lib/providers/types';

export type { ProviderId };

export interface SubtitleEntry {
  id: string;
  speaker: 'user' | 'coach';
  text: string;
  isFinal: boolean;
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
