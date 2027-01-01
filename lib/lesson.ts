import type { ChatMessage } from './providers/types';

const profiles = {
  A1: [12, 'Use concrete nouns and simple verbs. Invite a choice or one personal detail.'],
  A2: [20, 'Connect a detail to the main idea. Invite one short reason using because.'],
  B1: [30, 'Invite an explanation, comparison or real-life application in the learner’s own words.'],
  B2: [36, 'Explore a practical contrast with natural vocabulary.'],
  C1: [42, 'Consider a nuance or alternative perspective concisely.'],
} as const;
export const words = (text: string) => text.trim().split(/\s+/).filter(Boolean).length;

export function profile(value: string) {
  const key = value.match(/\b(A1|A2|B1|B2|C1)\b/)?.[1] as keyof typeof profiles | undefined;
  const level = key ?? 'A1';
  const [limit, task] = profiles[level];
  return { level, limit, instruction: 'CEFR ' + level + '. ' + task + ' Maximum ' + limit + ' words total.' };
}

export function lessonLevel(value: unknown, messages: ChatMessage[]) {
  if (value !== 'Auto') return profile(typeof value === 'string' ? value : '');
  const answers = messages.filter((m,i) => m.role === 'user' && !m.content.startsWith('[Texto para analizar]:')
    && m.content.trim().toLowerCase() !== messages[i-1]?.content.trim().toLowerCase());
  let step = 0;
  for (let i=1; i<answers.length; i+=2) {
    const needed = [5, 9, 14, 20][step];
    if (needed && [answers[i-1]!, answers[i]!].every(m => words(m.content) >= needed && !/don't understand|no entiendo/i.test(m.content))) step++;
  }
  return profile(Object.keys(profiles)[step]!);
}

// Dates in the publication header are metadata. Keep the original in local history.
export function readingBody(text: string) {
  return text.replace(/^\s*\[Texto para analizar\]:\s*/i, '')
    .replace(/^(?:sunday|monday|tuesday|wednesday|thursday|friday|saturday),?\s+[a-z]+\s+\d{1,2}(?:,?\s+\d{4})?\s*/i, '')
    .replace(/^(?:lunes|martes|miércoles|jueves|viernes|sábado|domingo),?\s+\d{1,2}\s+de\s+[a-z]+(?:\s+de\s+\d{4})?\s*/i, '').trim();
}

export function onTopic(text: string, context: string) {
  const holidays = [/\bnew year(?:'s|’s)?\b|año nuevo/i, /christmas|navidad/i, /birthday|cumpleaños/i,
    /halloween/i, /thanksgiving|acción de gracias/i, /valentine|san valentín/i];
  return holidays.every(pattern => !pattern.test(text) || pattern.test(context));
}
