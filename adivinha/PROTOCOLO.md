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

Com a variável `ADIVINHA_HOST` (opcional), o endereço `/` desse nome de host vira `/adivinha`
e `/tv` vira `/adivinha/tv`. A API continua em `/adivinha/api/`.

Sem baralho, pasta de dados ou banco: telas e API respondem **503** (`{erro:'indisponivel', motivo}`)
e o jogo de bandeiras segue normal.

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
| `nao_leio` | pessoa | qualquer | `valor` | não entra no rodízio de leitura |
| `sair` | pessoa | qualquer | | sai; o segredo deixa de valer |
| `config` | TV ou pessoa | `sala` | `duracao?` (`rapida`, `normal`, `longa`), `faixas?` (`ate7`, `8a10`, `11a15`, `16mais`) | ajusta a partida |
| `comecar` | TV ou pessoa | `sala` | | precisa de 2 pessoas e de alguém que leia |
| `sala_de_novo` | TV ou pessoa | `podio` | | volta à sala com as mesmas pessoas |
| `pular` | TV ou pessoa | `explica` | `fase` | pula a explicação |
| `escolher` | pessoa da vez | `escolha` | `numero` (1 a `carta.total`), `fase` | escolhe o número |
| `abrir` | quem lê | `leitura` | `fase` | mostra na TV e começa a contagem |
| `acertou` | quem lê | `contagem`, `tolerancia`, `ficha`, `ficha_tolerancia`, `julgar` | `fase` | vai para `confirmando` |
| `errou` | quem lê | as mesmas | `fase` | perde o palpite (ou só a ficha) |
| `confirmar` | quem lê | `confirmando` | `fase` | confirma sem esperar 3 s |
| `desfazer` | quem lê | `confirmando`, `escolha`, `leitura`, `contagem`, `tolerancia`, `ficha`, `ficha_tolerancia` | `fase` | ver abaixo |
| `alvo` | `pendencia.quem` | `alvo` | `alvo` (id), `fase` | escolhe a pessoa |
| `rolar` | `pendencia.quem` | `dado` | `fase` | rola o dado |
| `ficha` | quem tem `podeFicha` | `escolha`, `contagem` | `fase` | pausa a contagem e dá 10 s |

Erros: `atrasado`, `fase`, `nao_e_voce`, `numero`, `alvo`, `ficha`, `nada_para_desfazer`,
`precisa_de_duas_pessoas`, `ninguem_quer_ler`, `fora_da_sala`, `fora_do_podio`, `sala_cheia`,
`nome`, `sala` (404: código ou segredo), `pedido` (400), `grande` (413), `devagar` (429),
`muitas_salas`.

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
| `cfg` | `{duracao, faixas}` |
| `jogadores[]` | na ordem de chegada: `{id, nome, bicho, pos, fichas, protegido, dobro, naoLe, conectado, espera}`. A ordem de jogar é outra, embaralhada a cada partida |
| `leitor`, `vez`, `respondendo` | ids. `respondendo` é quem usou a ficha, ou a própria vez |
| `tabuleiro` | `{fim, saidas[], casas:{posição: surpresa}}`; só as casas já visíveis. `null` na sala |
| `carta` | `{tipo, faixa, total, abertas[], escolhido, vale}`. `vale`: casas que anda quem acertar agora, `max(5, 21 - abertos)` (`null` antes da 1ª dica, depois de revelada e na carta final sem pontos). `abertas[]`: `{n, tipo:'dica', texto}` ou `{n, tipo:'evento', evento}` |
| `pendencia` | `{tipo, quem, opcoes[]}` quando alguém precisa escolher alvo ou rolar o dado |
| `confirma` | `{quem, veredito}` (`acertou` ou `ninguem`) |
| `resposta`, `resultado` | **só depois** de confirmado: `resultado = {acertou, pontos, leitor, pontosLeitor, abertos}` |
| `descartada` | a carta foi descartada sem mostrar a resposta |
| `pausa` | `sozinho`, `leitor`, `volta` ou `empatados` |
| `desempate` | `{empatados[], pontua}` |
| `vencedores[]`, `cartas` | no pódio; quantas cartas já foram |
| `podeFicha` | só para pessoas: mostrar o botão da ficha |
| `faltam` | só para pessoas: quantas vezes até a sua (`null` para quem está na vez, lê ou espera) |

### `v.secreto`, só para quem lê

`{resposta, aceitas[], lendo?, avisoEm?, podeDesfazer}`. `lendo` é o item escolhido, a ler em voz
alta antes de tocar em **Abrir na TV** (dica ou evento). `avisoEm`: ms até o aviso "vai abrir
sozinho" (faltando 15 s). Esconda `resposta` atrás de "segure para ver".

Nunca vai para ninguém: a ordem dos itens, o texto de dica fechada (fora `lendo`, só para quem lê).

### `avisos[]` (para som e animação)

`{tipo:'evento', evento, quem}` · `{tipo:'surpresa', surpresa, quem, casa}` ·
`{tipo:'alvo', acao, quem, alvo, sorteado}` · `{tipo:'dado', quem, valor}` ·
`{tipo:'protegido', quem}` · `{tipo:'ficha', quem}` · `{tipo:'alarme'}` ·
`{tipo:'carta_descartada'}` · `{tipo:'nada', motivo}` (`troca_mesma_casa`, `ima_sem_alvo`, `tunel_sem_saida`, `sem_dica`) ·
`{tipo:'anda', causa, passos:[{id, de, ate}]}` (quem andou, na ordem; `causa`: `pontos`, `avancar`, `voltar`,
`trocar`, `carona`, `presente`, `dado` ou o nome da surpresa)

