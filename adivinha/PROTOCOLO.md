# Adivinha Aí!: protocolo entre o servidor e as telas

Base para as telas (tarefa 3). O servidor manda no jogo: as telas só mostram o que
recebem e pedem. Nada do Supabase.

## Regras para quem faz as telas

- **Nomes são texto, nunca HTML.** Use `textContent` (ou `esc()`, como em `js/tv.js`). O servidor
  só tira caracteres de controle, `<` e `>` e corta em 16 letras.
- **O segredo** fica no `localStorage` do aparelho. Vai na URL do `EventSource`: não o mostre,
  não o copie para o QR (o QR leva só o código da sala).
- `restante` é em milissegundos, contado no momento do envio. Faça a contagem local a partir da
  chegada; não use a hora do aparelho.
- Todo pedido de jogada leva `fase: v.faseId` (o da tela em que a pessoa tocou) e, de preferência,
  um `id` único, para o toque repetido não valer duas vezes. `atrasado` não é erro para mostrar:
  a tela já vai se atualizar.
- O `sw.js` do app ignora tudo que começa com `/adivinha`.

## Endereços

| Endereço | O que é |
|---|---|
| `GET /adivinha` | celular (`?s=ABCD` já traz o código; `?vaga=2` abre outra pessoa no mesmo navegador) |
| `GET /adivinha/tv` | TV |
| `GET /adivinha/t/<arquivo>` | scripts e estilos das telas (lista fechada em `rotas.mjs`) |
| `GET /adivinha/api/saude` | `{ok, cartas}` |
| `POST /adivinha/api/sala` | a TV cria a sala |
| `POST /adivinha/api/entrar` | o celular entra ou volta |
| `POST /adivinha/api/acao` | jogadas e ajustes |
| `GET /adivinha/api/eventos?codigo=&segredo=` | tudo o que o aparelho recebe (SSE) |
| `GET /adivinha/api/voz?codigo=&t=` | um áudio de carta já liberado (só a TV recebe o endereço) |

Com a variável `ADIVINHA_HOST` (opcional), o endereço `/` desse nome de host vira `/adivinha`
e `/tv` vira `/adivinha/tv`. A API continua em `/adivinha/api/`.

Sem baralho, pasta de dados ou banco: telas e API respondem **503** (`{erro:'indisponivel', motivo}`)
e o jogo de bandeiras segue normal.

## Narradora

A TV lê o tema, cada dica ("Dica número X", meio segundo, a dica; na última chance, "Última chance!" antes)
e a resposta. O celular não toca nada. Ligada por padrão; desliga pelo botão na sala (TV ou celular de quem começa).

**Arquivos.** As falas que não revelam nada ficam em `assets/audio/adivinha/fixas/`. Os áudios das cartas
contêm respostas e **nunca** entram no repositório nem em pasta servida: ficam na pasta `ADIVINHA_VOZES`
ou, sem ela, em `vozes/prontas` ao lado do `cartas.json`. O nome é `sha256(id + texto).slice(0, 20) + '.mp3'`,
com o texto da dica ou da resposta. Todos em mp3 de **40 kbps constantes**: a duração é o tamanho ÷ 5 (ms).

**Relógio.** O servidor soma a leitura ao prazo da dica. Em `v`, `tempo` é o da dica (20000; sem narradora, 30000):
enquanto `restante > tempo`, a narradora está lendo e as telas não mostram o relógio correndo. Já dá para
responder. Na volta de uma pausa, leitura cortada recomeça inteira. Só há leitura com a narradora ligada,
com uma TV que avisou que o som funciona e com o arquivo daquela dica; senão tudo é como sem narradora.
As fases `tema` esticam o que a fala do tema precisar (ela só começa depois que a roleta para).

**Segredo.** `v.voz` (só para a TV) traz `{dica: url}` ou `{resposta: url}`, apenas do que já está aberto.
O endereço é aleatório, criado na hora, guardado só na memória e válido para a carta atual daquela sala.
Sem nome de arquivo, sem cache e sem endereço de dica futura; o resto responde 404.

## Pedidos (JSON no corpo, até 2 KB)

### `sala`
Envia `{familia?}`. Recebe `{codigo, segredo, familia}`. A TV guarda os três. `familia` faz as cartas
já vistas não repetirem em salas novas. Se a TV recarregar, ligue o SSE com o `codigo` e o `segredo`
guardados; se vier 404, crie outra sala com a mesma `familia`.

