// Sobe o jogo no computador, com as cartas de verdade se estiverem ao lado do projeto (senão, as de mentira), para a TV e os celulares da mesma rede.
//   node adivinha/jogar.mjs [porta]
// Para vários jogadores num navegador só, abra /adivinha?vaga=2, ?vaga=3…
import { existsSync, mkdtempSync } from 'node:fs';
import { networkInterfaces, tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

process.env.PORT = process.argv[2] || process.env.PORT || '8100';
const cartas = fileURLToPath(new URL('../../AdivinhaAi-cartas/cartas.json', import.meta.url));
process.env.ADIVINHA_BARALHO ||= existsSync(cartas) ? cartas : fileURLToPath(new URL('teste/baralho-falso.json', import.meta.url));
process.env.DADOS_DIR ||= mkdtempSync(join(tmpdir(), 'adv-jogar-'));
process.env.ADIVINHA_HOST = '';

await import('../deploy/server.mjs');

const redes = Object.values(networkInterfaces()).flat().filter((r) => r.family === 'IPv4' && !r.internal).map((r) => r.address);
for (const ip of redes.length ? redes : ['127.0.0.1']) {
  console.log(`\nTV:      http://${ip}:${process.env.PORT}/adivinha/tv\nCelular: http://${ip}:${process.env.PORT}/adivinha  (ou o QR da TV)`);
}
console.log('\nCtrl+C encerra.');
