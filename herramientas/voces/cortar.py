# Corta las cuatro grabaciones de ElevenLabs en una frase por archivo: src/sonidos/voces/<voz>-<frase>.mp3
# Uso: python3 herramientas/voces/cortar.py carpeta-con-los-mp3   (reconoce cada voz por su duración)
import json, os, subprocess, sys, re
d = sys.argv[1]
T = json.load(open('herramientas/voces/tiempos.json'))
sec = lambda f: float(subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f], capture_output=True, text=True).stdout or 0)
files = {f: sec(os.path.join(d, f)) for f in sorted(os.listdir(d)) if re.search(r'\.(mp3|wav|ogg|m4a)$', f, re.I)}
os.makedirs('src/sonidos/voces', exist_ok=True)
used = {}
for f, s in files.items():
    name = next((v for v in T if v in f.lower()), None) or min(T, key=lambda v: abs(T[v]['dura'] - s) if v not in used else 1e9)
    used[name] = f
    print(f, round(s, 2), '->', name, T[name]['dura'])
for name, f in used.items():
    P = list(T[name]['frases'].items())
    for i, (k, (a, b, text)) in enumerate(P):
        nxt = P[i + 1][1][0] if i + 1 < len(P) else T[name]['dura']
        a = max(0, a - 0.05); b = min(b + 0.3, nxt - 0.04)
        # Sin graves de cuarto ni soplido, mismo volumen para todas, un toque de saturación de grito, mono.
        af = f'afade=t=in:d=0.012,afade=t=out:st={b-a-0.09:.3f}:d=0.09,highpass=f=130,acompressor=threshold=-20dB:ratio=3:attack=4:release=90:makeup=4,loudnorm=I=-15:TP=-1.5:LRA=7,aresample=32000'
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-ss', f'{a:.3f}', '-t', f'{b-a:.3f}', '-i', os.path.join(d, f), '-af', af, '-ac', '1', '-c:a', 'libmp3lame', '-b:a', '56k', f'src/sonidos/voces/{name}-{k}.mp3'], check=True)
n = [x for x in os.listdir('src/sonidos/voces') if x.endswith('.mp3')]
print(len(n), 'frases,', sum(os.path.getsize('src/sonidos/voces/' + x) for x in n) // 1024, 'kB')