### `entrar`
Envia `{codigo, nome, bicho?, segredo?, antigo?}`. Recebe `{id, segredo}`. Com o `segredo` de uma vaga que
existe, volta para ela (e atualiza nome e bichinho). Quem entra com a partida andando fica em
`espera` até a próxima carta. Depois de entrar, ligue o SSE.
`antigo` é o segredo que este aparelho tinha antes de tocar em **Sair**: ele não abre mais nada, só
serve para a pessoa não voltar à frente de onde estava (o nome não conta).

### `acao`
Envia `{codigo, segredo, tipo, ...}`. Quem pede é sempre o dono do segredo.
Recebe `{ok:true}` ou `{erro}`. A resposta **nunca** traz estado nem segredo.

| `tipo` | Quem pode | Fase | Campos | Efeito |
|---|---|---|---|---|
| `perfil` | pessoa | qualquer | `nome?`, `bicho?` | muda nome e bichinho |
| `sair` | pessoa | qualquer | | sai; o segredo deixa de valer |
| `config` | TV ou pessoa | `sala` | `duracao?` (`rapida`, `normal`, `longa`), `faixas?` (`ate7`, `8a10`, `11a15`, `16mais`), `narradora?` (booleano) | ajusta a partida |
| `som` | só a TV | qualquer | `ligado` (booleano) | a TV conta se o som dela funciona; mande ao ligar e quando mudar |
| `comecar` | TV ou pessoa | `sala` | | precisa de 2 pessoas ligadas |
| `sala_de_novo` | TV ou pessoa | `podio` | | volta à sala com as mesmas pessoas |
| `pular` | TV ou pessoa | `explica` | `fase` | pula a explicação |
| `palpite` | quem ainda deve responder | `dica` | `texto` (até 60 letras), `fase` | guarda o palpite; não dá para trocar |
| `passar` | quem ainda deve responder | `dica` | `fase` | não custa nada |
| `emote` | qualquer pessoa | todas | `e` (0 a 7) | reação: só a TV recebe, em `event: emote` com `{quem, e}`; uma a cada 0,6 s, o excesso some |
| `desistir` | quem ainda deve responder | `dica` | `fase` | fica fora até a próxima carta, sem custo e sem volta. Sem acertos e com todos os ligados de fora, a resposta aparece e ninguém anda nem volta |
| `alvo` | `pendencia.quem` | `alvo` | `alvo` (id), `fase` | escolhe a pessoa |

A resposta de `palpite` é sempre `{ok:true}`: nunca diz se acertou, se chegou perto ou se o nome está pela metade.

Erros: `atrasado`, `fase`, `nao_e_voce`, `ja_respondeu`, `vazio`, `alvo`, `precisa_de_duas_pessoas`,
`fora_da_sala`, `fora_do_podio`, `sala_cheia`, `nome`, `sala` (404: código ou segredo), `pedido` (400),
`grande` (413), `devagar` (429), `muitas_salas`.

## O que cada aparelho recebe (SSE)

`data: {"t":"estado","v":{...},"avisos":[...]}` a cada mudança e logo ao ligar.
`event: vivo` a cada 15 s. Se passar ~40 s sem nada, religue.
`event: trocada`: outra ligação do mesmo aparelho tomou o lugar desta. Feche (`close()`) e não religue
sozinho: ofereça "usar aqui".

### `v`, igual para todos

