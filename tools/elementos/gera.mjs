// Figurinhas da Tabela periódica: cena do dia a dia em tons de uma cor só;
// a parte que TEM o elemento vem na cor real, com contorno branco e amarelo.
// sh tools/elementos/monta.sh <pasta> desenha as 98; node gera.mjs na ca : só algumas, em saida/
import './pecas.mjs'; import { createRequire } from 'node:module'; import fs from 'node:fs'; import path from 'node:path'; import { execFile } from 'node:child_process';
const AQUI = path.dirname(new URL(import.meta.url).pathname.slice(1)).replace(/%20/g, ' ');
const FONTES = 'file:///' + path.join(AQUI, '../../css/fontes/').replace(/\\/g, '/');
// [fundo, escuro, médio, claro, clarinho] por família
const P = {
  'metal-alcalino': ['#c8402f', '#8c2419', '#e0705f', '#f3a89c', '#ffdcd5'],
  'metal-alcalino-terroso': ['#d2691e', '#93430c', '#e89250', '#f7c193', '#ffe6d0'],
  'metal-de-transicao': ['#c48a0a', '#6e4700', '#dba93a', '#f0cf80', '#fff1c9'],
  'metal-pos-transicao': ['#5f9420', '#38600a', '#86b94a', '#b9dc88', '#e8f7cf'],
  'semimetal': ['#1f9151', '#0d5a2e', '#4cb67b', '#97dbb2', '#d9f6e4'],
  'nao-metal': ['#128577', '#07524a', '#3aa99b', '#8ad4ca', '#d3f5f0'],
  'halogenio': ['#0f86a6', '#07536a', '#3da9c6', '#8bd4e6', '#d6f4fc'],
  'gas-nobre': ['#3465c9', '#1b3c85', '#5f8be0', '#a3bff3', '#dde9ff'],
  'lantanideo': ['#6a48b8', '#432a80', '#8f72d2', '#bfaaec', '#e9e0ff'],
  'actinideo': ['#a33a97', '#6d1f64', '#c267b7', '#e3a4db', '#fbdff7'],
};
const estrela = (x, y, r) => `<path d="M${x} ${y - r}Q${x} ${y} ${x + r} ${y}Q${x} ${y} ${x} ${y + r}Q${x} ${y} ${x - r} ${y}Q${x} ${y} ${x} ${y - r}Z" fill="#fff"/>`;
const aqui = (s) => `<g filter="url(#aqui)">${s}</g>`;
const r = (x, y, w, h, c, rx = 0, e = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${c}" ${e}/>`;
const c = (x, y, q, f, e = '') => `<circle cx="${x}" cy="${y}" r="${q}" fill="${f}" ${e}/>`;
const p = (d, f, e = '') => `<path d="${d}" fill="${f}" ${e}/>`;
const l = (d, s, w, e = '') => `<path d="${d}" fill="none" stroke="${s}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" ${e}/>`;
const osso = (a, b, x, y, w = 17) => l(`M${a} ${b}L${x} ${y}`, '#fffdf4', w) + [[a, b], [x, y]].map(([i, j]) => c(i, j, w * .78, '#fffdf4')).join('');

const CENAS = {
  na: ['metal-alcalino', 11, 'Na', 'Sódio', 'No sal de cozinha', ([f, e, m, cl, cc]) => {
    const grao = [[512, 272], [474, 300], [536, 306], [500, 336], [450, 344], [566, 346], [524, 372], [478, 384], [620, 372], [576, 398], [668, 390]];
    return p('M430 400L456 530H704L730 400Z', cl) + p('M430 400L456 530H520L500 400Z', cc) + p('M540 400L548 530H612L620 400Z', cc) + p('M660 400L640 530H704L730 400Z', cc)
      + [[450, 320, -9], [500, 345, -3], [550, 318, 4], [600, 342, -2], [648, 322, 6], [694, 350, 10]].map(([x, y, a]) => `<g transform="rotate(${a} ${x} 420)">${r(x - 19, y, 38, 120, cc, 5)}${r(x + 6, y, 13, 120, cl, 4)}</g>`).join('')
      + p('M424 412Q580 470 736 412L704 530H456Z', e) + p('M470 445Q580 482 690 445L686 462Q580 498 474 462Z', m)
      + `<g transform="rotate(-118 660 190)">` + r(595, 120, 130, 205, cc, 22) + r(612, 138, 96, 170, cl, 14)
      + aqui(p('M612 190Q640 176 662 190T708 186V292Q708 308 692 308H628Q612 308 612 292Z', '#ffffff')) + p('M587 132Q587 62 660 62T733 132Z', e) + [630, 660, 690].map(x => c(x, 92, 6, cc)).join('') + '</g>'
      + aqui(grao.map(([x, y]) => `<rect x="${x - 5}" y="${y - 5}" width="10" height="10" rx="2" transform="rotate(${x % 50} ${x} ${y})" fill="#fff"/>`).join(''));
  }],
  ca: ['metal-alcalino-terroso', 20, 'Ca', 'Cálcio', 'Nos ossos e nos dentes', ([f, e, m, cl]) => {
    let costela = ''; for (let i = 0; i < 4; i++) { const y = 352 + i * 35, w = 66 - i * 5; costela += l(`M580 ${y}Q${580 - w} ${y - 18} ${580 - w} ${y + 20}M580 ${y}Q${580 + w} ${y - 18} ${580 + w} ${y + 20}`, '#fffdf4', 13); }
    return p('M470 560V400Q470 330 540 318H620Q690 330 690 400V560Z', e) + l('M505 362L400 430L345 320', e, 72) + l('M655 362L760 420L800 300', e, 72) + c(343, 288, 40, e) + c(803, 268, 40, e)
      + [[-26, -38], [0, -48], [26, -38]].map(([a, b]) => l(`M803 262L${803 + a} ${262 + b}`, e, 22)).join('') + p('M470 170Q470 60 580 60T690 170Q690 300 580 312Q470 300 470 170Z', e) + p('M462 160Q450 30 580 34Q710 30 698 160Q680 100 640 96Q600 120 540 100Q480 104 462 160Z', cl)
      + aqui(p('M494 180Q494 92 580 92T666 180Q666 222 640 234V268Q640 286 580 288Q520 286 520 268V234Q494 222 494 180Z', '#fffdf4') + l('M580 312V535', '#fffdf4', 20) + costela + osso(505, 356, 402, 424) + osso(398, 418, 350, 326) + l('M343 318L324 282M345 314L342 270M350 316L362 278', '#fffdf4', 9) + osso(655, 356, 758, 416) + osso(764, 408, 798, 308) + l('M803 284V222M792 284L778 232M814 284L828 232', '#fffdf4', 9))
      + c(546, 180, 22, e) + c(614, 180, 22, e) + c(552, 174, 7, '#fff') + c(620, 174, 7, '#fff') + p('M580 204L570 222H590Z', e) + l('M530 246Q580 272 630 246', e, 7) + [548, 564, 580, 596, 612].map(x => l(`M${x} 244V266`, e, 4)).join('');
  }],
  li: ['metal-alcalino', 3, 'Li', 'Lítio', 'Na bateria do celular', ([f, e, m, cl, cc]) =>
    `<g transform="rotate(14 580 300)">` + r(435, 40, 290, 500, e, 42) + r(450, 55, 260, 470, m, 30) + r(468, 74, 96, 96, e, 24) + c(498, 104, 19, cl) + c(534, 140, 19, cl) + c(498, 104, 8, e) + c(534, 140, 8, e)
    + r(584, 74, 108, 96, cl, 10) + [0, 1, 2, 3].map(i => l(`M600 ${92 + i * 20}H${676 - i * 12}`, f, 7)).join('') + r(468, 470, 224, 38, cl, 8) + [0, 1, 2, 3, 4, 5].map(i => c(490 + i * 36, 489, 7, f)).join('')
    + aqui(r(482, 196, 196, 252, '#3ccf7a', 18) + r(545, 180, 70, 24, '#2a9c59', 6) + r(482, 196, 46, 252, '#6fe6a0', 18)) + p('M600 232L530 335H575L556 415L634 305H586Z', '#fff') + '</g>' + l('M800 130Q845 190 838 270M845 95Q905 185 893 300', cl, 12)],
  cu: ['metal-de-transicao', 29, 'Cu', 'Cobre', 'Dentro dos fios de luz', ([f, e, m, cl, cc]) => {
    let fios = ''; for (let i = 0; i < 6; i++) fios += l(`M505 ${352 + i * 12}C580 ${322 + i * 12} 610 ${392 + i * 8} 690 ${345 + i * 12}`, i % 2 ? '#e8783a' : '#ffab73', 12);
    return r(285, 265, 120, 215, cc, 18) + r(302, 282, 86, 181, cl, 12) + c(345, 340, 12, e) + c(345, 400, 12, e)
      + r(372, 330, 84, 102, e, 16) + l('M455 381H515', e, 76) + l('M455 366H500', m, 12) + aqui(fios.replace(/690 (\d+)/g, '672 $1'))
      + l('M690 375C800 375 800 470 720 490S560 520 660 535', 'none', 0) + l('M685 375C770 372 790 330 780 262', e, 76) + l('M690 350C740 345 758 318 752 275', m, 12)
      + r(722, 210, 116, 72, cl, 12) + [0, 1, 2].map(i => l(`M722 ${226 + i * 20}H838`, m, 6)).join('')
      + p('M780 22Q880 24 880 120Q880 165 838 210H722Q680 165 680 120Q680 24 780 22Z', cc) + l('M745 208L735 130L765 155L780 125L795 155L825 130L815 208', f, 8) + l('M640 60L610 42M632 130H596M920 60L945 42M928 130H950', cc, 12);
  }],
  nd: ['lantanideo', 60, 'Nd', 'Neodímio', 'No ímã do fone de ouvido', ([f, e, m, cl, cc]) =>
    l('M400 330Q400 70 580 70T760 330', e, 46) + l('M414 300Q420 92 580 90', m, 12)
    + `<g transform="rotate(8 400 390)">` + r(338, 285, 120, 210, cl, 54) + r(338, 285, 62, 210, cc, 31) + r(430, 275, 54, 230, e, 26) + '</g>'
    + p('M690 290H790Q850 300 850 390T790 492H690Z', cl) + `<ellipse cx="690" cy="390" rx="72" ry="118" fill="${e}"/><ellipse cx="690" cy="390" rx="56" ry="96" fill="${m}"/><ellipse cx="690" cy="390" rx="44" ry="78" fill="${cc}"/>`
    + aqui(`<ellipse cx="702" cy="390" rx="31" ry="52" fill="#8d99ad"/><ellipse cx="690" cy="390" rx="31" ry="52" fill="#e4ebf5"/><ellipse cx="690" cy="390" rx="13" ry="24" fill="#aab6c8"/>`)
    + l('M600 335Q570 390 600 445M560 312Q515 390 560 468', cc, 13) + [[545, 210], [610, 235]].map(([x, y]) => `<ellipse cx="${x}" cy="${y}" rx="19" ry="14" fill="${cc}"/>`).join('') + l('M562 210V150L627 172V235', cc, 9)],
  tc: ['metal-de-transicao', 43, 'Tc', 'Tecnécio', 'No exame que vê por dentro', ([f, e, m, cl, cc]) => {
    const pt = [[524, 372], [486, 383], [612, 388], [690, 392], [452, 360]];
    return p('M640 50Q890 60 890 300T700 540H560Q740 480 740 300T640 50Z', m) + `<ellipse cx="640" cy="300" rx="185" ry="250" fill="${cc}"/><ellipse cx="640" cy="300" rx="128" ry="188" fill="${e}"/>` + [[640, 78], [800, 200], [800, 400], [486, 190]].map(([x, y]) => c(x, y, 9, f)).join('')
      + r(290, 430, 530, 34, cl, 14) + r(350, 464, 40, 78, m) + r(300, 530, 140, 20, m, 8)
      + p('M455 335Q520 318 600 340L800 372Q822 400 800 424H455Z', cl) + c(398, 372, 52, cl) + p('M348 372Q340 312 398 312Q440 312 448 345Q410 340 392 356Q380 350 348 372Z', m) + c(414, 372, 5, e) + l('M402 398Q414 404 424 396', e, 5) + r(336, 412, 110, 20, cc, 10)
      + aqui(p('M524 408C486 384 492 350 511 350C521 350 524 360 524 364C524 360 528 350 539 350C560 350 562 384 524 408Z', '#39e07a')) + aqui(c(640, 392, 9, '#39e07a') + c(715, 398, 9, '#39e07a'))
      + l('M590 290Q560 255 520 262M640 250Q588 196 510 210', '#39e07a', 9, 'stroke-dasharray="2 20"');
  }],
  pu: ['actinideo', 94, 'Pu', 'Plutônio', 'Na pilha da nave espacial', ([f, e, m, cl, cc]) =>
    [[300, 90, 14], [380, 200, 9], [870, 470, 14], [520, 70, 9], [905, 250, 10], [330, 470, 10], [610, 520, 8]].map(a => estrela(...a)).join('') + c(835, 110, 62, m) + p('M775 125Q835 150 893 90Q900 130 870 158Q810 175 775 125Z', e) + `<ellipse cx="835" cy="110" rx="112" ry="22" fill="none" stroke="${cl}" stroke-width="13" transform="rotate(-20 835 110)" stroke-dasharray="230 130" stroke-dashoffset="-170"/>`
    + `<g transform="translate(20 -32) rotate(-14 580 300)">` + l('M600 330L820 400', cl, 14) + l('M560 330L410 455', cl, 10) + l('M600 350L655 500', cl, 8) + r(785, 378, 70, 56, cl, 8)
    + p('M510 290H650L630 368H530Z', e) + [528, 560, 592].map(x => r(x, 306, 22, 40, m, 3)).join('') + p('M400 150Q580 340 760 150Q700 290 580 292T400 150Z', cl) + `<ellipse cx="580" cy="150" rx="180" ry="42" fill="${cc}"/><ellipse cx="580" cy="156" rx="140" ry="27" fill="${cl}"/>` + l('M520 165L580 88L640 165', e, 8) + c(580, 86, 14, e)
    + aqui(`<g transform="rotate(50 440 430)">` + [0, 1, 2].map(i => r(408 + i * 52, 398, 44, 64, '#ff8a2a', 6) + r(408 + i * 52, 398, 14, 64, '#ffc38a', 6) + r(402 + i * 52, 412, 56, 7, '#c9530a') + r(402 + i * 52, 440, 56, 7, '#c9530a')).join('') + '</g>') + '</g>'],
  fr: ['metal-alcalino', 87, 'Fr', 'Frâncio', 'Raríssimo: some em minutos!', ([f, e, m, cl, cc]) =>
    r(440, 48, 280, 40, e, 14) + r(440, 500, 280, 40, e, 14) + r(458, 84, 20, 420, m) + r(682, 84, 20, 420, m)
    + p('M490 88H670V150Q670 240 598 294Q670 348 670 438V500H490V438Q490 348 562 294Q490 240 490 150Z', cc) + p('M506 88H530V160Q530 230 575 285Q506 235 506 150Z', '#fff')
    + aqui(c(560, 182, 25, '#8fd8ff') + c(604, 198, 25, '#4db8f5') + c(578, 232, 23, '#8fd8ff')) + aqui(c(580, 322, 15, '#4db8f5'))
    + [[545, 455, 24, 1], [612, 448, 24, .8], [580, 405, 21, .6]].map(([x, y, q, o]) => `<circle cx="${x}" cy="${y}" r="${q}" fill="none" stroke="${f}" stroke-width="6" stroke-dasharray="9 10" opacity="${o}"/>`).join('')
    + l('M770 250Q810 220 800 180M790 330Q850 330 870 285M765 400Q800 440 850 420', cl, 11, 'stroke-dasharray="2 22"') + [[835, 150, 16], [890, 245, 12], [330, 210, 14], [375, 430, 11]].map(a => estrela(...a)).join('')],
};
// as outras cenas ficam em cenas1.mjs... ; número, sigla e nome vêm dos dados do jogo
const FIG = createRequire(import.meta.url)('../../figurinhas_data.js').elementos.itens;
for (const n of [1, 2, 3, 4]) { const a = path.join(AQUI, `cenas${n}.mjs`); if (!fs.existsSync(a)) continue; const m = (await import('file:///' + a)).default; for (const [id, [frase, cena]] of Object.entries(m)) { const d = FIG.find(i => i.slug === id); if (!d) throw new Error('sem dado: ' + id); CENAS[id] = [d.cat, d.z, d.simbolo, d.n, frase, cena]; } }
function svg(id) {
  const [cat, z, s, nome, frase, cena] = CENAS[id], t = P[cat], [f, e, m, cl, cc] = t;
  let raios = ''; for (let i = 0; i < 16; i++) { const a = i * Math.PI / 8, b = a + Math.PI / 16; raios += `M590 300L${590 + 900 * Math.cos(a)} ${300 + 900 * Math.sin(a)}L${590 + 900 * Math.cos(b)} ${300 + 900 * Math.sin(b)}Z`; }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 640" width="960" height="640" style="display:block">
<defs><filter id="aqui" filterUnits="userSpaceOnUse" x="-500" y="-500" width="1960" height="1640"><feGaussianBlur in="SourceAlpha" stdDeviation="4"/><feComponentTransfer result="a"><feFuncA type="linear" slope="22" intercept="-1.6"/></feComponentTransfer><feGaussianBlur in="SourceAlpha" stdDeviation="8"/><feComponentTransfer result="b"><feFuncA type="linear" slope="24" intercept="-1.1"/></feComponentTransfer><feFlood flood-color="#fff"/><feComposite in2="a" operator="in" result="B"/><feFlood flood-color="#ffd52e"/><feComposite in2="b" operator="in" result="A"/><feGaussianBlur in="A" stdDeviation="9" result="G"/><feMerge><feMergeNode in="G"/><feMergeNode in="A"/><feMergeNode in="B"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>
${r(0, 0, 960, 640, f)}<path d="${raios}" fill="${m}" opacity=".22"/>${c(590, 300, 262, m, 'opacity=".38"')}
${cena(t)}
<g transform="rotate(-4 130 150)">${r(36, 46, 200, 228, e, 20)}${r(28, 36, 200, 228, '#fff8e7', 20)}<text x="48" y="82" font-family="'Baloo 2'" font-weight="800" font-size="36" fill="${e}">${z}</text><text x="128" y="184" text-anchor="middle" font-family="Lilita One" font-size="118" fill="${e}">${s}</text><text x="128" y="238" text-anchor="middle" font-family="'Baloo 2'" font-weight="800" font-size="${nome.length > 11 ? 26 : nome.length > 9 ? 29 : nome.length > 7 ? 33 : 38}" fill="#1d1a2b">${nome}</text></g>
${r(0, 556, 960, 84, e)}${r(0, 556, 960, 7, '#ffd52e')}<text x="480" y="617" text-anchor="middle" font-family="Lilita One" font-size="${frase.length > 29 ? 44 : 50}" fill="#fff8e7">${frase}</text></svg>`;
}
const ids = process.argv.slice(2).length ? process.argv.slice(2).filter(i => CENAS[i]) : Object.keys(CENAS);
const saida = path.join(AQUI, 'saida'); fs.mkdirSync(saida, { recursive: true });
const css = `<meta charset=utf-8><style>@font-face{font-family:'Baloo 2';font-weight:600 800;src:url(${FONTES}baloo2.woff2)}@font-face{font-family:'Lilita One';src:url(${FONTES}lilita.woff2)}body{margin:0;background:#16233b}</style>`;
const foto = (nome, html, w, h) => new Promise((ok, no) => { const a = path.join(saida, nome + '.html'); fs.writeFileSync(a, css + html);
  execFile('C:/Program Files/Google/Chrome/Application/chrome.exe', ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--allow-file-access-from-files', `--user-data-dir=${path.join(process.env.TEMP, 'kp-ele-' + nome)}`, '--virtual-time-budget=3000', `--window-size=${w},${h}`, `--screenshot=${path.join(saida, nome + '.png')}`, 'file:///' + a.replace(/\\/g, '/')], (e) => { fs.rmSync(a, { force: true }); e ? no(e) : ok(); }); });
// ids de filtro são iguais em todas: cada svg é desenhado uma vez, folha em 2 colunas
await foto('folha', `<div style="display:grid;grid-template-columns:960px 960px 960px;gap:20px;padding:20px">${ids.map(svg).join('')}</div>`, 2940, 20 + 660 * Math.ceil(ids.length / 3));
await foto('mini', `<div style="display:flex;flex-wrap:wrap;gap:10px;padding:10px">${ids.map(i => `<div style="width:92px;height:61px;border-radius:10px;overflow:hidden">${svg(i).replace('width="960" height="640"', 'width="92" height="61"')}</div>`).join('')}</div>`, 430, 160);
console.log('ok', ids.length);
