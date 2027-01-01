import { normalized } from './utterance';
import { detect } from 'tinyld';
import { spokenTurns } from './review-turns';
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

function tryParseJson(text: string): unknown | null {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

function stripMarkdownFences(text: string): string {
  const trimmed = text.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced?.[1]) return fenced[1].trim();
  return trimmed.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
}

export function extractJsonObject(raw: string): unknown {
  const withoutThink = raw
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    .replace(/<think>[\s\S]*$/gi, '')
    .trim();

  const unfenced = stripMarkdownFences(withoutThink);
  const direct = tryParseJson(unfenced);
  if (direct !== null) return direct;

  const start = unfenced.indexOf('{');
  const end = unfenced.lastIndexOf('}');
  if (start !== -1 && end > start) {
    const sliced = tryParseJson(unfenced.slice(start, end + 1));
    if (sliced !== null) return sliced;
  }

  throw new Error('El revisor no devolvió JSON válido');
}

function asStringArray(value: unknown, max: number): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
    .map((item) => item.trim())
    .slice(0, max);
}

export function parseReview(raw: unknown, turns: ReturnType<typeof spokenTurns>): LanguageReview {
  const data = raw as Partial<LanguageReview> | null;
  const rows: unknown[] = Array.isArray(data?.improvements) ? data.improvements : [];
  if (!Array.isArray(data?.improvements)) throw Error('Formato de revisión inválido');
  let wrongLanguage = false;
  const used = new Set<number>();
  const improvements: LanguageReview['improvements'] = [];
  for (const row of rows) {
    if (!row || typeof row !== 'object') continue;
    const { turn, improved, note } = row as Record<string, unknown>;
    const source = turns.find(t => t.turn === Number(turn));
    if (!source || used.has(source.turn) || typeof improved !== 'string' || !improved.trim()
      || normalized(improved) === normalized(source.original) || !normalized(improved) || typeof note !== 'string' || !note.trim()) continue;
    if (detect(improved, { only: ['en','es'] }) === 'es' || /[¿¡]|\b(?:porque|quiero|estoy|pienso|creo que|debemos|puedo)\b/i.test(improved)) { wrongLanguage = true; continue; }
    if (detect(note, {only:['en','es']}) === 'en' ||
        (source.original.includes('objective') && improved.includes('respectful'))) continue;
    used.add(source.turn);
    improvements.push({ question: source.question, original: source.original,
      improved: improved.trim(), note: note.trim() });
    if (improvements.length === 2) break;
  }
  if (!improvements.length && wrongLanguage) throw Error('Idioma incorrecto');
  return { strengths: asStringArray(data?.strengths, 3), improvements,
    closing: typeof data?.closing === 'string' ? data.closing.trim() : '' };
}

export async function reviewSession(messages: ChatMessage[]): Promise<LanguageReview> {
  const turns = spokenTurns(messages);
  if (!turns.length) return { strengths: [], improvements: [], closing: 'La transcripción no fue clara. No se evaluó como un error de inglés.' };
  const model = config.nvidia.chatModel;
  const apiKey = config.nvidia.apiKey();
  for (const attempt of [0, 1]) {
    try {
      const response = await fetch(config.nvidia.baseUrl + '/chat/completions', {
        method: 'POST', signal: AbortSignal.timeout(13000),
        headers: { Authorization: 'Bearer ' + apiKey, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model, temperature: 0.2, max_tokens: 2200,
          ...(model === 'nvidia/nemotron-3.5-lightning-30b-a3b'
            ? { chat_template_kwargs: { enable_thinking: false } } : {}),
          messages: [
            { role: 'system', content: SESSION_REVIEW_PROMPT +
              (attempt ? ' Revisa el formato y los idiomas. No fuerces correcciones. Entrega el JSON sin preámbulos.' : '') },
            { role: 'user', content: JSON.stringify(attempt ? turns.slice(-3) : turns) },
          ],
        }),
      });
      if (!response.ok) {
        if (response.status < 500) break;
        continue;
      }
      const content = extractMessageContent(await response.json()).trim();
      if (content) return parseReview(extractJsonObject(content), turns);
    } catch { /* Un reintento acotado ante errores transitorios o respuestas incompletas. */ }
  }
  throw Error('No se pudo completar la revisión');
}
