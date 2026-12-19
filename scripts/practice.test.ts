import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { difficulty, parseHint } from '../lib/practice';

test('accepts bilingual responses and strips code fences', () => {
  const hint = { questionEs: '¿Por qué?', answer: 'It helps me.', answerEs: 'Me ayuda.' };
  const json = JSON.stringify(hint);
  assert.deepEqual(parseHint(json), hint);
  assert.deepEqual(parseHint(json.replace('questionEs', 'fullTranslation')), hint);
  assert.deepEqual(parseHint('\x60\x60\x60json\n' + json + '\n\x60\x60\x60'), hint);
});

test('rejects missing translations and malformed output', () => {
  for (const value of ['invalid', '{}', '{"questionEs":"hola","answer":"Hi","answerEs":" "}']) {
    assert.throws(() => parseHint(value));
  }
});

test('only predefined levels reach the prompt', () => {
  assert.equal(difficulty('unexpected'), difficulty('Auto'));
  assert.match(difficulty('B2'), /B2/);
});

import { NextRequest } from 'next/server';
import { POST } from '../app/api/cascade/route';
import { config } from '../lib/config';
import { signSessionToken } from '../lib/session-token';
import { getCascadeProvider } from '../lib/providers';

test('authorized hints use session provider without requesting speech', async t => {
  t.mock.method(config.auth, 'sessionSecret', () => 'local-test-only');
  const provider = getCascadeProvider('nvidia-cascade');
  const hint = { questionEs: '¿Cómo estás?', answer: 'I am fine.', answerEs: 'Estoy bien.' };
  const respond = t.mock.method(provider, 'respond', async (_messages: unknown, instructions: string) => {
    assert.match(instructions, /B1/);
    return JSON.stringify(hint);
  });
  const speak = t.mock.method(provider, 'speak', async () => { throw Error(); });
  const request = (sessionToken: string, role: string) => POST(new NextRequest('http://localhost/api/cascade', {
    method: 'POST',
    body: JSON.stringify({ sessionToken, step: 'hint', level: 'B1', messages: [{ role, content: 'How are you?' }] }),
  }));
  const token = signSessionToken('nvidia-cascade', 5);
  assert.equal((await request('', 'assistant')).status, 401);
  assert.equal((await request(token, 'user')).status, 400);
  assert.equal((await request(token, 'system')).status, 400);
  assert.deepEqual(await (await request(token, 'assistant')).json(), {
    ...hint, coach: [{ en: 'How are you?', es: hint.questionEs }],
    answers: [{ en: hint.answer, es: hint.answerEs }],
  });
  assert.equal(respond.mock.callCount(), 1);
  assert.equal(speak.mock.callCount(), 0);
});

test('handles reasoning and extra text outside JSON', () => {
  const hint = { questionEs: '¿Por qué?', answer: 'It helps.', answerEs: 'Ayuda.' };
  assert.deepEqual(parseHint('<think>{}</think> Output: ' + JSON.stringify(hint)), hint);
});

test('translation stays available with disabled suggestions or broken JSON', async t => {
  t.mock.method(config.auth, 'sessionSecret', () => 'local-test-only');
  const provider = getCascadeProvider('nvidia-cascade');
  const respond = t.mock.method(provider, 'respond', async (_messages: unknown, instructions: string) =>
    instructions.includes('Return ONLY JSON') ? 'invalid' : '¿Cómo estás?');
  for (const suggest of [false, true]) {
    const response = await POST(new NextRequest('http://localhost/api/cascade', {
      method: 'POST',
      body: JSON.stringify({ sessionToken: signSessionToken('nvidia-cascade', 5),
        step: 'hint', suggest, messages: [{ role: 'assistant', content: 'How are you?' }] }),
    }));
    assert.deepEqual(await response.json(), { questionEs: '¿Cómo estás?', coach: [{ en: 'How are you?', es: '¿Cómo estás?' }] });
    assert.equal(respond.mock.callCount(), suggest ? 3 : 1);
  }
});

test('maps explicitly named languages and rejects duplicate replies', () => {
  const data = { fullTranslation: '¿Cómo ayudas?', replyEnglish: 'I listen.', replySpanish: 'Escucho.' };
  assert.equal(parseHint(JSON.stringify(data)).answer, 'I listen.');
  assert.equal(parseHint(JSON.stringify(data), true).answer, 'Escucho.');
  assert.throws(() => parseHint(JSON.stringify({ ...data, replyEnglish: 'Escucho.' })));
});

import { replyPairs, sentences } from '../lib/bilingual';

test('rejects Spanish paraphrases in the English slot even with Markdown', () => {
  assert.throws(() => replyPairs('How do you help?', '¿Cómo ayudas?'));
  assert.throws(() => replyPairs('**No, compartiendo aprendo.**', 'No, al compartir aprendo.'));
  assert.throws(() => replyPairs('I learn. Yo comparto.', 'Aprendo. Yo también comparto.'));
  assert.throws(() => replyPairs('I learn. I share.', 'Aprendo y comparto.'));
});

test('keeps every English sentence next to its Spanish translation', () => {
  assert.deepEqual(replyPairs('**I share my notes.** I learn too.', 'Comparto mis notas. También aprendo.'), [
    { en: 'I share my notes.', es: 'Comparto mis notas.' },
    { en: 'I learn too.', es: 'También aprendo.' },
  ]);
  assert.equal(sentences("That's great!\n\nHow do you share?").length, 2);
});
