import { config, SESSION_REVIEW_PROMPT } from '@/lib/config';
import type { ChatMessage } from '@/lib/providers/types';
import type { LanguageReview } from '@/types/session';

function extractMessageContent(data: {
  choices?: Array<{ message?: { content?: unknown } }>;
}): string {
  const content = data.choices?.[0]?.message?.content;
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) {
    return content
      .map((part) => {
        if (typeof part === 'string') return part;
        if (part && typeof part === 'object' && 'text' in part) {
          const text = (part as { text?: unknown }).text;
          return typeof text === 'string' ? text : '';
        }
        return '';
      })
      .join('');
  }
  return '';
}

function extractJsonObject(raw: string): unknown {
  const stripped = raw.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
  const fenced = stripped.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = (fenced?.[1] ?? stripped).trim();
  const start = candidate.indexOf('{');
  const end = candidate.lastIndexOf('}');
  if (start === -1 || end === -1 || end <= start) {
    throw new Error('El revisor no devolvió JSON válido');
  }
  return JSON.parse(candidate.slice(start, end + 1));
}

function asStringArray(value: unknown, max: number): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
    .map((item) => item.trim())
    .slice(0, max);
}

function parseReview(raw: unknown): LanguageReview {
  if (!raw || typeof raw !== 'object') {
    throw new Error('El revisor devolvió un objeto vacío');
  }
  const data = raw as Record<string, unknown>;
  const improvementsRaw = Array.isArray(data.improvements) ? data.improvements : [];
  const improvements = improvementsRaw
    .map((item) => {
      if (!item || typeof item !== 'object') return null;
      const row = item as Record<string, unknown>;
      const original = typeof row.original === 'string' ? row.original.trim() : '';
      const improved = typeof row.improved === 'string' ? row.improved.trim() : '';
      const note = typeof row.note === 'string' ? row.note.trim() : '';
      if (!original && !improved && !note) return null;
      return { original, improved, note };
    })
    .filter((item): item is LanguageReview['improvements'][number] => item !== null)
    .slice(0, 3);

  const closing = typeof data.closing === 'string' ? data.closing.trim() : '';

  return {
    strengths: asStringArray(data.strengths, 3),
    improvements,
    closing,
  };
}

function formatTranscript(messages: ChatMessage[]): string {
  return messages
    .filter((message) => message.role === 'user' || message.role === 'assistant')
    .map((message) => {
      const speaker = message.role === 'user' ? 'Usuario' : 'Sophia';
      return `${speaker}: ${message.content}`;
    })
    .join('\n\n');
}

/**
 * Revisión de idioma al cerrar la sesión. Usa el modelo de texto NVIDIA configurado
 * (el mismo que el coach en cascada). No persiste el transcript.
 */
export async function reviewSession(messages: ChatMessage[]): Promise<LanguageReview> {
  const transcript = formatTranscript(messages);
  if (!transcript) {
    throw new Error('No hay transcript para revisar');
  }

  const requestBody = {
    model: config.nvidia.chatModel,
    messages: [
      { role: 'system', content: SESSION_REVIEW_PROMPT },
      {
        role: 'user',
        content: `Transcript de la sesión:\n\n${transcript}`,
      },
    ],
    temperature: 0.3,
    max_tokens: 1600,
  };

  const response = await fetch(`${config.nvidia.baseUrl}/chat/completions`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${config.nvidia.apiKey()}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(requestBody),
  });

  if (!response.ok) {
    throw new Error(`NVIDIA review failed (${response.status}): ${await response.text()}`);
  }

  const data = (await response.json()) as {
    choices?: Array<{ message?: { content?: unknown } }>;
  };
  const content = extractMessageContent(data).trim();
  if (!content) {
    throw new Error('El revisor no devolvió contenido');
  }

  return parseReview(extractJsonObject(content));
}
