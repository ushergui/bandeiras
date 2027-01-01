// peças de desenho usadas pelas cenas. t = [fundo, escuro, médio, claro, clarinho]
export const r = (x, y, w, h, c, rx = 0, e = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${c}" ${e}/>`;
export const c = (x, y, q, f, e = '') => `<circle cx="${x}" cy="${y}" r="${q}" fill="${f}" ${e}/>`;
export const el = (x, y, a, b, f, e = '') => `<ellipse cx="${x}" cy="${y}" rx="${a}" ry="${b}" fill="${f}" ${e}/>`;
export const p = (d, f, e = '') => `<path d="${d}" fill="${f}" ${e}/>`;
export const l = (d, s, w, e = '') => `<path d="${d}" fill="none" stroke="${s}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" ${e}/>`;
export const g = (tr, s) => `<g transform="${tr}">${s}</g>`;
export const aqui = (s) => `<g filter="url(#aqui)">${s}</g>`;
export const tx = (x, y, s, q, f, fam = 'Lilita One') => `<text x="${x}" y="${y}" text-anchor="middle" font-family="${fam}" font-size="${q}" fill="${f}">${s}</text>`;
export const estrela = (x, y, q, f = '#fff') => `<path d="M${x} ${y - q}Q${x} ${y} ${x + q} ${y}Q${x} ${y} ${x} ${y + q}Q${x} ${y} ${x - q} ${y}Q${x} ${y} ${x} ${y - q}Z" fill="${f}"/>`;
export const osso = (a, b, x, y, w = 17) => l(`M${a} ${b}L${x} ${y}`, '#fffdf4', w) + [[a, b], [x, y]].map(([i, j]) => c(i, j, w * .78, '#fffdf4')).join('');
export const vez = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join('');
export const chama = (x, y, s, a = '#ff7a2e', b = '#ffd23f') => g(`translate(${x} ${y}) scale(${s})`, p('M2 -60C10 -36 38 -22 36 12C34 36 18 50 0 50C-20 50 -36 36 -36 12C-36 -6 -24 -14 -20 -28C-12 -24 -8 -18 -7 -10C2 -24 6 -42 2 -60Z', a) + p('M0 -8C6 6 18 10 17 26C16 40 8 46 0 46C-10 46 -18 38 -18 26C-18 16 -10 10 -8 4C-2 10 2 2 0 -8Z', b));
// busto de criança, para mostrar algo dentro do corpo
export const pessoa = ([f, e, m, cl]) => p('M420 560V430Q430 340 530 322H630Q730 340 740 430V560Z', e) + r(545, 260, 70, 80, e) + p('M475 165Q475 50 580 50T685 165Q685 280 580 292Q475 280 475 165Z', e)
  + p('M466 158Q452 24 580 26Q710 24 694 158Q676 96 636 92Q600 114 540 94Q484 100 466 158Z', cl) + c(546, 180, 9, cl) + c(614, 180, 9, cl) + l('M552 226Q580 250 608 226', cl, 7);
// carro de lado; centro em 590, rodas em y=440
export const carro = ([f, e, m, cl, cc]) => p('M300 420V350Q306 312 360 304L430 220Q446 200 480 200H650Q684 200 706 222L772 300Q870 312 880 356V420Z', cl) + p('M392 302L448 236Q456 226 474 226H552V302Z', e) + p('M574 226H648Q668 226 682 242L732 302H574Z', e)
  + r(290, 396, 600, 34, m, 14) + [[420, 440], [760, 440]].map(([x, y]) => c(x, y, 58, e) + c(x, y, 30, cc) + c(x, y, 10, e)).join('') + r(520, 320, 40, 10, m, 5);
export const lampada = ([f, e, m, cl, cc], vidro = cc) => p('M590 50Q720 52 720 185Q720 250 660 320Q650 334 650 356H530Q530 334 520 320Q460 250 460 185Q460 52 590 50Z', vidro) + r(532, 362, 116, 96, cl, 12) + vez(3, i => l(`M532 ${384 + i * 26}H648`, m, 8)) + p('M556 462H624L606 490H574Z', e);
export const mostrador = (x, y, q, t, h = [-50, 60]) => c(x, y, q, t[1]) + c(x, y, q * .84, t[4]) + vez(12, i => { const a = i * Math.PI / 6; return l(`M${x + q * .7 * Math.sin(a)} ${y - q * .7 * Math.cos(a)}L${x + q * .77 * Math.sin(a)} ${y - q * .77 * Math.cos(a)}`, t[1], i % 3 ? 5 : 10); }) + h.map((a, i) => { const b = a * Math.PI / 180, w = q * (i ? .6 : .42); return l(`M${x} ${y}L${x + w * Math.sin(b)} ${y - w * Math.cos(b)}`, t[1], i ? 9 : 14); }).join('') + c(x, y, q * .08, t[1]);
// mão aberta, palma para cima
export const mao = (cor, sombra) => p('M300 400C380 380 430 372 500 384C560 350 640 352 660 372C720 360 800 330 840 322C872 318 880 346 852 362L720 430C670 470 600 492 520 490C440 488 380 480 300 490Z', cor) + l('M660 372C640 392 600 404 560 406M730 420L850 372', sombra, 7);
