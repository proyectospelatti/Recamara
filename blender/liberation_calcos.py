# Lámina de calcos del modo Liberation: mapas, carteles, redes, esténciles y banderas, todo dibujado acá.
#   python blender/liberation_calcos.py     escribe src/liberation/calcos.webp
# CELDAS: nombre -> (columna, fila, ancho, alto) en casilleros de 64 px de una lámina de 1024.
import os, math
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter
CELDAS = dict(
    mapa=(0, 0, 4, 4), red=(4, 0, 4, 4), camo=(8, 0, 4, 4), pesca=(12, 0, 4, 4),
    bandera_us=(0, 4, 4, 2), bandera_ru=(4, 4, 3, 2), contenedor=(7, 4, 3, 2), sum_us=(10, 4, 3, 2), sum_ru=(13, 4, 3, 2),
    rayas=(0, 6, 2, 1), rayas_rojas=(0, 7, 2, 1), radio=(2, 6, 3, 2), pantalla=(5, 6, 2, 2), pare=(7, 6, 2, 2), calle1=(9, 6, 4, 1), calle2=(9, 7, 4, 1),
    patente=(13, 6, 2, 1), visor=(13, 7, 2, 1), inflamable=(15, 6, 1, 1), peligro=(15, 7, 1, 1),
    diarios=(0, 8, 4, 2), afiche=(4, 8, 2, 2), destino=(6, 8, 4, 1), kiosco=(6, 9, 4, 1), combustible=(10, 8, 4, 1), bano=(10, 9, 2, 1), parada=(12, 9, 2, 1), precios=(14, 8, 2, 2),
    concertina=(0, 10, 4, 2), alambrado=(4, 10, 2, 2), perforada=(6, 10, 2, 2), hache=(8, 10, 4, 4), frutas=(12, 10, 4, 2), pescado=(12, 12, 4, 2),
    herramientas=(0, 12, 4, 3), parrilla=(4, 12, 2, 1), faro=(6, 12, 1, 1), faro_rojo=(7, 12, 1, 1), rejilla=(4, 13, 2, 1), ventilador=(6, 13, 2, 2), teclas=(4, 14, 2, 1),
    tambor=(8, 14, 2, 2), placa=(10, 14, 2, 1), chapa_datos=(10, 15, 2, 1), hojas=(12, 14, 4, 2), malla=(0, 15, 2, 1), relleno=(2, 15, 2, 1),
)
N, C = 1024, 64
S = 2                                   # se dibuja al doble y se achica
R = np.random.default_rng(17)
AQUI = os.path.dirname(os.path.abspath(__file__))
FN = os.path.join(AQUI, '..', 'fonts', 'barlowcondensed_BarlowCondensed-ExtraBold.ttf')
RU = '/usr/share/fonts/truetype/dejavu/DejaVuSansCondensed-Bold.ttf'

def lienzo(n, fondo=(0, 0, 0, 0)):
    _, _, w, h = CELDAS[n]; im = Image.new('RGBA', (w * C * S, h * C * S), fondo); return im, ImageDraw.Draw(im), im.width, im.height
def letra(px, ru=False): return ImageFont.truetype(RU if ru else FN, int(px * S))
def centro(d, x, y, t, px, c, ru=False):
    while d.textlength(t, font=letra(px, ru)) > d.im.size[0] * .88: px -= 1
    d.text((x, y), t, font=letra(px, ru), fill=c, anchor='mm')
