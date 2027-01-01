# -*- coding: utf-8 -*-
"""Falas do Adivinha Aí! (assets/audio/adivinha/), com a mesma voz do jogo.
  python tools/gerar_adivinha_audios.py [nome ...]  -> gera o que falta (ou refaz os nomes dados)
Só regras e clima: nenhuma fala diz dica nem resposta."""
import os, sys, subprocess
os.environ["HF_HUB_OFFLINE"] = "1"  # usa o modelo que já está no computador, sem baixar versão nova
sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from gerar_br_audios import load_model, log, REF, FFMPEG  # também entra na pasta do projeto

# o navegador guarda cada áudio por 1 ano: fala regravada ganha nome novo
FALAS = {
    "comeco": "Vai começar o Adivinha Aí! Preparem os celulares!",
    "regras-2": "Cada carta tem dez dicas! Escrevam o palpite no celular. Quem acerta antes, anda mais!",
    "carta": "Carta nova! Prestem atenção!",
    "chance": "Última chance!",
    "surpresa": "Surpresa no caminho!",
    "acertou": "Acertou!",
    "ninguem-2": "Essa ninguém adivinhou!",
    "desempate": "Deu empate! Vamos para a carta final!",
    "fim": "Fim de jogo! Palmas!",
}

PASTA = "assets/audio/adivinha"

if __name__ == "__main__":
    import soundfile as sf
    pede = sys.argv[1:]
    fila = [(n, t) for n, t in FALAS.items() if n in pede or (not pede and not os.path.exists("%s/%s.mp3" % (PASTA, n)))]
    os.makedirs(PASTA, exist_ok=True)
    log("%d falas" % len(fila))
    model = load_model() if fila else None
    for n, t in fila:
        wav = "%s/%s.wav" % (PASTA, n)
        sf.write(wav, model.generate(text=t, ref_audio=REF, language="pt")[0], 24000)
        # tira o silêncio das pontas e iguala o volume
        corta = "silenceremove=start_periods=1:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_threshold=-45dB,areverse"
        subprocess.run([FFMPEG, "-y", "-i", wav, "-af", corta + ",loudnorm=I=-16:TP=-1.5,apad=pad_dur=0.12", "-ar", "24000", "-codec:a", "libmp3lame", "-q:a", "3", wav[:-3] + "mp3"], check=True, capture_output=True)
        os.remove(wav)
        log("ok " + n)
