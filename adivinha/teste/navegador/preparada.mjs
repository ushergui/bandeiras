// Sala pronta para um caso raro: a partida começa por toques, o servidor para, o
// teste mexe no banco temporário (posição, fichas, ordem da carta) e ele volta.
import { DatabaseSync } from 'node:sqlite';
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { dorme } from './cdp.mjs';
import { servidor, monta, toca, ESCUTA } from './mesa.mjs';

export const naFase = (p, f, ms = 25000) => p.espera(`window.__v && window.__v.fase === '${f}'`, ms);

// começa a partida por toques, para o servidor, mexe no banco e volta com a pausa "volta"
export async function prepara(chrome, muda, { naVolta, nomes = ['Ana', 'Bruno', 'Carla'] } = {}) {
  let srv = await servidor();
  const mesa = await monta(chrome, srv, nomes, { antesTv: ESCUTA, antesCel: ESCUTA });
  const { telao, celulares, codigo } = mesa;
  await toca(celulares[0], 'comecar');
  await toca(celulares[0], 'pular');
  await naFase(telao, 'escolha');
  const ids = await Promise.all(celulares.map((c) => c.eval('window.__v.voce')));
  const { porta, dadosDir } = srv;
  await srv.mata();
  for (const c of celulares) await c.vai('about:blank');
  const db = new DatabaseSync(join(dadosDir, readdirSync(dadosDir).find((a) => /\.(db|sqlite3?)$/.test(a))));
  const linha = db.prepare('SELECT dados FROM adv_salas WHERE codigo = ?').get(codigo);
  const d = JSON.parse(linha.dados), e = d.estado;
  e.carta.itens.sort((a, b) => (a.dica === undefined) - (b.dica === undefined)); // o nº 1 é sempre dica
  const papel = { leitor: e.leitor, vez: e.vez, outro: ids.find((i) => i !== e.leitor && i !== e.vez) };
  muda(e, papel);
  db.prepare('UPDATE adv_salas SET dados = ? WHERE codigo = ?').run(JSON.stringify(d), codigo);
  db.close();
  srv = await servidor({ porta, dadosDir });
  await telao.vai(srv.base + '/adivinha/tv');
  await telao.espera('window.__v', 30000);
  const abreCel = async (c) => { await c.vai(`${srv.base}/adivinha?s=${codigo}`); await c.espera('window.__v'); };
  const na = (p) => celulares[ids.indexOf(papel[p])];
  // primeiro voltam dois, sem a pessoa da vez: é quando aparece a espera por quem falta
  for (const c of celulares) if (c !== na('vez')) await abreCel(c);
  if (naVolta) await naVolta(telao);
  await abreCel(na('vez'));
  await naFase(telao, 'escolha', 40000);
  const de = (p) => celulares[ids.indexOf(papel[p])];
  return { srv, mesa, telao, celulares, codigo, papel, de, volta: `${srv.base}/adivinha?s=${codigo}` };
}