def ruido(w, h, k):
    a = Image.fromarray((R.random((max(2, h // k), max(2, w // k))) * 255).astype('u1')).resize((w, h), Image.BICUBIC); return np.asarray(a) / 255.
def mugre(im, f=.25, oxido=0.):
    """Manchas y chorreado: gasta un poco el dibujo sin tapar lo que dice."""
    a = np.asarray(im).astype(float); h, w = a.shape[:2]; n = .5 * ruido(w, h, 40) + .3 * ruido(w, h, 14) + .2 * ruido(w, h, 5)
    a[..., :3] *= (1 - f + 2 * f * n * .9)[..., None]
    if oxido: m = np.clip((n - .62) * 9, 0, 1)[..., None] * oxido; a[..., :3] = a[..., :3] * (1 - m) + np.array([96, 54, 32]) * m
    return Image.fromarray(np.clip(a, 0, 255).astype('u1'), 'RGBA')
def gastado(im, f=.5):
    """Esténcil saltado: le come partes al alfa."""
    a = np.asarray(im).copy(); h, w = a.shape[:2]; n = .5 * ruido(w, h, 10) + .5 * ruido(w, h, 4); a[..., 3] = np.where(n > 1 - f * .62, 0, a[..., 3]); return Image.fromarray(a, 'RGBA')
D = {}
def calco(f): D[f.__name__] = f; return f

@calco
def mapa():
    im, d, w, h = lienzo('mapa', (214, 205, 178, 255)); z = sum(ruido(w, h, k) * k for k in (150, 80, 36)) / 266; a = np.asarray(im).copy()
    a[z < .36] = (143, 176, 186, 255); a[(z > .6)] = (188, 194, 150, 255)
    q = (z * 26) % 1; a[(q < .1) & (z > .36)] = (150, 112, 72, 255); a[np.abs(z - .36) < .004] = (60, 92, 104, 255); im = Image.fromarray(a, 'RGBA'); d = ImageDraw.Draw(im)
    for i in range(1, 8): d.line([(i * w // 8, 0), (i * w // 8, h)], fill=(70, 70, 66, 255), width=1); d.line([(0, i * h // 8), (w, i * h // 8)], fill=(70, 70, 66, 255), width=1)
    p = [(0, h * .7), (w * .3, h * .62), (w * .5, h * .4), (w * .74, h * .42), (w, h * .2)]; d.line(p, fill=(160, 52, 40, 255), width=7, joint='curve'); d.line([(w * .5, h * .4), (w * .56, h)], fill=(120, 92, 60, 255), width=5)
    for cx, cy, n in ((.5, .4, 26), (.75, .43, 14), (.28, .62, 10)):
        for _ in range(n): x, y = w * cx + R.normal(0, 24), h * cy + R.normal(0, 20); d.rectangle([x, y, x + 9, y + 7], fill=(64, 58, 52, 255))
    d.ellipse([w * .4, h * .3, w * .61, h * .5], outline=(196, 34, 28, 255), width=6); d.line([(w * .14, h * .86), (w * .3, h * .7), (w * .43, h * .5)], fill=(34, 62, 150, 255), width=7); d.polygon([(w * .43, h * .46), (w * .45, h * .53), (w * .385, h * .525)], fill=(34, 62, 150, 255))
    for i in range(3): centro(d, w * (.2 + .3 * i), h * (.16 + .1 * i), 'SECTOR ' + 'ABC'[i], 13, (50, 46, 40, 255))
    d.rectangle([3, 3, w - 4, h - 4], outline=(236, 230, 210, 255), width=12); return mugre(im, .1)
def _red(im, paso, grosor, col):
    d = ImageDraw.Draw(im); w, h = im.size; n = w // paso
    for i in range(-n, 2 * n + 1): d.line([(i * paso, 0), (i * paso + h, h)], fill=col, width=grosor); d.line([(i * paso, 0), (i * paso - h, h)], fill=col, width=grosor)
@calco
def red():
    im, d, w, h = lienzo('red'); _red(im, 32, 4, (74, 72, 50, 255)); tonos = [(84, 96, 54), (110, 112, 66), (62, 70, 42), (120, 104, 70), (92, 84, 54)]
    for i in range(520):
        x, y, a, r = R.uniform(0, w), R.uniform(0, h), R.uniform(0, 6.3), R.uniform(14, 34); pts = [(x + math.cos(a + t * 1.05) * r * (1 if t % 2 else .45), y + math.sin(a + t * 1.05) * r * (1 if t % 2 else .45)) for t in range(6)]
        d.polygon(pts, fill=(*tonos[i % 5], 255))
    return mugre(im, .3)
@calco
def camo():
    im, d, w, h = lienzo('camo', (104, 104, 74, 255)); a = np.asarray(im).copy()
    for k, u, c in ((90, .56, (74, 82, 52)), (70, .6, (92, 74, 52)), (54, .66, (44, 46, 36))): a[(.7 * ruido(w, h, k) + .3 * ruido(w, h, k // 3)) > u] = (*c, 255)
    return mugre(Image.fromarray(a, 'RGBA'), .12)
@calco
def pesca():
    im, d, w, h = lienzo('pesca'); _red(im, 32, 5, (48, 92, 84, 255)); return mugre(im, .3)
@calco
def bandera_us():
    im, d, w, h = lienzo('bandera_us')
    for i in range(13): d.rectangle([0, h * i // 13, w, h * (i + 1) // 13], fill=(168, 44, 50, 255) if i % 2 == 0 else (226, 221, 208, 255))
    W, H = int(w * .4), h * 7 // 13; d.rectangle([0, 0, W, H], fill=(44, 50, 92, 255))
    for j in range(9):
        for i in range(6 if j % 2 == 0 else 5):
            x, y = W * (i * 2 + 1 + (j % 2)) / 12, H * (j + 1) / 10; d.polygon([(x + (6 if t % 2 == 0 else 2.6) * math.sin(t * math.pi / 5), y - (6 if t % 2 == 0 else 2.6) * math.cos(t * math.pi / 5)) for t in range(10)], fill=(230, 226, 214, 255))
    return mugre(im, .14)
@calco
def bandera_ru():
    im, d, w, h = lienzo('bandera_ru')
    for i, c in enumerate(((226, 224, 216), (44, 74, 146), (178, 42, 40))): d.rectangle([0, h * i // 3, w, h * (i + 1) // 3], fill=(*c, 255))
    return mugre(im, .14)
@calco
def contenedor():
    im, d, w, h = lienzo('contenedor'); c = (228, 226, 214, 255); centro(d, w / 2, h * .2, 'LBTU 417206 3', 25, c); centro(d, w * .3, h * .42, '22G1', 21, c)
    for i, t in enumerate(('MAX. 30480 KG', 'TARA  2230 KG', 'CARGA 28250 KG', 'CU.M. 33.2')): d.text((w * .1, h * (.54 + i * .105)), t, font=letra(11), fill=c)
    d.rectangle([w * .66, h * .4, w * .92, h * .92], outline=c, width=3); return gastado(im, .42)
def _est(n, lineas, c, ru):
    im, d, w, h = lienzo(n)
    for y, t, p in lineas: centro(d, w / 2, h * y, t, p, c, ru)
    return gastado(im, .4)
@calco
def sum_us(): return _est('sum_us', ((.24, 'SUMINISTROS', 34), (.53, 'LOT 7-A  QTY 24', 21), (.8, 'THIS SIDE UP', 24)), (232, 222, 186, 255), False)
@calco
def sum_ru(): return _est('sum_ru', ((.24, 'СНАБЖЕНИЕ', 25), (.53, 'ПАРТИЯ 12-88', 17), (.8, 'НЕ БРОСАТЬ', 20)), (26, 26, 22, 255), True)
def _rayas(n, a, b):
    im, d, w, h = lienzo(n, (*a, 255)); p = w // 4
    for i in range(-2, 5): d.polygon([(i * p, h), (i * p + p // 2, h), (i * p + p // 2 + h, 0), (i * p + h, 0)], fill=(*b, 255))
    return mugre(im, .22, .5)
@calco
def rayas(): return _rayas('rayas', (206, 160, 44), (34, 33, 30))
@calco
def rayas_rojas(): return _rayas('rayas_rojas', (214, 208, 194), (166, 44, 34))
@calco
def radio():
    im, d, w, h = lienzo('radio', (58, 62, 50, 255)); d.rectangle([4, 4, w - 5, h - 5], outline=(28, 30, 25, 255), width=5)
    d.rectangle([w * .07, h * .12, w * .45, h * .42], fill=(20, 40, 30, 255)); centro(d, w * .26, h * .27, '46.750', 26, (118, 232, 146, 255))
    for i in range(3): x, y = w * (.17 + i * .17), h * .7; d.ellipse([x - 27, y - 27, x + 27, y + 27], fill=(24, 24, 22, 255), outline=(96, 98, 84, 255), width=4); d.line([(x, y), (x + 16 * math.cos(i * 2), y + 16 * math.sin(i * 2))], fill=(220, 214, 190, 255), width=5)
    for i in range(7): d.rectangle([w * .56, h * (.13 + i * .055), w * .93, h * (.13 + i * .055) + 6], fill=(18, 19, 17, 255))
    for i in range(4):
        for j in range(2): x, y = w * (.6 + i * .1), h * (.66 + j * .17); d.ellipse([x - 9, y - 9, x + 9, y + 9], fill=[(176, 48, 36), (208, 164, 52), (64, 140, 76), (190, 186, 168)][(i + j) % 4] + (255,), outline=(18, 18, 16, 255), width=2)
    return mugre(im, .15)
@calco
def pantalla():
    im, d, w, h = lienzo('pantalla', (12, 30, 34, 255)); z = sum(ruido(w, h, k) * k for k in (70, 30)) / 100; a = np.asarray(im).copy(); a[((z * 9) % 1) < .12] = (40, 110, 96, 255); im = Image.fromarray(a, 'RGBA'); d = ImageDraw.Draw(im)
    for x, y, c in ((.3, .35, (90, 170, 250)), (.38, .5, (90, 170, 250)), (.7, .6, (240, 90, 70)), (.62, .3, (240, 90, 70))): d.rectangle([w * x - 8, h * y - 6, w * x + 8, h * y + 6], fill=(*c, 255))
    d.rectangle([0, 0, w, 22], fill=(24, 66, 66, 255)); return im
@calco
def pare():
    im, d, w, h = lienzo('pare', (170, 40, 34, 255)); r = w / 2 / math.cos(math.pi / 8)
    d.polygon([(w / 2 + r * .93 * math.cos(math.pi / 8 + i * math.pi / 4), h / 2 + r * .93 * math.sin(math.pi / 8 + i * math.pi / 4)) for i in range(8)], outline=(232, 228, 216, 255), width=9); centro(d, w / 2, h / 2, 'PARE', 50, (232, 228, 216, 255)); return mugre(im, .16, .8)
def _letrero(n, t, fondo, c, px, marco=True, oxido=.6):
    im, d, w, h = lienzo(n, (*fondo, 255))
    if marco: d.rectangle([5, 5, w - 6, h - 6], outline=(*c, 255), width=4)
    centro(d, w / 2, h / 2, t, px, (*c, 255)); return mugre(im, .14, oxido)
@calco
def calle1(): return _letrero('calle1', 'AV. DEL PUERTO  1200', (34, 62, 92), (232, 230, 220), 34)
@calco
def calle2(): return _letrero('calle2', 'CALLE LOS SAUCES  80', (34, 62, 92), (232, 230, 220), 34)
@calco
def patente(): return _letrero('patente', 'LB 417 RN', (216, 214, 204), (28, 30, 34), 40, True, .3)
@calco
def visor():
    im, d, w, h = lienzo('visor', (34, 36, 34, 255)); d.rectangle([8, 8, w - 9, h - 9], fill=(150, 160, 132, 255)); centro(d, w / 2, h * .33, '0027.40', 26, (22, 26, 20, 255)); centro(d, w / 2, h * .73, '018.65 L', 22, (22, 26, 20, 255)); return mugre(im, .1)
def _rombo(n, c, dib):
    im, d, w, h = lienzo(n); d.polygon([(w / 2, 2), (w - 3, h / 2), (w / 2, h - 3), (2, h / 2)], fill=(*c, 255), outline=(20, 20, 18, 255), width=4); dib(d, w, h); return mugre(im, .15)
@calco
def inflamable(): return _rombo('inflamable', (186, 48, 36), lambda d, w, h: d.polygon([(w * .5, h * .2), (w * .6, h * .4), (w * .67, h * .36), (w * .66, h * .56), (w * .56, h * .7), (w * .42, h * .7), (w * .33, h * .55), (w * .37, h * .4), (w * .44, h * .45)], fill=(236, 230, 214, 255)))
@calco
def peligro(): return _rombo('peligro', (210, 166, 46), lambda d, w, h: d.polygon([(w * .56, h * .16), (w * .36, h * .54), (w * .49, h * .54), (w * .43, h * .84), (w * .66, h * .43), (w * .52, h * .43)], fill=(20, 20, 18, 255)))
@calco
def diarios():
    im, d, w, h = lienzo('diarios', (52, 44, 38, 255)); tonos = [(196, 60, 48), (52, 96, 150), (222, 190, 80), (84, 140, 92), (208, 204, 190), (150, 84, 130), (226, 140, 60)]
    for j in range(3):
        for i in range(12):
            x, y = 6 + i * (w - 12) / 12, 8 + j * h / 3; c = tonos[int(R.integers(7))]; d.rectangle([x + 2, y, x + (w - 12) / 12 - 3, y + h / 3 - 12], fill=(*c, 255)); d.rectangle([x + 5, y + 4, x + (w - 12) / 12 - 7, y + 13], fill=(238, 234, 222, 255))
            q = R.uniform(.5, .9); d.ellipse([x + 9, y + 22, x + 31, y + 22 + 34 * q], fill=(int(c[1] * .8), int(c[2] * .8), int(c[0] * .8), 255))
        d.rectangle([0, 8 + (j + 1) * h / 3 - 10, w, 8 + (j + 1) * h / 3 - 4], fill=(112, 88, 62, 255))
    return mugre(im, .12)
@calco
def afiche():
    im, d, w, h = lienzo('afiche', (210, 196, 164, 255)); d.polygon([(0, h * .72), (w * .34, h * .4), (w * .56, h * .6), (w * .8, h * .34), (w, h * .55), (w, h), (0, h)], fill=(64, 104, 106, 255)); d.ellipse([w * .55, h * .16, w * .8, h * .41], fill=(206, 92, 52, 255)); centro(d, w * .5, h * .1, 'FIESTA DEL MAR', 22, (52, 48, 44, 255)); centro(d, w / 2, h * .88, 'COSTANERA · ENERO', 15, (232, 224, 200, 255)); return mugre(im, .16)
@calco
def destino(): return _letrero('destino', '27  CENTRO - PUERTO', (20, 20, 18), (238, 170, 62), 38, False, 0)
@calco
def kiosco(): return _letrero('kiosco', 'KIOSCO', (170, 62, 40), (240, 226, 190), 52, True, .3)
@calco
def combustible(): return _letrero('combustible', 'COMBUSTIBLE', (190, 176, 140), (150, 44, 34), 48, False, .5)
@calco
def bano(): return _letrero('bano', 'BAÑO', (222, 220, 208), (40, 70, 100), 44, True, 0)
@calco
def parada(): return _letrero('parada', 'PARADA', (40, 84, 118), (232, 228, 214), 40, True, .5)
@calco
def precios():
    im, d, w, h = lienzo('precios', (206, 200, 180, 255))
    for i, (a, b) in enumerate((('NAFTA', '1.24'), ('SÚPER', '1.39'), ('DIESEL', '1.18'))): y = h * (.2 + i * .3); d.rectangle([w * .5, y - 26, w * .95, y + 26], fill=(26, 26, 24, 255)); d.text((w * .05, y), a, font=letra(21), fill=(150, 44, 34, 255), anchor='lm'); centro(d, w * .72, y, b, 27, (240, 228, 196, 255))
    return mugre(im, .14, .5)
@calco
def concertina():
    im, d, w, h = lienzo('concertina'); c = (150, 148, 138, 255); n = 9; r = h * .46
    for i in range(-1, n + 1): x = i * w / n; d.ellipse([x, h * .5 - r, x + w * .24, h * .5 + r], outline=c, width=5)
    for i in range(170): x, y = R.uniform(0, w), h * .5 + math.copysign(r * R.uniform(.45, 1), R.uniform(-1, 1)); d.line([(x - 6, y - 5), (x + 6, y + 5)], fill=c, width=3)
    return im
@calco
def alambrado():
    im, d, w, h = lienzo('alambrado'); _red(im, 32, 4, (150, 152, 148, 255)); return im
@calco
def perforada():
    im, d, w, h = lienzo('perforada', (112, 110, 98, 255)); p = w // 4
    for j in range(4):
        for i in range(4): x, y = (i + .5) * p, (j + .5) * p; d.ellipse([x - 22, y - 22, x + 22, y + 22], fill=(140, 138, 124, 255)); d.ellipse([x - 16, y - 16, x + 16, y + 16], fill=(34, 32, 27, 255))
    d.line([(0, 1), (w, 1)], fill=(60, 58, 50, 255), width=5); d.line([(0, h // 2), (w, h // 2)], fill=(66, 64, 56, 255), width=4); return mugre(im, .2, .8)
@calco
def hache():
    im, d, w, h = lienzo('hache'); c = (222, 214, 184, 255); d.ellipse([8, 8, w - 9, h - 9], outline=c, width=34)
    for x in (.3, .61): d.rectangle([w * x, h * .24, w * (x + .1), h * .76], fill=c)
    d.rectangle([w * .3, h * .45, w * .7, h * .55], fill=c); return gastado(im, .55)
@calco
def frutas():
    im, d, w, h = lienzo('frutas', (60, 44, 30, 255)); g = [((186, 52, 38), 17), ((222, 140, 44), 19), ((96, 132, 56), 16), ((206, 184, 70), 18)]
    for k, (c, r) in enumerate(g):
        for i in range(130): x, y = R.uniform(k * w / 4 + r, (k + 1) * w / 4 - r), R.uniform(r, h - r); t = R.uniform(.75, 1.1); q = tuple(min(255, int(v * t)) for v in c); d.ellipse([x - r, y - r, x + r, y + r], fill=(*[int(v * .6) for v in q], 255)); d.ellipse([x - r * .85, y - r * .95, x + r * .8, y + r * .7], fill=(*q, 255)); d.ellipse([x - r * .45, y - r * .6, x, y - r * .2], fill=(*[min(255, int(v * 1.25 + 24)) for v in q], 255))
        d.rectangle([k * w / 4 - 5, 0, k * w / 4 + 5, h], fill=(134, 104, 70, 255))
    return im
@calco
def pescado():
    im, d, w, h = lienzo('pescado', (196, 208, 212, 255))
    for _ in range(700): x, y, r = R.uniform(0, w), R.uniform(0, h), R.uniform(4, 10); v = int(R.uniform(170, 236)); d.polygon([(x - r, y), (x, y - r * .8), (x + r, y), (x, y + r)], fill=(v - 8, v, v, 255))
    for i in range(46):
        L, a = R.uniform(74, 100), R.uniform(-.35, .35) + (math.pi if i % 2 else 0); f = Image.new('RGBA', (int(L * 2.4), 90), (0, 0, 0, 0)); q = ImageDraw.Draw(f); m = f.width / 2; v = int(R.uniform(-14, 14))
        q.polygon([(m + L * .7, 45), (m + L * 1.08, 20), (m + L * 1.0, 45), (m + L * 1.08, 70)], fill=(84 + v, 96 + v, 104 + v, 255)); q.ellipse([m - L, 24, m + L * .82, 68], fill=(188 + v, 196 + v, 198 + v, 255)); q.pieslice([m - L, 22, m + L * .82, 70], 180, 360, fill=(78 + v, 94 + v, 106 + v, 255)); q.ellipse([m - L * .85, 38, m - L * .85 + 11, 49], fill=(20, 20, 20, 255), outline=(220, 210, 150, 255), width=2); q.arc([m - L * .75, 26, m - L * .45, 66], 280, 80, fill=(60, 66, 70, 255), width=3)
        f = f.rotate(math.degrees(a), expand=True, resample=Image.BICUBIC); im.alpha_composite(f, (int(max(0, min(w - f.width, R.uniform(-60, w - f.width + 60)))), int(max(0, min(h - f.height, R.uniform(-10, h - f.height + 10))))))
    return im
@calco
def herramientas():
    im, d, w, h = lienzo('herramientas', (128, 98, 66, 255))
    for i in range(24):
        for j in range(18): d.ellipse([i * w / 24 + 8, j * h / 18 + 8, i * w / 24 + 13, j * h / 18 + 13], fill=(60, 44, 30, 255))
    g, n, r = (168, 170, 168, 255), (40, 40, 38, 255), (168, 48, 36, 255)
    for i in range(6): x = w * (.07 + i * .062); L = h * (.44 - i * .04); d.rectangle([x - 5, h * .1, x + 5, h * .1 + L], fill=g); d.ellipse([x - 13, h * .07, x + 13, h * .07 + 26], fill=g); d.ellipse([x - 6, h * .06, x + 6, h * .06 + 16], fill=(128, 98, 66, 255)); d.ellipse([x - 11, h * .1 + L - 8, x + 11, h * .1 + L + 14], fill=g)
    for i in range(3): x = w * (.5 + i * .075); d.rectangle([x - 5, h * .1, x + 5, h * .5], fill=(150, 112, 66, 255)); d.rectangle([x - 22, h * .08, x + 22, h * .16], fill=n)
    d.polygon([(w * .74, h * .1), (w * .97, h * .16), (w * .97, h * .24), (w * .74, h * .3)], fill=g); d.rectangle([w * .7, h * .1, w * .77, h * .32], fill=r)
    for i in range(7): x = w * (.52 + i * .062); d.rectangle([x - 7, h * .6, x + 7, h * .74], fill=[r, (208, 160, 50, 255), n][i % 3]); d.rectangle([x - 3, h * .74, x + 3, h * .92], fill=g)
    d.ellipse([w * .06, h * .6, w * .24, h * .92], outline=n, width=13); d.ellipse([w * .1, h * .67, w * .2, h * .85], outline=(180, 120, 50, 255), width=9)
    d.line([(w * .31, h * .62), (w * .42, h * .92)], fill=r, width=15); d.line([(w * .42, h * .62), (w * .31, h * .92)], fill=r, width=15); return mugre(im, .16)
@calco
def parrilla():
    im, d, w, h = lienzo('parrilla', (18, 18, 17, 255))
    for i in range(6): d.rectangle([6, 10 + i * 19, w - 7, 10 + i * 19 + 8], fill=(98, 98, 94, 255))
    d.rectangle([2, 2, w - 3, h - 3], outline=(128, 128, 122, 255), width=5); return mugre(im, .2)
def _foco(n, a, b):
    im, d, w, h = lienzo(n, (*a, 255))
    for i in range(8): d.line([(i * w / 8, 0), (i * w / 8, h)], fill=(*b, 255), width=3)
    d.ellipse([w * .24, h * .2, w * .76, h * .72], fill=(*[min(255, v + 34) for v in a], 255), outline=(*b, 255), width=4); d.rectangle([1, 1, w - 2, h - 2], outline=(50, 50, 48, 255), width=7); return im
@calco
def faro(): return _foco('faro', (206, 210, 204), (156, 162, 160))
@calco
def faro_rojo(): return _foco('faro_rojo', (158, 34, 26), (110, 22, 18))
@calco
def rejilla():
    im, d, w, h = lienzo('rejilla', (96, 98, 92, 255))
    for i in range(8): y = 8 + i * 14; d.rectangle([10, y, w - 11, y + 7], fill=(20, 20, 18, 255)); d.line([(10, y + 9), (w - 11, y + 9)], fill=(140, 142, 134, 255), width=2)
    return mugre(im, .2, .5)
@calco
def ventilador():
    im, d, w, h = lienzo('ventilador', (28, 29, 28, 255))
    for i in range(5): a = i * 2 * math.pi / 5; d.pieslice([w * .08, h * .08, w * .92, h * .92], math.degrees(a), math.degrees(a) + 44, fill=(74, 76, 74, 255))
    for r in range(18, 124, 13): d.ellipse([w / 2 - r, h / 2 - r, w / 2 + r, h / 2 + r], outline=(170, 170, 160, 255), width=3)
    for i in range(8): a = i * math.pi / 4; d.line([(w / 2, h / 2), (w / 2 + w * .48 * math.cos(a), h / 2 + h * .48 * math.sin(a))], fill=(170, 170, 160, 255), width=4)
    d.ellipse([w * .4, h * .4, w * .6, h * .6], fill=(150, 150, 142, 255)); return mugre(im, .15)
@calco
def teclas():
    im, d, w, h = lienzo('teclas', (36, 37, 35, 255))
    for j in range(5):
        for i in range(13): d.rounded_rectangle([8 + i * 18.6, 10 + j * 22, 22 + i * 18.6, 27 + j * 22], 3, fill=(74, 76, 72, 255))
    return im
@calco
def tambor():
    im, d, w, h = lienzo('tambor'); c = (226, 220, 196, 255); centro(d, w / 2, h * .2, 'COMBUSTIBLE', 21, c); centro(d, w / 2, h * .42, '200 L', 36, c); centro(d, w / 2, h * .66, 'JP-8 / DIESEL', 18, c); d.rectangle([w * .1, h * .8, w * .9, h * .85], fill=c); return gastado(im, .5)
@calco
def placa(): return _letrero('placa', 'A LOS QUE NO VOLVIERON', (104, 78, 48), (206, 176, 112), 19, True, 0)
@calco
def chapa_datos():
    im, d, w, h = lienzo('chapa_datos', (150, 150, 140, 255))
    for i in range(5): d.line([(12, 26 + i * 20), (w - (14 if i % 2 else 60), 26 + i * 20)], fill=(48, 48, 44, 255), width=5)
    d.rectangle([3, 3, w - 4, h - 4], outline=(60, 60, 54, 255), width=4); return mugre(im, .15)
@calco
def hojas():
    im, d, w, h = lienzo('hojas')
    for i in range(420):
        x, y, a, r = R.uniform(18, w - 18), R.uniform(18, h - 12), R.uniform(0, 6.3), R.uniform(12, 24); u, v = math.cos(a), math.sin(a); t = R.uniform(.7, 1.2); d.polygon([(x - u * r, y - v * r), (x - v * r * .42, y + u * r * .42), (x + u * r, y + v * r), (x + v * r * .42, y - u * r * .42)], fill=(int(84 * t), int(108 * t), int(52 * t), 255))
    return im
@calco
def malla():
    im, d, w, h = lienzo('malla')
    for i in range(8): d.rectangle([i * w // 8, 0, i * w // 8 + 5, h], fill=(150, 146, 132, 255))
    for i in range(4): d.rectangle([0, i * h // 4, w, i * h // 4 + 5], fill=(150, 146, 132, 255))
    return im
@calco
def relleno(): return mugre(lienzo('relleno', (134, 130, 118, 255))[0], .2)

def armar(sal):
    L = Image.new('RGBA', (N, N), (0, 0, 0, 0))
    for n, (x, y, w, h) in CELDAS.items():
        im = D[n]().resize((w * C, h * C), Image.LANCZOS); a = np.asarray(im).astype(float)
        # El color se corre por debajo de lo transparente, así los bordes no salen negros de lejos.
        if a[..., 3].min() < 200:
            m = a[..., 3:] / 255; col, p = a[..., :3] * m, m.copy()
            for r in (2, 6, 24): col += np.stack([np.asarray(Image.fromarray(np.clip(a[..., k] * m[..., 0], 0, 255).astype('u1')).filter(ImageFilter.GaussianBlur(r))) for k in range(3)], -1) * .02; p += np.asarray(Image.fromarray((m[..., 0] * 255).astype('u1')).filter(ImageFilter.GaussianBlur(r)))[..., None] / 255 * .02
            a[..., :3] = np.where(p > .001, col / np.maximum(p, .001), a[..., :3])
        L.paste(Image.fromarray(np.clip(a, 0, 255).astype('u1'), 'RGBA'), (x * C, y * C))
    L.save(sal, quality=86, method=6, alpha_quality=90, exact=True); return L
if __name__ == '__main__':
    s = os.path.join(AQUI, '..', 'src', 'liberation', 'calcos.webp'); L = armar(s); print(os.path.getsize(s) // 1024, 'kB')
    f = Image.new('RGBA', (N, N), (90, 60, 110, 255)); f.alpha_composite(L); f.convert('RGB').save('/home/claude/tmp/props/calcos.jpg', quality=88) if os.path.isdir('/home/claude/tmp/props') else None
