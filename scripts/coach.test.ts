import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { bilingualHelp } from '../lib/bilingual';
import { config } from '../lib/config';
import { getCascadeProvider } from '../lib/providers';
import { reviewSession } from '../lib/session-review';
import { localReview, reviewMessages, spokenTurns, getFeedback } from '../lib/review-turns';
import { sentenceStarter } from '../lib/practice';

const turns = reviewMessages([
  { id: '1', speaker: 'user', sourceText: 'A reading for practice', text: 'Reading', isFinal: true },
  { id: '2', speaker: 'coach', text: 'What gives you peace?', isFinal: true },
  { id: '3', speaker: 'user', text: 'Prayer gives me mental peace.', isFinal: true },
]);

test('uses actual questions, excludes pasted text, and retries an empty review', async t => {
  t.mock.method(config.nvidia, 'apiKey', () => 'test');
  let attempts = 0;
  t.mock.method(globalThis, 'fetch', async (_url: unknown, options: RequestInit) => {
    const body = JSON.parse(String(options.body));
    assert.doesNotMatch(body.messages[1].content, /Reading|A reading/);
    const content = ++attempts === 1 ? '' : JSON.stringify({ improvements: [
      { turn: 99, improved: 'invented', note: 'invented' },
      { turn: 1, original: 'invented', improved: 'Prayer gives me peace of mind.', note: 'Expresión natural.' },
    ] });
    return Response.json({ choices: [{ message: { content } }] });
  });
  const review = await reviewSession(turns);
  assert.equal(attempts, 2);
  assert.equal(review.improvements.length, 1);
  assert.equal(review.improvements[0]?.question, turns[1]?.content);
  assert.equal(review.improvements[0]?.original, turns[2]?.content);
});

test('network failure leaves an honest partial review, never grades reading', async t => {
  t.mock.method(globalThis, 'fetch', async () => { throw Error('offline'); });
  assert.equal(spokenTurns(turns.slice(0, 2)).length, 0);
  const result = await getFeedback('test', turns);
  assert.equal(result.partial, true);
  assert.match(result.improvements[0]!.improved, /peace of mind/);
  assert.equal(localReview([{role:'user',content:'I enjoy reading.'}]).improvements.length, 0);
});

test('recovers a malformed bilingual example separately from a valid translation', async t => {
  const provider = getCascadeProvider('nvidia-cascade');
  const inputs: string[] = [];
  t.mock.method(provider, 'respond', async (data: {content:string}[]) => {
    inputs.push(data[0]!.content);
    return inputs.length === 1 ? JSON.stringify({ fullTranslation: 'Estoy de acuerdo. ¿Por qué oras?',
      replyEnglish: 'Why?', replySpanish: '¿Por qué?' }) :
      JSON.stringify({ en: 'I pray to feel closer to Jehovah.', es: 'Oro para acercarme a Jehová.' });
  });
  const result = await bilingualHelp(provider, 'Agreed. Why do you pray?', true, 'A2', 'Bible reading', true);
  assert.match(inputs[0]!, /Bible reading/);
  assert.equal(result.coach[0]?.es, 'Estoy de acuerdo.');
  assert.match(result.answer!, /Jehovah/);
  assert.equal(inputs.length, 2);
});
test('starter respects spiritual and secular topics', () => {
  assert.match(sentenceStarter('Why?', 'Bible reading').es, /Jehová/);
  assert.doesNotMatch(sentenceStarter('What do you cook?', 'Dinner').es, /Jehová/);
});
