import type { ChatMessage } from './providers/types';
import type { LanguageReview, SubtitleEntry } from '@/types/session';

export function spokenTurns(messages: ChatMessage[]) {
  let question = '';
  return messages.flatMap(m => {
    const text = m.content.trim();
    if (m.role === 'assistant') { question = text; return []; }
    if (m.role !== 'user' || !text) return [];
    if (text.startsWith('[Texto para analizar]:')) { question = ''; return []; }
    const answer = { question, original: text };
    question = '';
    return [answer];
  }).map((pair, i) => ({ turn: i + 1, ...pair }));
}

export function reviewMessages(entries: SubtitleEntry[]): ChatMessage[] {
  return entries.map(e => ({
    role: e.speaker === 'coach' ? 'assistant' : 'user',
    content: e.sourceText !== undefined ? '[Texto para analizar]:' : e.text,
  }));
}

// Reglas limitadas a expresiones identificables en la transcripción.
export function localReview(messages: ChatMessage[]): LanguageReview {
  const turns = spokenTurns(messages);
  const improvements: LanguageReview['improvements'] = [];
  for (const { question, original } of turns) {
    const notes: string[] = [];
    let improved = original;
    if (/^in this moment,? i (?:am|don't|have|feel)\b/i.test(improved)) {
      improved = improved.replace(/^in this moment,? /i, 'Right now, ');
      notes.push('Para describir tu situación actual, “right now” suena más natural.');
    }
    if (/\bmental peace\b/i.test(improved)) {
      improved = improved.replace(/\bmental peace\b/gi, 'peace of mind');
      notes.push('Para hablar de tranquilidad, prueba la expresión “peace of mind”.');
    }
    if (/\bthe Jehovah['’]s\b/i.test(improved)) {
      improved = improved.replace(/\bthe (Jehovah['’]s)\b/gi, '$1');
      notes.push('El posesivo “Jehovah’s” ya determina el sustantivo. Omite “the”.');
    }
    if (/\b(the|my|a|to|in|I),?\s+\1\b/i.test(improved)) {
      improved = improved.replace(/\b(the|my|a|to|in|I),?\s+\1\b/gi, '$1');
      notes.push('La transcripción muestra una repetición. Practica la frase sin ella.');
    }
    if (notes.length) improvements.push({ question, original, improved, note: notes.join(' ') });
    if (improvements.length === 3) break;
  }
  return { partial: true, strengths: [], improvements,
    closing: improvements.length ? 'Practica los cambios señalados. Esta revisión local es parcial.'
      : 'No se completó la revisión. Puedes volver a solicitarla en Mis prácticas si guardaste la sesión.' };
}

export async function getFeedback(password: string, messages: ChatMessage[]): Promise<LanguageReview> {
  try {
    const res = await fetch('/api/feedback', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password, messages }), signal: AbortSignal.timeout(32000),
    });
    if (res.ok) {
      const { review } = await res.json();
      if (review?.improvements?.length) return review;
    }
  } catch { /* La revisión local también funciona sin red. */ }
  return localReview(messages);
}
