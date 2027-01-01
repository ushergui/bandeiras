// Narradora: onde está cada fala e quanto dura. Os arquivos são mp3 de 40 kbps constantes
// (5 bytes por milissegundo), então o tamanho diz a duração sem abrir o áudio.
// Os áudios das cartas contêm respostas: a pasta fica fora do repositório e nunca é servida inteira.
import { createHash } from 'node:crypto';
import { statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

// falas que não revelam nada: ficam com os sons públicos do jogo
export const FIXAS = fileURLToPath(new URL('../../assets/audio/adivinha/fixas/', import.meta.url));

export const nomeDaVoz = (id, texto) => createHash('sha256').update(id + texto).digest('hex').slice(0, 20) + '.mp3';

function duracao(caminho) {
  try { const s = statSync(caminho); return s.isFile() ? Math.ceil(s.size / 5) : 0; } catch { return 0; }
}

// anota em cada carta as durações e os caminhos; o que falta fica com duração 0
export function comVozes(baralho, pasta, fixas = FIXAS) {
  const antes = { ultima: duracao(join(fixas, 'dica-ultima.mp3')) };
  for (let n = 1; n <= 9; n++) antes[n] = duracao(join(fixas, `dica-${n}.mp3`));
  return baralho.map((c) => {
    const tipo = c.tipo.toLowerCase();
    const arquivos = c.dicas.map((d) => join(pasta, nomeDaVoz(c.id, d.t))), arquivoResposta = join(pasta, nomeDaVoz(c.id, c.resposta));
    return {
      ...c,
      voz: {
        antes, arquivos, arquivoResposta,
        tema: /^[a-z]+$/.test(tipo) ? duracao(join(fixas, `tema-${tipo}.mp3`)) : 0,
        dicas: arquivos.map(duracao), resposta: duracao(arquivoResposta),
      },
    };
  });
}
