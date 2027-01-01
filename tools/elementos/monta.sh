#!/bin/sh
# monta.sh <pasta assets/stickers/tabela> : desenha as 98 e grava em webp 640 px
set -e; D=$1; mkdir -p "$D"
ids=$(node -e "console.log(require('../../figurinhas_data.js').elementos.itens.map(i=>i.slug).join(' '))")
echo "$ids" | tr ' ' '\n' | xargs -n 12 | while read lote; do node gera.mjs $lote >/dev/null
../../venv/Scripts/python.exe - "$D" $lote <<'P'
import sys
from PIL import Image
a=Image.open('saida/folha.png').convert('RGB'); D=sys.argv[1]
for i,s in enumerate(sys.argv[2:]):
    x=20+(i%3)*980; y=20+(i//3)*660
    f=a.crop((x,y,x+960,y+640)); assert f.size==(960,640)
    f.resize((640,427),1).save(f'{D}/{s}.webp',quality=86,method=6)
P
done; ls "$D" | wc -l; du -sh "$D"
