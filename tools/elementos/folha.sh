#!/bin/sh
# folha.sh nome id id id... : folha reduzida para conferir
n=$1; shift; node gera.mjs "$@" && ../../venv/Scripts/python.exe -c "
from PIL import Image
a=Image.open('saida/folha.png').convert('RGB'); a.resize((a.width*6//10,a.height*6//10),1).save('saida/$n.png')"
