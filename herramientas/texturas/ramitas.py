# Ramitas con hojas para los matorrales de cerca: cuatro por imagen (2×2), dibujadas hoja por hoja con nervaduras,
# luz y manchas, y con los colores sacados de la foto del mismo arbusto que se usa de lejos.
#   python3 herramientas/texturas/ramitas.py            (desde la raíz del repo)
import cairocffi as cairo, numpy as np, math, random, os
from PIL import Image
from scipy.ndimage import gaussian_filter
S = 1024

def paleta(nombre):
    im = np.array(Image.open(f'src/texturas/{nombre}.webp').convert('RGB'))
    h = im.shape[0] // 2
    c, m = im[:h].reshape(-1, 3), im[h:].reshape(-1, 3)[:, 0] > 200
    c = c[m]
    luz = c @ [.3, .59, .11]
    o = np.argsort(luz)
    return [c[o[int(len(o) * k) - 400:int(len(o) * k) + 400]].mean(0) / 255 for k in np.linspace(.2, .97, 40)], c[(c[:, 0] > c[:, 1] * 1.0) & (luz > 60)]

def hoja(ctx, rnd, x, y, a, l, w, col, seca, tipo):
    """Hoja con la base en (x, y), que crece hacia a, de largo l y ancho w."""
    ctx.save(); ctx.translate(x, y); ctx.rotate(a)
    curva = rnd.uniform(-.16, .16) * l
    def borde(lado, n=14):
        p = []
        for i in range(n + 1):
            t = i / n
            if tipo == 'ancha': r = math.sin(math.pi * min(1, t ** .72)) ** .8 * (1 - .12 * t)
            else: r = math.sin(math.pi * t ** .85)
            diente = (.055 if tipo == 'ancha' else .02) * (1 if i % 2 else -1) * (0 if i in (0, n) else 1)
            p.append((l * t, lado * w / 2 * (r + diente * r) + curva * t * t))
        return p
    def trazo():
        A, B = borde(1), borde(-1)
        ctx.move_to(0, 0)
        for q in A: ctx.line_to(*q)
        for q in reversed(B): ctx.line_to(*q)
        ctx.close_path()
    # Sombra suave sobre las hojas de abajo.
    ctx.set_operator(cairo.OPERATOR_ATOP)
    for d, o in ((.05, .16), (.028, .2)):
        ctx.save(); ctx.rotate(-a); ctx.translate(l * d, l * d * 1.5); ctx.rotate(a); ctx.scale(1 + d, 1 + d * 1.5); trazo(); ctx.set_source_rgba(.02, .04, .01, o); ctx.fill(); ctx.restore()
    ctx.set_operator(cairo.OPERATOR_OVER)
    # Mitad en luz y mitad en sombra: la hoja va plegada en el nervio.
    trazo(); ctx.set_source_rgb(*[min(1, c * .8) for c in col]); ctx.fill()
    ctx.save(); trazo(); ctx.clip()
    A = borde(1)
    ctx.move_to(0, 0)
    for q in A: ctx.line_to(*q)
    ctx.line_to(l, curva)
    for i in range(8, 0, -1): t = i / 8; ctx.line_to(l * t, curva * t * t)
    ctx.close_path(); ctx.set_source_rgba(*[min(1, c * 1.22 + .02) for c in col], .95); ctx.fill()
    # Brillo hacia la punta y sombra en la base.
    g = cairo.LinearGradient(0, 0, l, 0)
    g.add_color_stop_rgba(0, 0, .02, 0, .5); g.add_color_stop_rgba(.35, 0, 0, 0, .04); g.add_color_stop_rgba(1, 1, 1, .72, .13)
    ctx.set_source(g); ctx.paint()
    # Nervaduras.
    claro = [min(1, c * 1.3 + .06) for c in col]
    ctx.set_source_rgba(*claro, .5); ctx.set_line_width(max(.9, l * .02)); ctx.move_to(0, 0); ctx.curve_to(l * .3, curva * .09, l * .7, curva * .5, l, curva); ctx.stroke()
    ctx.set_line_width(max(.6, l * .009))
    for i in range(1, 6):
        t = i / 6.3
        for s in (1, -1):
            ctx.set_source_rgba(*claro, .24); ctx.move_to(l * t, curva * t * t); ctx.line_to(l * min(1, t + .2), s * w * .47 * math.sin(math.pi * min(1, t + .1)) + curva * t * t); ctx.stroke()
    # Manchas y bordes comidos por el sol.
    for _ in range(rnd.randint(0, 4)):
        px, py, r = rnd.uniform(.1, 1) * l, rnd.uniform(-.4, .4) * w, rnd.uniform(.015, .06) * l
        g = cairo.RadialGradient(px, py, 0, px, py, r); g.add_color_stop_rgba(0, .36, .25, .1, .7); g.add_color_stop_rgba(1, .45, .36, .12, 0)
        ctx.set_source(g); ctx.arc(px, py, r, 0, 7); ctx.fill()
    if seca:
        g = cairo.LinearGradient(l * .5, 0, l, 0); g.add_color_stop_rgba(0, .55, .4, .15, 0); g.add_color_stop_rgba(1, .5, .3, .1, .85); ctx.set_source(g); ctx.paint()
    ctx.restore()
    trazo(); ctx.set_source_rgba(col[0] * .32, col[1] * .34, col[2] * .3, .26); ctx.set_line_width(max(.7, l * .012)); ctx.stroke()
    ctx.restore()

