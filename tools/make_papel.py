"""Textura de papel da sala da TV (repete sem emenda). Uso: python tools/make_papel.py"""
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
N = 384; r = np.random.default_rng(7)
def suave(s):  # ruído que emenda nas bordas
    f = np.fft.fftfreq(N); g = np.exp(-(f[:, None]**2 + f[None]**2) * (s * 6.283)**2 / 2)
    x = np.fft.ifft2(np.fft.fft2(r.normal(size=(N, N))) * g).real; return x / x.std()
h = .55 * suave(.6) + .45 * suave(1.6)
luz = np.roll(h, (1, 1), (0, 1)) - h
fib = Image.new('L', (N * 3, N * 3)); d = ImageDraw.Draw(fib)
for _ in range(70):  # fibras
    x, y = r.uniform(0, N, 2); a = r.uniform(0, 6.28); c = r.uniform(-.25, .25); pts = []
    for k in range(9): pts.append((x, y)); x += np.cos(a) * 2.4; y += np.sin(a) * 2.4; a += c
    for i in range(3):
        for j in range(3): d.line([(p + i * N, q + j * N) for p, q in pts], fill=150, width=1)
fib = np.asarray(fib.filter(ImageFilter.GaussianBlur(.5)).crop((N, N, 2 * N, 2 * N))) / 255
v = luz * 15 + fib * 34
rgba = np.zeros((N, N, 4), np.uint8); rgba[..., :3] = np.where(v[..., None] > 0, 255, 20); rgba[..., 3] = np.clip(np.abs(v), 0, 60)
Image.fromarray(rgba).quantize(64, method=Image.Quantize.FASTOCTREE).save('assets/papel/grao.png', optimize=True)
