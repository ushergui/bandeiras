// Único lugar que fala com o SQLite (node:sqlite ainda é experimental).
// Tabelas com prefixo adv_: no futuro o mesmo arquivo serve ao jogo de bandeiras.
import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

export function abrirBanco(dir) {
  mkdirSync(dir, { recursive: true });
  const db = new DatabaseSync(join(dir, 'detetive.db'));
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA busy_timeout = 3000;
    CREATE TABLE IF NOT EXISTS adv_salas (codigo TEXT PRIMARY KEY, dados TEXT NOT NULL, mexida INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS adv_vistas (familia TEXT NOT NULL, carta TEXT NOT NULL, PRIMARY KEY (familia, carta));
    CREATE TABLE IF NOT EXISTS adv_partidas (id INTEGER PRIMARY KEY, familia TEXT NOT NULL, fim INTEGER NOT NULL, resultado TEXT NOT NULL);
  `);
  const q = {
    salvar: db.prepare('INSERT INTO adv_salas (codigo, dados, mexida) VALUES (?, ?, ?) ON CONFLICT(codigo) DO UPDATE SET dados = excluded.dados, mexida = excluded.mexida'),
    salas: db.prepare('SELECT codigo, dados, mexida FROM adv_salas'),
    apagar: db.prepare('DELETE FROM adv_salas WHERE codigo = ?'),
    vistas: db.prepare('SELECT carta FROM adv_vistas WHERE familia = ?'),
    limpa: db.prepare('DELETE FROM adv_vistas WHERE familia = ?'),
    viu: db.prepare('INSERT OR IGNORE INTO adv_vistas (familia, carta) VALUES (?, ?)'),
    partida: db.prepare('INSERT INTO adv_partidas (familia, fim, resultado) VALUES (?, ?, ?)'),
  };
  function junto(fn) {
    db.exec('BEGIN');
    try { fn(); db.exec('COMMIT'); } catch (e) { db.exec('ROLLBACK'); throw e; }
  }
  return {
    // estado da sala, cartas vistas e resultado entram juntos
    salvar({ codigo, dados, mexida, familia, vistas, resultado }) {
      junto(() => {
        q.salvar.run(codigo, JSON.stringify(dados), mexida);
        if (vistas) { q.limpa.run(familia); for (const c of vistas) q.viu.run(familia, c); }
        if (resultado) q.partida.run(familia, mexida, JSON.stringify(resultado));
      });
    },
    salas: () => q.salas.all().flatMap((l) => {
      try { return [{ codigo: l.codigo, mexida: l.mexida, dados: JSON.parse(l.dados) }]; } catch { return []; }
    }),
    apagar: (codigo) => { q.apagar.run(codigo); },
    vistas: (familia) => q.vistas.all(familia).map((l) => l.carta),
    fechar: () => db.close(),
  };
}
