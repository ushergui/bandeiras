# -*- coding: utf-8 -*-
"""Falas da competição na TV (assets/audio/tv/), com a mesma voz do jogo.
  python tools/gerar_tv_audios.py [nome ...]   -> gera o que falta (ou refaz os nomes dados)
Nenhuma fala pode entregar resposta: só regras, clima e placar."""
import os, sys, subprocess
os.environ["HF_HUB_OFFLINE"] = "1"  # usa o modelo que já está no computador, sem baixar versão nova
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from gerar_br_audios import load_model, log, REF, FFMPEG  # também entra na venv e na pasta do projeto

FALAS = {
    "comeco1": "Bem-vindos à competição do Detetive Global! Preparem os celulares!",
    "comeco2": "Vai começar a disputa! Quem conhece mais bandeiras?",
    "g_Pedacos": "Bandeira aos poucos! Descubra antes de todo mundo!",
    "g_Pintar": "Pinte a bandeira! Use as cores certas, de memória!",
    "g_Cabo": "Cabo de guerra! Toque rápido na bandeira do seu time!",
    "g_Desenho": "Desenhe e adivinhem! Um desenha, os outros descobrem o país!",
    "g_Forca": "Hora da forca! Escolha uma letra, ou arrisque o país!",
    "g_NomePorBandeira": "De que país é a bandeira? Olho na tela!",
    "g_BandeiraPorPais": "Qual é a bandeira? Procure no seu celular!",
    "g_Mapa": "De que país é o formato? Olhe bem o mapa!",
    "g_PaisPorCapital": "Vamos de capitais! De que país será?",
    "g_ContinentePorPais": "Agora é continente! Onde fica esse país?",
    "g_TudoNada": "Última rodada! É tudo ou nada!",
    "g_Bomba": "Bomba-relógio! Diga um país e passe a bomba para frente!",
    "b_europa": "Valendo! Digam países da Europa!", "b_asia": "Valendo! Digam países da Ásia!",
    "b_africa": "Valendo! Digam países da África!", "b_america": "Valendo! Digam países da América!",
    "b_oceania": "Valendo! Digam países da Oceania!",
    "bum1": "Bum! A bomba explodiu!", "bum2": "Cabum! Que estouro!",
    "g_Intrusa": "Ache a intrusa! Uma das bandeiras é de outro continente!",
    "g_Memoria": "Jogo da memória! Decore as cartas e ache os pares!",
    "g_Leilao": "Leilão de pistas! Quanto menos pistas, mais pontos!",
    "g_Falsa": "Certa ou falsificada? Olhe bem as cores da bandeira!",
    "g_Carimbo": "Carimbo certeiro! Carimbe só a bandeira pedida!",
    "i_europa": "Qual delas não é da Europa?", "i_asia": "Qual delas não é da Ásia?",
    "i_africa": "Qual delas não é da África?", "i_america": "Qual delas não é da América?",
    "q_memoria": "Decorem as cartas! Elas vão virar!",
    "q_leilao": "Que país é esse? Peçam poucas pistas!",
    "q_falsa": "Será que esta bandeira está certa?",
    "q_bandeira": "De qual país é esta bandeira?",
    "q_mapa": "De qual país é este formato?",
    "q_pedacos": "Que bandeira está aparecendo?",
    "q_desenho": "Valendo! Que país é esse?",
    "q_cabo": "Um, dois, três, puxem!",
    "q_forca": "Que país é esse? Escolha uma letra!",
    "tem1": "Acertou a letra!", "tem2": "Muito bem, essa letra tem!", "tem3": "Isso! Boa escolha!",
    "nao1": "Essa não tem!", "nao2": "Ih, estourou um balão!", "nao3": "Não foi dessa vez!",
    "ultimos": "Últimos segundos!",
    "virada1": "Que virada! Temos uma nova liderança!",
    "virada2": "Mudou tudo! Olha quem passou na frente!",
    "ninguem1": "Essa ninguém acertou!",
    "ninguem2": "Difícil, hein? Ninguém acertou!",
    "todos1": "Todo mundo acertou! Que time!",
    "todos2": "Uau! Acerto geral!",
    "empate": "Está empatado lá na frente!",
    "sabotagem": "Hora da sabotagem! Quem vocês vão atrapalhar?",
    "aposta": "Quanto vocês apostam? É segredo!",
    "fim1": "Acabou! Palmas para quem venceu!",
    "fim2": "Fim de jogo! Que competição incrível!",
    "fimempate": "Acabou em empate! Que disputa!",
}

if __name__ == "__main__":
    import soundfile as sf
    pede = sys.argv[1:]
    fila = [(n, t) for n, t in FALAS.items() if n in pede or (not pede and not os.path.exists("assets/audio/tv/%s.mp3" % n))]
    os.makedirs("assets/audio/tv", exist_ok=True)
    log("%d falas" % len(fila))
    model = load_model() if fila else None
    for n, t in fila:
        wav = "assets/audio/tv/%s.wav" % n
        sf.write(wav, model.generate(text=t, ref_audio=REF, language="pt")[0], 24000)
        # tira o silêncio das pontas e iguala o volume
        corta = "silenceremove=start_periods=1:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_threshold=-45dB,areverse"
        subprocess.run([FFMPEG, "-y", "-i", wav, "-af", corta + ",loudnorm=I=-16:TP=-1.5,apad=pad_dur=0.12", "-ar", "24000", "-codec:a", "libmp3lame", "-q:a", "3", wav[:-3] + "mp3"], check=True, capture_output=True)
        os.remove(wav)
        log("ok " + n)
