# python desktop/pack.py ELECTRON_DIST TOOLS OUTPUT
# Electron 45.8.2 win32-x64. TOOLS contains cloudflared 2026.12.2 and its license.
import sys, shutil, json, hashlib, zipfile
from pathlib import Path

root = Path(__file__).resolve().parents[1]
dist, tools, out = map(Path,sys.argv[1:])
folder = out/'Recamara-PC'
app = folder/'resources/app'
exe = tools/'cloudflared.exe'
if hashlib.sha256(exe.read_bytes()).hexdigest() not in (root/'src/host.js').read_text('utf8'):
    raise ValueError('cloudflared.exe incompatible')
if folder.exists():
    raise FileExistsError('Usá una carpeta nueva para cada compilación')
shutil.copytree(dist,folder,ignore=shutil.ignore_patterns('default_app.asar','electron.exe'))
shutil.copy2(dist/'electron.exe',folder/'Recamara.exe')
for name in ['cloudflared.exe','cloudflared-license.txt']:
    shutil.copy2(tools/name,folder/'resources'/name)
for name in ['node_modules/ws','licencias']:
    shutil.copytree(root/name,app/name)
for name in ['public/index.html','desktop/main.cjs','desktop/preload.cjs'] + ['src/'+f+'.js' for f in ['server','map','shared','codec','collision','stone','targets','match','host']]:
    (app/name).parent.mkdir(parents=True,exist_ok=True)
    shutil.copy2(root/name,app/name)
(app/'package.json').write_text(json.dumps(dict(name='recamara',version='0.2.0',type='module',main='desktop/main.cjs')))
shutil.copy2(root/'desktop/JUGAR.txt',folder/'JUGAR.txt')
target=out/'Recamara-PC.zip'
with zipfile.ZipFile(target,'x',zipfile.ZIP_DEFLATED,compresslevel=4,strict_timestamps=False) as z:
    for f in folder.rglob('*'):
        if f.is_file():
            z.write(f,f.relative_to(out))
with zipfile.ZipFile(target) as z:
    assert z.testzip() is None
print(target,target.stat().st_size)
