import type { CascadeProvider, ChatMessage } from './providers/types';
import { COACH_SYSTEM_PROMPT } from './config';
import { cleanText, guide } from './practice';

const reading = '[Texto para analizar]:';
const normalize = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

function similar(a: string, b: string) {
  const x = new Set(normalize(a).split(' '));
  const y = new Set(normalize(b).split(' '));
  const shared = [...x].filter(w => y.has(w)).length;
  return shared >= 0.78 * Math.max(x.size, y.size);
}

export function dialoguePlan(messages: ChatMessage[]) {
  const start = messages.findLastIndex(m => m.role === 'user' && m.content.startsWith(reading));
  const recent = messages.slice(Math.max(0, start));
  const last = recent.at(-1)?.content.trim() ?? '';
  const prior = recent.slice(0, -1);
  const coach = prior.filter(m => m.role === 'assistant').map(m => m.content);
  const previous = prior.findLast(m => m.role === 'user' && !m.content.startsWith(reading));
  const spoken = !last.startsWith(reading);
  const help = spoken && /don['’]?t (?:understand|get it|know (?:what|how) to say)|do not understand|what (?:does|do|is|did).*(?:mean|meaning)|meaning of|how (?:do|can|would) (?:you|i|we) say|(?:can you |please |could you |^)explain|say that again|no (?:entiendo|entendí|comprendo|sé (?:qué|cómo) decir)|qué (?:significa|quiere decir|es)|cómo (?:se dice|digo)|explícame|ayúdame|necesito ayuda/i.test(last);
  const repeated = spoken && previous && similar(previous.content, last);
  const asked = /[?¿]/.test(coach.at(-1) ?? '');
  const direct = spoken && /[?¿]/.test(last);
  const statement = Boolean(help || repeated || asked || direct);
  const move = help ? 'Language help takes priority. Explain the confusing expression from the last exchange in plain words and demonstrate its use. If stuck, offer a short phrase to build on. Pause there.'
    : direct ? 'Answer the learner’s question directly with a helpful example.'
    : repeated ? 'The learner repeated an idea. Help them build on it with a fresh expression or an imagined situation. Do not seek another reason.'
    : asked ? 'You just asked something. Respond to the specific answer with a useful observation or relatable example. Leave room for a reaction.'
    : !spoken ? 'Open with a concrete observation about this reading in everyday language. Leave one easy opening to respond.'
    : coach.length >= 2 && coach.slice(-2).every(turn => !/[?¿]/.test(turn))
    ? 'After a specific observation, consider one easy invitation to share a new angle. No quiz.'
    : 'Develop the latest idea. Share an example, a natural phrase, or a brief imagined scene. Only ask if it opens a genuinely new angle.';
  return { help, coach, statement, move };
}

export async function converse(provider: CascadeProvider, messages: ChatMessage[], level: string) {
  const plan = dialoguePlan(messages);
  const instructions = [COACH_SYSTEM_PROMPT, guide, level, plan.move,
    plan.statement ? 'This turn must contain only statements. No questions, quizzes or requests for a response.'
      : 'A question is optional. Use at most one, after contributing something.'].join('\n');
  const generate = async (prompt: string) => cleanText(await provider.respond(messages, prompt))
    .replace(/^["“]([\s\S]+)["”]$/, '$1').trim();
  const recent = plan.coach.slice(-5);
  function usable(text: string) {
    if (!text || (plan.help && text.split(/\s+/).length < 4) || recent.some(turn => similar(turn, text))) return false;
    const questions = text.match(/[^.!?]*\?/g) ?? [];
    if (questions.length > 1 || (plan.statement && /[?¿]/.test(text))) return false;
    if (questions.some(q => recent.some(turn => turn.split(/[.!]/).some(line => similar(line, q))))) return false;
    return !questions.length || /[.!]/.test(text.split('?')[0]!);
  }
  const first = await generate(instructions);
  if (usable(first)) return first;
  // Keep a complete explanation if the model merely added a follow-up question.
  const beforeQuestion = (text: string) => text.replace(/[^.!?]*\?[\s\S]*$/, '').trim();
  const useful = (s: string) => s.length > 24 && usable(s);
  if (useful(beforeQuestion(first))) return beforeQuestion(first);
  const revised = await generate(instructions + '\nRewrite as a new, concrete statement without any question. ' +
    (plan.help ? 'Teach the meaning with an example.' : 'Add a detail or show a useful expression.')).catch(() => '');
  const detail = beforeQuestion(revised);
  if (usable(detail)) return detail;
  // Never send a repeated question or a fragment to speech synthesis.
  if (plan.help) return 'Let’s slow down. You can point to the exact word or phrase you want me to explain.';
  return 'Take your time. You can build on that idea with “For example…” or “What I mean is…”';
}
