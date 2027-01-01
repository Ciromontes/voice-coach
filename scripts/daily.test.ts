import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { parseYear, pageText, focusOptions } from '../lib/daily';
import { converse } from '../lib/dialogue';
import { getCascadeProvider } from '../lib/providers';

function sampleYear() {
  const format = new Intl.DateTimeFormat('es-CO',{weekday:'long',day:'numeric',month:'long'});
  return Array.from({length:365},(_,i)=>{
    const day = format.format(new Date(2027,0,i+1,12)).replace(',','');
    return day[0]!.toUpperCase() + day.slice(1) + '\nEjemplo (Sal. 1:1).\nComen-\ntario ' + i + '. w26.02 3 ˚ 5';
  }).join('\n');
}

test('checks a complete year, missing days, duplicates and broken lines', () => {
  const source = sampleYear();
  const calendar = parseYear(source);
  assert.equal(Object.keys(calendar).length,365);
  assert.equal(calendar['2027-12-31']?.comment, 'Comentario 364. w26.02 3 ¶ 5');
  assert.equal(calendar['2027-03-22']?.heading, 'Lunes 22 de marzo');
  assert.throws(()=>parseYear(source.replace('Viernes 1 de enero','')));
  assert.throws(()=>parseYear(source.replace('Viernes 1 de enero','Sábado 2 de enero')));
});

test('attaches an accent to the following vowel', () => {
  const items = ['d','´','ı','a'].map((str,i)=>({str,transform:[1,0,0,1,i,0],width:1,hasEOL:false}));
  assert.equal(pageText(items),'día');
});

test('all daily goals use an English dialogue and exclude date metadata',async () => {
  const prompts = new Set<string>();
  for (const focus of Object.keys(focusOptions)) {
    await converse({...getCascadeProvider('nvidia-cascade'),async respond(msgs,prompt){
      prompts.add(prompt!);
      assert.match(prompt!, /ENGLISH practice/);
      assert.equal(msgs[0]?.content, '[Texto para analizar]: Ejemplo de amistad.');
      return 'What makes a good friend?';
    }},[{role:'user',content:'[Texto para analizar]: Viernes 1 de enero\nEjemplo de amistad.'}],'A1',focus);
  }
  assert.equal(prompts.size,3);
});