def ramita(ctx, rnd, x0, y0, lado, pal, seco, k):
    """Una ramita dentro del cuadro de lado `lado` con el pie abajo, en el medio."""
    base = (x0 + lado / 2, y0 + lado * .985)
    madera = (.29, .21, .14) if not seco else (.42, .36, .29)
    hojas = []
    def rama(x, y, a, largo, grueso, nivel):
        n = 9; pts = [(x, y)]; giro = rnd.uniform(-.05, .05)
        for i in range(n):
            a += giro + rnd.uniform(-.07, .07); x += math.cos(a) * largo / n; y += math.sin(a) * largo / n; pts.append((x, y))
        for i in range(n):
            ctx.set_line_width(max(1.2, grueso * (1 - i / n * .75))); ctx.set_line_cap(1)
            ctx.set_source_rgb(*[c * (.8 + .3 * (i % 2)) for c in madera]); ctx.move_to(*pts[i]); ctx.line_to(*pts[i + 1]); ctx.stroke()
        paso = 1 if nivel else 2
        for i in range(2 if nivel == 0 else 1, n + 1, 1):
            s = 1 if i % 2 else -1
            if nivel == 0 and i in ((1, 2, 3, 4, 5, 6, 7) if not seco else (2, 3, 4, 5, 6, 7)): rama(*pts[i], a + s * rnd.uniform(.55, 1.0), largo * rnd.uniform(.34, .5) * (1.15 - i / n * .5), grueso * .5, 1)
            elif nivel == 1 and seco and rnd.random() < .5: rama(*pts[i], a + s * rnd.uniform(.5, .9), largo * .4, grueso * .5, 2)
            for z in range(1 if seco or nivel == 0 or rnd.random() < .45 else 2):
                hojas.append((pts[i], a + s * rnd.uniform(.45, 1.25) * (1 if z == 0 else -1), nivel))
        hojas.append((pts[-1], a + rnd.uniform(-.2, .2), nivel))
    rama(*base, -math.pi / 2 + rnd.uniform(-.06, .06), lado * .74, lado * .017, 0)
    rnd.shuffle(hojas)
    hojas.sort(key=lambda h: rnd.random() + (.3 if h[2] else 0))
    m = len(hojas)
    for i, ((x, y), a, nivel) in enumerate(hojas):
        t = i / m
        if seco: l = lado * rnd.uniform(.035, .062); w = l * rnd.uniform(.36, .5)
        else: l = lado * rnd.uniform(.085, .14); w = l * rnd.uniform(.56, .74)
        # Todo adentro del cuadro.
        ex, ey = x + math.cos(a) * l, y + math.sin(a) * l
        if not (x0 + 6 < ex < x0 + lado - 6 and y0 + 6 < ey < y0 + lado - 3): continue
        c = pal[min(39, int(39 * min(1, .22 + .6 * t + rnd.uniform(-.11, .11))))]
        if rnd.random() < .05: c = [c[0] * 1.15, c[1] * 1.02, c[2] * .75]
        hoja(ctx, rnd, x, y, a, l, w, [min(1, float(v)) for v in c], rnd.random() < (.045 if not seco else .16), 'fina' if seco else 'ancha')

for nombre, foto, seco in (('ramitas', 'hoja_matorral', False), ('ramitas_secas', 'hoja_seco', True)):
    rnd = random.Random(41 if not seco else 77)
    pal, _ = paleta(foto)
    sup = cairo.ImageSurface(cairo.FORMAT_ARGB32, S * 2, S * 2); ctx = cairo.Context(sup); ctx.scale(2, 2)
    for k in range(4): ramita(ctx, rnd, (k % 2) * S / 2, (k // 2) * S / 2, S / 2, pal, seco, k)
    d = np.frombuffer(sup.get_data(), np.uint8).reshape(S * 2, S * 2, 4)[..., [2, 1, 0, 3]].astype(np.float32)
    im = Image.fromarray(d.astype(np.uint8), 'RGBa').convert('RGBA').resize((S, S), Image.LANCZOS)
    d = np.array(im).astype(np.float32); al = d[..., 3:] / 255
    # Color extendido por fuera de las hojas, para que al achicarse no aparezca un borde oscuro.
    col = d[..., :3]; suma, peso = col * al, al.copy()
    for r in (2, 5, 12, 30, 80):
        a = gaussian_filter(suma, (r, r, 0)); b = gaussian_filter(peso, (r, r, 0))
        falta = peso < .02; suma = np.where(falta, a / np.maximum(b, 1e-4) * (b > 1e-4), suma); peso = np.where(falta & (b > 1e-4), 1, peso)
    col = suma / np.maximum(peso, 1e-4)
    out = np.concatenate([np.clip(col, 0, 255), np.repeat(al * 255, 3, -1)], 0).astype(np.uint8)
    dest = f'src/texturas/hoja_{nombre}.webp'
    Image.fromarray(out).save(dest, quality=84, method=6); print(dest, os.path.getsize(dest) // 1024, 'kB')
