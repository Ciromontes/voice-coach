import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import type { ChatMessage, CascadeProvider } from '../lib/providers/types';
import { converse, dialoguePlan } from '../lib/dialogue';
import { difficulty, tutor, sentenceStarter } from '../lib/practice';
import { getCascadeProvider } from '../lib/providers';

const user = (content: string): ChatMessage => ({ role: 'user', content });
const coach = (content: string): ChatMessage => ({ role: 'assistant', content });
const mock = (respond: CascadeProvider['respond']) => ({ ...getCascadeProvider('nvidia-cascade'), respond });

test('a clarification takes priority over another question and keeps the full history', async () => {
  const history = [user('[Texto para analizar]: Friendship'), coach('When do you feel peaceful?'),
    user("I don't understand what it means when you say it's peaceful.")];
  const replies = ['What helps you feel calm?', 'Peaceful means calm. I feel at peace after a walk. Does that help?'];
  const prompts: string[] = [];
  const result = await converse(mock(async (input, prompt) => {
    assert.deepEqual(input, history);
    prompts.push(prompt!);
    return replies.shift()!;
  }), history, difficulty('Auto'));
  assert.match(prompts[0]!, /Language help takes priority/);
  assert.equal(prompts.length, 2);
  assert.equal(result, 'Peaceful means calm. I feel at peace after a walk.');
});

test('Spanish and English requests for help work without punctuation', () => {
  for (const text of ['Qué significa patient', 'No entiendo eso', 'What does it mean', 'How do I say esto']) {
    assert.equal(dialoguePlan([user(text)]).help, true);
  }
});

test('a second question is stripped, without a second call if the observation stands alone', async () => {
  let calls = 0;
  const result = await converse(mock(async () => {
    calls++;
    return 'A little patience can make a friend feel heard. Why is that important?';
  }), [user('[Texto para analizar]: Bible reading on patience'), coach('How can we be patient?'), user('I listen.')], 'A1');
  assert.equal(result, 'A little patience can make a friend feel heard.');
  assert.equal(calls, 1);
});

test('a repeated response prompts a new angle, a different reading resets the cycle', () => {
  const history = [user('I prefer to go by train.'), coach('It is comfortable.'), user('I prefer to go by train!')];
  assert.match(dialoguePlan(history).move, /repeated/);
  assert.equal(dialoguePlan([...history, user('[Texto para analizar]: How do birds fly?')]).coach.length, 0);
});

test('a secular turn can include one new question, without a fixed example', async () => {
  const line = 'The market smells of fresh bread. What would you buy?';
  assert.equal(await converse(mock(async () => line), [user('I like the market.')], 'A2'), line);
  assert.doesNotMatch(tutor(false), /read in the morning/);
  assert.doesNotMatch(sentenceStarter('Imagine a busy market.', 'Shopping').en, /Jehovah|courtship/);
});

test('a repeated question cannot survive a failed rewrite', async () => {
  const result = await converse(mock(async () => 'Why do you like it?'),
    [coach('Why do you like it?'), user('I like the colors.')], 'A1');
  assert.doesNotMatch(result, /\?/);
});
