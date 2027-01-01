#!/bin/sh
# Todos os testes ao mesmo tempo, cada arquivo num processo e as partidas ao acaso em quatro partes.
cd "$(dirname "$0")/../.." || exit 1
S=$(mktemp -d); falhou=0
roda() { n=$1; shift; node --test --test-force-exit --test-timeout=60000 "$@" > "$S/$n" 2>&1 || echo "$n" >> "$S/ruins"; }
for f in regras palpite servidor tv-antiga narradora; do roda $f adivinha/teste/$f.test.mjs & done
roda rede-partidas --test-name-pattern="partida inteira" adivinha/teste/rede.test.mjs &
roda rede-resto --test-skip-pattern="partida inteira" adivinha/teste/rede.test.mjs &
for d in 1 401 801 1201; do DE=$d roda acaso-$d adivinha/teste/acaso.test.mjs & done
wait
for a in "$S"/[a-z]*; do [ "$(basename "$a")" = ruins ] || echo "$(basename "$a"): $(grep -E '^ℹ (pass|fail|duration_ms)' "$a" | sed 's/ℹ //' | tr '\n' ' ')"; done
if [ -f "$S/ruins" ]; then falhou=1; for n in $(cat "$S/ruins"); do echo "== $n"; sed -n '/failing tests/,$p' "$S/$n" | grep -vE '^ +at |^ *$' | cut -c1-220 | head -40; done; fi
rm -rf "$S"; exit $falhou
