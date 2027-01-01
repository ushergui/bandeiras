# Publicar na VPS (Docker + Caddy)

Pré-requisitos: registro DNS **A** `<subdominio>.destravai.tec.br` apontando para a VPS.
Não altere os outros containers, a rede `proxy` nem os blocos já existentes do Caddyfile.

## Primeira vez

1. `sudo mkdir -p /srv/bandeiras && sudo chown $USER /srv/bandeiras`
2. `git clone --depth 1 --branch reforma-pwa-2026 https://github.com/ushergui/bandeiras.git /srv/bandeiras`
3. `cp /srv/bandeiras/deploy/env.exemplo /srv/bandeiras/deploy/.env` e preencher a chave com `nano`.
   Depois: `chmod 600 /srv/bandeiras/deploy/.env`
4. `cd /srv/bandeiras/deploy && sudo docker compose up -d`
5. Conferir: `sudo docker compose config --quiet` sem erro (sempre com `--quiet`: sem ele o comando mostra a chave secreta na tela) e `sudo docker logs bandeiras-web` mostrando "Detetive Global na porta 3000"
6. Conferir que o Caddy alcança o jogo: `sudo docker exec caddy wget -qO- http://bandeiras-web:3000 | head -5`
7. Conferir que o DNS já aponta para a VPS: `getent hosts <subdominio>.destravai.tec.br`
8. Descobrir onde o Caddyfile fica dentro do container:
   `sudo docker inspect caddy --format "{{range .Mounts}}{{.Source}} -> {{.Destination}}{{println}}{{end}}"`
9. `cp /srv/proxy/Caddyfile /srv/proxy/Caddyfile.bak-bandeiras`
10. Acrescentar **no fim** do `/srv/proxy/Caddyfile`:

    ```
    <subdominio>.destravai.tec.br {
        encode zstd gzip
        reverse_proxy bandeiras-web:3000
    }
    ```

11. Validar (ajuste o caminho se o passo 8 mostrar outro):
    `sudo docker exec caddy caddy validate --config /etc/caddy/Caddyfile`
12. Só se validar: `sudo docker exec caddy caddy reload --config /etc/caddy/Caddyfile`

## Atualizar

Código do jogo: `cd /srv/bandeiras && git pull && cd deploy && sudo docker compose restart`

Se mudar o `.env` ou o `docker-compose.yml`: `sudo docker compose up -d --force-recreate`

## Adivinha Aí!

O jogo novo fica em `/adivinha` (celular) e `/adivinha/tv` (TV), no mesmo container. Precisa de duas
pastas ao lado do `docker-compose.yml`, fora do git. Sem elas (ou sem o baralho) o jogo de bandeiras
funciona normalmente e o `/adivinha` mostra um aviso.

Antes de subir o container pela primeira vez com esta versão:

1. `cd /srv/bandeiras/deploy && mkdir -p dados baralho`
2. O container roda como o usuário `node` (uid 1000) e precisa gravar o banco:
   `sudo chown 1000:1000 dados && sudo chmod 700 dados`
3. Envie o baralho do computador (o arquivo nunca entra no git):
   `scp cartas.json <usuario>@<servidor>:/srv/bandeiras/deploy/baralho/cartas.json`
4. No servidor: `chmod 644 /srv/bandeiras/deploy/baralho/cartas.json`
5. `sudo docker compose up -d --force-recreate`
6. Conferir: `sudo docker exec bandeiras-web wget -qO- http://localhost:3000/adivinha/api/saude`
   (deve mostrar `{"ok":true,"cartas":N}`). Se der erro, `sudo docker logs bandeiras-web` diz o motivo.

Trocar o baralho: repita o passo 3 e `sudo docker compose restart`.

O Caddy não precisa mudar: ele já entrega `text/event-stream` sem segurar nada. Para um subdomínio
próprio, acrescente um bloco igual ao do jogo, apontando para `bandeiras-web:3000`, e preencha
`ADIVINHA_HOST` no `.env`.

Cópia do banco: pare o container (`sudo docker compose stop`), copie a pasta `dados` inteira e suba de novo.
