// Decide se um palpite escrito vale. Aceita sem acento, tudo junto, como se fala e
// erro pequeno de digitação (uns 80% certo). Não aceita nome pela metade nem outra
// palavra que existe ("pato" não vale para "gato").
const ARTIGO = /^(?:(?:e|eh|acho que|acho que e|sera que e|deve ser)\s+)?(?:(?:o|a|os|as|um|uma|uns|umas)\s+)?(?=\S{2})/;

export function limpa(s) {
  return String(s ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
}
const semArtigo = (s) => s.replace(ARTIGO, '') || s;

// como se fala: "einstein" e "ainstain", "xicara" e "chicara"
export function som(s) {
  return s.replace(/ /g, '').replace(/ph/g, 'f').replace(/sch|sh|ch/g, 'x').replace(/th/g, 't').replace(/lh/g, 'li').replace(/nh/g, 'ni').replace(/h/g, '')
    .replace(/w/g, 'v').replace(/y/g, 'i').replace(/ei/g, 'ai').replace(/sc(?=[ei])/g, 's').replace(/c(?=[ei])/g, 's').replace(/qu(?=[ei])/g, 'k').replace(/[qc]/g, 'k')
    .replace(/g(?=[ei])/g, 'j').replace(/gu(?=[ei])/g, 'g').replace(/z/g, 's').replace(/m(?=[^aeioubp]|$)/g, 'n').replace(/l(?=[^aeiou]|$)/g, 'u').replace(/(.)\1+/g, '$1');
}

// quantos erros separam duas palavras; vizinhas trocadas contam um
export function erros(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 0; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
  }
  return d[a.length][b.length];
}
const folga = (n) => (n < 4 ? 0 : n < 8 ? 1 : n < 13 ? 2 : 3);
const singular = (s) => s.split(' ').map((p) => (p.length > 3 ? p.replace(/s$/, '') : p)).join(' ');

// todas as palavras do baralho: o que for uma delas existe de verdade
export function vocabulario(baralho, extras = []) {
  const v = new Set();
  const poe = (t) => { for (const p of limpa(t).split(' ')) if (p.length > 2) { v.add(p); v.add(singular(p)); } };
  for (const c of baralho) { poe(c.resposta); (c.aceitas || []).forEach(poe); (c.parecidas || []).forEach(poe); c.dicas.forEach((d) => poe(d.t)); }
  extras.forEach(poe);
  return v;
}

export function julga(texto, carta, palavras = new Set()) {
  const t = semArtigo(limpa(texto));
  if (!t) return false;
  const j = t.replace(/ /g, '');
  const formas = [carta.resposta, ...(carta.aceitas || [])].map((f) => semArtigo(limpa(f))).filter(Boolean);
  if (formas.some((f) => f.replace(/ /g, '') === j || singular(f) === singular(t))) return true;
  // outra coisa que existe, escrita certinho, não é erro de digitação
  const negadas = (carta.parecidas || []).map((p) => semArtigo(limpa(p)));
  if (negadas.some((n) => singular(n) === singular(t))) return false;
  return formas.some((f) => {
    const fj = f.replace(/ /g, ''), certas = new Set(f.split(' ').flatMap((p) => [p, singular(p)]));
    const estranha = t.split(' ').some((p) => p.length > 2 && !certas.has(p) && !certas.has(singular(p)) && (palavras.has(p) || palavras.has(singular(p))));
    if (estranha) return false;
    if (/\d/.test(f + t) && f.replace(/\D/g, '') !== t.replace(/\D/g, '')) return false;
    if (som(f) === som(t)) return true;
    const max = folga(Math.min(j.length, fj.length));
    return erros(j, fj) <= max || erros(som(t), som(f)) <= Math.min(max, folga(Math.min(som(t).length, som(f).length)));
  });
}
