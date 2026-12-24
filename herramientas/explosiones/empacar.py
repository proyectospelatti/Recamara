# Pasa lo que sale de fluido.c a las imágenes del juego: cada canal en un plano gris (así no se mezclan al comprimir).
#   python3 empacar.py granada A_granada.raw B_granada.raw 2048
import sys, os, numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter as blur
name, a, b, side = sys.argv[1], sys.argv[2], sys.argv[3], int(sys.argv[4])
OUT = 1536
c = side // 6
alpha = np.fromfile(a, np.uint8).reshape(side, side, 4)[..., 3]
for tag, f in (('a', a), ('b', b)):
    d = np.fromfile(f, np.uint8).reshape(side, side, 4).copy()
    if tag == 'b':
        # El movimiento, alisado y extendido alrededor de la nube: si tiene saltos, el humo se peina en rayas.
        for i in range(36):
            y, x = (i // 6) * c, (i % 6) * c
            w = (alpha[y:y + c, x:x + c] > 6).astype(np.float32)
            for q in (2, 3):
                m = d[y:y + c, x:x + c, q].astype(np.float32) - 128
                out, have = np.zeros_like(m), np.zeros_like(m)
                for s_ in (3.5, 10, 32):
                    k = blur(w, s_) + 1e-6
                    v, take = blur(m * w, s_) / k, np.clip(k * 3, 0, 1) * (1 - have)
                    out, have = out + v * take, have + take
                d[y:y + c, x:x + c, q] = np.clip(np.round(out + 128), 0, 255)
    s = Image.new('L', (OUT * 2, OUT * 2))
    for q in range(4):
        # Se achica cuadro por cuadro para que ninguno se meta en el de al lado.
        o = OUT // 6
        p = Image.new('L', (OUT, OUT))
        for i in range(36):
            x, y = i % 6, i // 6
            t = Image.fromarray(d[y * c:(y + 1) * c, x * c:(x + 1) * c, q])
            p.paste(t.resize((o, o), Image.LANCZOS), (x * o, y * o))
        s.paste(p, ((q & 1) * OUT, (q >> 1) * OUT))
    dest = f'src/texturas/pelicula_{name}_{tag}.webp'
    s.convert('RGB').save(dest, quality=84 if tag == 'a' else 93, method=6)
    print(dest, os.path.getsize(dest) // 1024, 'kB')