| Campo | Conteúdo |
|---|---|
| `codigo`, `voce` | código da sala; id de quem recebe (`'tv'` na TV) |
| `fase`, `faseId`, `restante` | fase, número dela e ms que faltam (`null` = sem prazo) |
| `cfg` | `{duracao, faixas, narradora?}` (ausente = ligada) |
| `temVoz`, `tvSom` | há áudios no servidor; `tvSom` só na TV |
| `tempo`, `voz` | na fase `dica`, o tempo sem a leitura; `voz` só na TV (ver Narradora) |
| `jogadores[]` | na ordem de chegada: `{id, nome, bicho, pos, erros, protegido, dobro, conectado, espera}`. `erros`: 0 ou 1 (no segundo volta 1 casa e zera) |
| `tabuleiro` | `{fim, saidas[], casas:{posição: surpresa}}`; só as casas já visíveis. `null` na sala |
| `temas[]` | só na fase `tema`: os nomes que passam na roleta |
| `carta` | `{tipo, faixa, total, k, vale, ultima, especial, dicas[]}`. `k`: quantas dicas já saíram; `dicas[]`: só essas; `ultima`: é a última chance; `especial`: `dobro`, `troca` ou `null` |
| `faltam[]`, `respondeu[]` | na fase `dica`: ids de quem falta e de quem já respondeu ou passou (sem dizer qual dos dois) |
| `acertaram[]` | quem já acertou esta carta |
| `desistiram[]`, `largada` | ids de quem desistiu da carta; `largada` (com a resposta) diz que todos desistiram |
| `portas` | só na fase `portas`: `{certos[], errados:[{id, texto}], passaram[], vale, cena:{erro, acerto}, acaba, chance}`. `cena` de 0 a 3, nunca igual à anterior |
| `resposta`, `pontos` | **só depois** de a carta acabar; `pontos`: `{id: casas}` |
| `pendencia` | `{tipo, quem, opcoes[]}` quando alguém precisa escolher (`trocar`, `carona`, `presente`) |
| `pausa` | `sozinho` ou `empatados` |
| `desempate` | `{empatados[]}` |
| `vencedores[]`, `cartas` | no pódio; quantas cartas já foram |
| `meu` | só para pessoas, na fase `dica`: `{joga, passou, texto}`. O palpite só volta para quem escreveu |

Nunca vai para ninguém antes da hora: a resposta, as formas aceitas, dica que ainda não saiu, palpite de
outra pessoa. Quando alguém acerta, a TV mostra quem foi, não o que escreveu.

### `avisos[]` (para som e animação)

`{tipo:'surpresa', surpresa, quem, casa}` · `{tipo:'alvo', acao, quem, alvo, sorteado}` ·
`{tipo:'protegido', quem}` · `{tipo:'nada', motivo}` (`troca_lider`, `ima_sem_alvo`, `tunel_sem_saida`) ·
`{tipo:'anda', causa, passos:[{id, de, ate}]}` (`causa`: `erros`, `pontos`, `trocar`, `carona`, `presente` ou o nome da surpresa)

Surpresas: `carona`, `mala`, `vento`, `ima`, `tunel`, `passaporte`, `dobro`, `presente`.

## Fases

| Fase | Prazo | Se vencer | Quem age | O que a TV mostra |
|---|---|---|---|---|
| `sala` | | | todos | código, QR, pessoas |
| `explica` | 10 s | sorteia a 1ª carta | TV ou pessoa (`pular`) | como se joga |
| `tema` | 5,5 s (8,5 s em carta especial ou final) | abre a 1ª dica | ninguém | roleta do tema |
| `dica` | 20 s depois da leitura (30 s sem narradora), mais 1,2 s de folga que não aparece em `restante` | quem não respondeu passou | todos | a dica, o relógio e quem falta |
| `portas` | 7 s, mais 0,25 s por erro | próxima dica, última chance ou resposta | ninguém | suspense, portas e palpites errados |
| `revelada` | 8 s | resolve as casas | ninguém | resposta e pontos, bichinhos andando |
| `alvo` | 12 s | o servidor escolhe | `pendencia.quem` | quem escolhe |
| `fim_carta` | 3,5 s, mais 4 s por surpresa e 2 s por escolha resolvida | próxima carta ou pódio | ninguém | tabuleiro |
| `pausada` | `empatados`: 120 s; `sozinho`: sem prazo | os empatados dividem a vitória | | aviso de espera |
| `podio` | | | TV ou pessoa | vencedores |

## A conta

- São 10 dicas por carta, da mais difícil para a mais fácil. A 1ª vale 10 casas e a 10ª, 1; quem acerta junto ganha igual.
- Todos responderam ou passaram: a dica fecha na hora. Se ninguém arriscou, não há portas.
- Alguém acertou e ainda há dica: os outros têm **uma** última dica, valendo metade (para cima).
- A cada 2 erros, volta 1 casa, contados de uma carta para outra; ninguém passa do começo.
- A cada 3 ou 4 cartas vem uma especial: `dobro` ou `troca` (esta só enquanto ninguém passou da metade).
- Empate na chegada: carta final só dos empatados, até 3 cartas; depois, vitória dividida.
- Escrita (`palpite.mjs`): vale sem acento, tudo junto, como se fala e com erro pequeno. Não vale nome pela
  metade nem outra palavra que existe (as do baralho, `palavras.mjs` e o campo `parecidas` da carta).
