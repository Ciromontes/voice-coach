import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { converse } from '../lib/dialogue';
import { lessonLevel, readingBody, profile, words } from '../lib/lesson';
import { config } from '../lib/config';
import { reviewSession } from '../lib/session-review';
import { bilingualHelp } from '../lib/bilingual';
import { getCascadeProvider } from '../lib/providers';
import type { ChatMessage } from '../lib/providers/types';
const provider = getCascadeProvider('nvidia-cascade');
const reading = '[Texto para analizar]: Friday, January 1 Jehovah shows love through creation.';
const history: ChatMessage[] = [{role:'user',content:reading}];

for (const [level, limit, question] of [
  ['A1',12,'What do you like about nature?'],
  ['A2',20,'How does nature show Jehovah’s love?'],
  ['B1',30,'How could you use an example from nature to explain Jehovah’s love to someone?'],
] as const) {
  test(level + ' rejects a long reply and keeps the same reading', async () => {
    let calls = 0;
    const result = await converse({...provider, async respond(input, prompt) {
      assert.match(prompt!, new RegExp(level + '.*' + limit + ' words'));
      assert.doesNotMatch(input[0]!.content, /January/);
      assert.match(input[0]!.content, /creation/);
      return calls++ === 0 ? 'Nature '.repeat(limit+1) : question;
    }}, history, level);
    assert.equal(result, question);
    assert.ok(words(result) <= limit);
    assert.equal(history[0]!.content, reading);
  });
}
test('calendar heading cannot start a celebration topic, recent answers reach the provider', async () => {
  const turns: ChatMessage[] = [...history,{role:'assistant',content:'Birds sing.'},{role:'user',content:'I like birds.'}];
  let count = 0;
  const text = await converse({...provider, async respond(messages) {
    assert.equal(messages.at(-1)?.content, 'I like birds.');
    return count++ === 0 ? 'Happy New Year!' : 'How do birds show love?';
  }}, turns, 'A1');
  assert.equal(text,'How do birds show love?');
  assert.equal(readingBody('Viernes 1 de enero de 2027 La creación.'), 'La creación.');
  assert.equal(lessonLevel('Auto',history).level,'A1');
});
test('skips a Spanish improvement and retries in English',async t=>{
  t.mock.method(config.nvidia,'apiKey',()=> 'dummy');
  let count=0;
  t.mock.method(globalThis,'fetch',async () => {
    const improved = count++ ? 'I love watching birds.' : 'Me encanta observar los pájaros.';
    return Response.json({choices:[{message:{content:JSON.stringify({improvements:[{turn:1, improved, note:'Usa gerundio.'}]})}}]});
  });
  const review=await reviewSession([...history,{role:'user',content:'I love watch birds.'}]);
  assert.equal(review.improvements[0]?.improved,'I love watching birds.');
  assert.equal(count,2);
});
test('keeps translation when the suggested answer is filler',async ()=>{
  const result=await bilingualHelp({...provider,async respond(){return JSON.stringify({
    fullTranslation:'¿Qué ves?',replyEnglish:'I agree.',replySpanish:'Estoy de acuerdo.'
  });}},'What do you see?',true,profile('A1').instruction);
  assert.equal(result.answers,undefined);
  assert.equal(result.questionEs,'¿Qué ves?');
});
