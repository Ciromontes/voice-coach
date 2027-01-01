export type DailyReading = { heading: string; verse: string; comment: string };
export type Calendar = Record<string, DailyReading>;
export const storageKey = 'voiceCoach.lecturas.es.2027';
export const dateKey = (date: Date) =>
  [date.getFullYear(), String(date.getMonth()+1).padStart(2,'0'), String(date.getDate()).padStart(2,'0')].join('-');

// This edition prints accent marks separately, slightly above the baseline.
export function pageText(items: Array<{ str: string; transform: number[]; width: number; hasEOL: boolean } | { type: string }>) {
  let result = '', accent = '', space = false, end = 0;
  for (const item of items) {
    if (!('str' in item)) continue;
    const x = item.transform[4]!;
    if (['´','˜','¨'].includes(item.str)) {
      accent = item.str === '´' ? '\u0301' : item.str === '˜' ? '\u0303' : '\u0308';
      continue;
    }
    if (item.str === ' ') { space = true; continue; }
    if (item.str) {
      if (space && (!accent || x - end > 1)) result += ' ';
      const word = item.str.replaceAll('ı','i');
      result += accent ? (word[0] + accent + word.slice(1)).normalize('NFC') : word;
      end = x + item.width;
      accent = '';
      space = false;
    }
    if (item.hasEOL && !accent) { result += '\n'; space = false; end = 0; }
  }
  return result;
}

export function parseYear(raw: string): Calendar {
  const calendar: Calendar = {};
  const text = raw.replace(/FECHA DE LA CONMEMORACIÓN\s*\(después de la puesta del sol\)/g,'')
    .replace(/(\p{L})-\s*\n\s*(?=\p{Ll})/gu,'$1');
  const headings = [...text.matchAll(/^(Lunes|Martes|Miércoles|Jueves|Viernes|Sábado|Domingo) +(\d+) de ([a-z]+) *$/gm)];
  if (headings.length !== 365) throw Error('No se encontraron las 365 lecturas en español de 2027.');
  const formatter = new Intl.DateTimeFormat('es-CO',{weekday:'long',day:'numeric',month:'long'});
  for (const [i, match] of headings.entries()) {
    const day = new Date(2027,0,i+1,12);
    const heading = match[0].trim();
    if (formatter.format(day).replace(',','') !== heading.toLowerCase()) throw Error('Fecha inesperada: ' + heading);
    const body = text.slice(match.index! + match[0].length, headings[i+1]?.index)
      .replace(/\s+/g,' ').trim().replace(/\.(?=Él\b)/g, '. ').replace(/˚/g,'¶');
    const verse = body.match(/^.*?\([^()]*\d+:\d+[^()]*\)\.?/)?.[0];
    if (!verse || verse.length > 600 || !/w\d\d\.\d\d/.test(body)) throw Error('Lectura incompleta: ' + heading);
    calendar[dateKey(day)] = {heading, verse, comment:body.slice(verse.length).trim()};
  }
  return calendar;
}

export const focusOptions = {
  reflect: 'Reflexionar sobre Jehová',
  apply: 'Aplicarlo en mi vida',
  explain: 'Explicárselo a un amigo',
};
export type Focus = keyof typeof focusOptions;
export type PracticeDay = { source: string; focus: Focus };
export function dailyPrompt(focus: Focus) {
  return {
    reflect: 'Help the learner notice one detail about Jehovah’s qualities, purposes or care and explain what it means to them.',
    apply: 'Offer a short hypothetical everyday situation connected to the main verse. Help the learner express a practical response and their reason.',
    explain: 'Role-play a curious, friendly listener. Help the learner explain this specific principle to a friend in everyday words, using one illustration.',
  }[focus];
}
