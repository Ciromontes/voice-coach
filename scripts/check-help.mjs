// Run explicitly against production with APP_PASSWORD. Uses two text requests.
import assert from 'node:assert/strict';
const base = 'https://voice-coach-roan.vercel.app/api/';
async function post(path, body) {
  const response = await fetch(base + path, {
    method: 'POST', redirect: 'error', signal: AbortSignal.timeout(45000),
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  assert.equal(response.status, 200, path + ' HTTP ' + response.status);
  return response.json();
}

assert.ok(process.env.APP_PASSWORD, 'APP_PASSWORD missing');
const { sessionToken } = await post('session', {
  password: process.env.APP_PASSWORD, provider: 'nvidia-cascade',
});
for (const suggest of [true, false]) {
  const start = Date.now();
  const request = {
    sessionToken, step: 'hint', level: 'A2', suggest,
    messages: [{ role: 'assistant', content: 'Patience helps learners feel safe. How do you help a new student?' }],
  };
  let result = await post('cascade', request);
  if (suggest && !result.answers?.length) result = await post('cascade', { ...request, retry: true });
  assert.ok(result.questionEs?.includes('?'));
  assert.match(result.questionEs, /paciencia/i);
  assert.equal(Boolean(result.answer && result.answerEs), suggest);
  assert.equal(result.coach.length, 2);
  assert.ok(result.coach.every(pair => pair.en && pair.es));
  if (suggest) {
    assert.notEqual(result.answer, result.answerEs);
    assert.ok(result.answers?.length);
    assert.ok(result.answers.every(pair => pair.en && pair.es));
  } else assert.equal(result.answers, undefined);
  console.log({ suggest, ms: Date.now() - start, translation: result.questionEs,
    example: result.answer, meaning: result.answerEs });
}
