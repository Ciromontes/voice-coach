import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mentor } from '../lib/mentor';
import { parseReview } from '../lib/session-review';
import { spokenTurns } from '../lib/review-turns';
import { similar } from '../lib/utterance';
import type { ChatMessage, CascadeProvider } from '../lib/providers/types';

const reading: ChatMessage = {role:'user',content:'[Texto para analizar]: Friday, January 1 Jehovah invites us to become his friends.'};
const input: ChatMessage[] = [reading, {role:'user',content:'I like having a choice.'}];
const mock = (respond: CascadeProvider['respond']) => ({respond} as CascadeProvider);
const cases = [
  ['A1','Who is your friend?', '¿Quién es tu amigo?', 'Jehovah is my best friend.', 'Jehová es mi mejor amigo.'],
  ['A2','Why do you trust Jehovah?', '¿Por qué confías en Jehová?', 'I trust him because he lets me make my own choices.', 'Confío en él porque me deja tomar mis propias decisiones.'],
  ['B1','How could you give a friend that same freedom?', '¿Cómo podrías darle esa misma libertad a un amigo?', 'I would give my friend time because a personal decision takes thought. For example, I could share a verse and then listen patiently without interrupting.', 'Le daría tiempo a mi amigo porque una decisión personal requiere reflexión. Por ejemplo, podría compartir un versículo y luego escuchar con paciencia sin interrumpir.'],
  ['B2','When might encouragement start to feel like pressure?', '¿Cuándo podría el ánimo convertirse en presión?', 'I think encouragement can become pressure when we insist on an immediate answer, because a person may need time to reflect. For instance, after sharing a Bible verse with a neighbor, I would let him choose whether to continue the conversation.', 'Creo que el ánimo puede convertirse en presión cuando insistimos en una respuesta inmediata, porque la persona puede necesitar tiempo para reflexionar. Por ejemplo, después de compartir un versículo con un vecino, le dejaría decidir si desea continuar la conversación.'],
] as const;
for (const [level,en,es,answer,translation] of cases) test(level+' linked bilingual exchange',async()=>{
  const provider = mock(async ([data],prompt) => {
    const ctx = JSON.parse(data!.content);
    assert.equal(ctx.level,level);
    assert.match(ctx.reading,/^Jehovah/);
    assert.ok(prompt?.includes(ctx.goal));
    return JSON.stringify({coach:[{en,es}],answers:answer.split('. ').map((s,i)=>({en:s,es:translation.split('. ')[i]}))});
  });
  assert.deepEqual(await mentor(provider,input,level,[],220,'coach'),[{en,es}]);
  const result = await mentor(provider,[...input,{role:'assistant',content:en}],level,[],219,'answers');
  assert.equal(result.map(p=>p.en).join('. '),answer);
  assert.equal(result.map(p=>p.es).join('. '),translation);
});
test('one replacement at most, including malformed or untranslated examples',async()=>{
  for (const draft of ['oops',JSON.stringify({answers:[{en:'I like having a choice.'}]}),
    JSON.stringify({answers:[{en:'I like having a choice.',es:'Me gusta poder elegir.'}]}),
    JSON.stringify({answers:[{en:'Jehovah is my best friend.',es:'Jehová es mi mejor amigo.'}]})]) {
    let calls=0;
    const provider=mock(async()=>{calls++;return draft;});
    assert.deepEqual(await mentor(provider,input,'A1',['Jehovah is my best friend.'],90,'answers'),[]);
    assert.equal(calls,2);
  }
  assert.ok(similar("I appreciate the eunuch's immediate response to understanding God's purpose.", "I appreciate his immediate response to understanding God's purpose."));
});
test('unaligned question and invalid closing rejected',async()=>{
  const provider=mock(async()=>JSON.stringify({coach:[{en:'Where is he?',es:'Estoy aquí.'}]}));
  const pair=(await mentor(provider,input,'A1',[],100,'coach'))[0]!;
  assert.match(pair.es,/¿.*\?/);
  assert.match(pair.en,/Jehovah/);
  const close=await mentor(mock(async()=>JSON.stringify({coach:[pair]})),input,'A1',[],30,'close');
  assert.doesNotMatch(close[0]!.en,/\?/);
  assert.match(close[0]!.en,/Goodbye/);
});
test('unclear transcription is preserved, clarified and excluded from grading',async()=>{
  const messages:ChatMessage[]=[reading,{role:'user',content:"I appreciate good's purpose."}];
  const result=await mentor(mock(async()=>''),messages,'B2',[],40,'coach');
  assert.match(result[0]!.en,/mean/);
  assert.equal(messages[1]!.content,"I appreciate good's purpose.");
  assert.deepEqual(spokenTurns(messages),[]);
});
test('correct sentences need no change, including contractions and punctuation',()=>{
  for(const improved of ['I HAVE seen prayer bring hope!',"I've seen prayer bring hope"]){
    const review=parseReview({improvements:[{turn:1,improved,note:'No hay cambios.'}]},
      spokenTurns([{role:'user',content:'I’ve seen prayer bring hope.'}]));
    assert.deepEqual(review.improvements,[]);
  }
});