Eventos: `trocar`, `voltar`, `avancar`, `perder`, `palpite`.
Surpresas: `palpite`, `carona`, `mala`, `vento`, `ima`, `tunel`, `passaporte`, `dado`, `dobro`, `presente`.

## Fases

| Fase | Prazo | Se vencer | Quem age | O que a TV mostra |
|---|---|---|---|---|
| `sala` | | | todos | código, QR, pessoas |
| `explica` | 10 s | sorteia a 1ª carta | TV ou pessoa (`pular`) | como se joga |
| `escolha` | 10 s | sorteia o número | pessoa da vez | dicas abertas |
| `leitura` | 45 s (aviso faltando 15) | abre sozinho | quem lê | número escolhido |
| `contagem` | 10 s | `tolerancia` + aviso `alarme` | quem lê | contagem, tique nos últimos segundos |
| `tolerancia` | 2 s | passa a vez | quem lê | alarme |
| `ficha` | 10 s | `ficha_tolerancia` | quem lê | quem pediu |
| `ficha_tolerancia` | 2 s | errou a ficha | quem lê | alarme |
| `confirmando` | 5 s no acerto, 3 s em "ninguém" | confirma | quem lê (confirmar/desfazer) | "confirmando…" |
| `julgar` | 10 s | errou | quem lê | depois de desfazer |
| `alvo` | 10 s | sorteia | `pendencia.quem` | quem escolhe |
| `dado` | 10 s | rola sozinho | `pendencia.quem` | dado |
| `revelada` | 8 s | resolve as casas | ninguém | resposta e pontos, bichinhos andando |
| `fim_carta` | 6 s, mais 4 s por surpresa e 1,5 s por escolha resolvida | próxima carta ou pódio | ninguém | tabuleiro |
| `pausada` | `leitor`/`volta`: 20 s; `empatados`: 120 s; `sozinho`: sem prazo | `leitor`: descarta a carta; `empatados`: dividem a vitória | | aviso de espera |
| `podio` | | | TV ou pessoa | vencedores |

Quem acerta anda `max(5, 21 - n)` e quem lê, `min(10, n)`, com `n` números abertos; sem acerto, quem
lê anda 5. A vez continua de onde parou entre uma carta e outra.

Os tempos e valores ficam em `VALORES`, no começo de `servidor/regras.mjs`; as casas por duração e
número de pessoas, em `CASAS`.

## Carta de desempate

Quando duas ou mais pessoas passam da chegada empatadas na maior casa, `v.desempate` aparece.

- A carta tem **só as 15 dicas** (`carta.total = 15`): sem eventos, fichas, casas de surpresa nem dica em dobro.
- **Há alguém de fora do empate ligado** (`pontua: false`): essa pessoa lê, ninguém ganha pontos, só os
  empatados palpitam e o primeiro que acertar vence. Sem acerto, vem outra carta; depois de 3 cartas
  sem acerto, a vitória é dividida.
- **Todos estão empatados**, inclusive com 2 pessoas (`pontua: true`): um sorteado lê e valem os pontos
  normais. Sem acerto, ninguém anda, vem outra carta com outra pessoa lendo; depois de 3, a vitória
  é dividida.
- Carta descartada (quem lê caiu) não conta para as 3.
- Nenhum empatado ligado: `pausada` com `pausa: 'empatados'`, sem gastar cartas; se ninguém voltar
  em 120 s, dividem a vitória.
- Empatados que saem da sala: vence quem sobrou deles ou, se saíram todos, quem estiver mais longe.

## Comportamentos que a tela precisa saber

- **Desfazer.** Em `confirmando`, volta para a contagem (ou a ficha) com o tempo que faltava; se o
  tempo já tinha acabado, vai para `julgar`. Depois de um `errou` ou de tempo esgotado, vale até o
  próximo número abrir e leva a `julgar`; uma ficha usada no meio tempo é devolvida. Mostre o botão
  quando `secreto.podeDesfazer`.
- **Acertou já dito** vale, mesmo que alguém saia durante a confirmação.
- **Último número.** Um `errou` com os 20 abertos passa por `confirmando` (veredito `ninguem`),
  porque a resposta vai aparecer.
- **Quedas.** Uma desconexão só vale depois de 4 s. Pessoa da vez: passa a vez (se o número já
  estava sendo lido, ele abre e vale; se pedir escolha, o servidor sorteia). Quem escolhia alvo
  ou rolava: o servidor sorteia. Quem lê: `pausada` por 20 s e depois a carta é descartada. Menos de
  duas pessoas: `pausada` sem prazo. Depois de reiniciar o servidor: espera até 20 s por quem estava
  jogando.
- **Ligação repetida.** Uma ligação nova do mesmo celular encerra a antiga. Se o SSE fechar e a
  sala não existir mais (404), volte à tela de entrada.
- **Quem estava desligado** ao começar fica em `espera` até religar, e não conta como último. Sobrando
  menos de duas pessoas, quem esperava entra na hora.
- **Salas paradas** (sem ninguém ligado por 3 h) são apagadas.
