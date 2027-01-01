export function normalized(text: string) {
  return text.toLowerCase().replace(/’/g, "'")
    .replace(/\bi'm\b/g, 'i am').replace(/'ve\b/g,' have').replace(/'re\b/g,' are')
    .replace(/'ll\b/g,' will').replace(/\bcan't\b/g,'cannot').replace(/\bwon't\b/g,'will not')
    .replace(/n't\b/g,' not').replace(/\b(it|that|he|she|there)'s\b/g,'$1 is')
    .replace(/'/g,'').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
}

export const unclear = (text: string) => /\banuragha\b|\bgood['’]s purpose\b|\[(?:inaudible|unclear)\]/i.test(text);

export function similar(a: string, b: string) {
  const x = normalized(a), y = normalized(b);
  if (x === y) return true;
  const shorter = x.length < y.length ? x : y;
  if (shorter.split(' ').length >= 5 && (x.length < y.length ? y : x).includes(shorter)) return true;
  const left = new Set(x.split(' ')), right = new Set(y.split(' '));
  const common = [...left].filter(w => right.has(w)).length;
  return 2 * common / (left.size + right.size) >= 0.8;
}
