import subprocess,os,re,numpy as np,cv2
from get import blob
L=open('lista.txt').read().split('\n')
KEY=dict(color=r'(Color|albedo|diff\w*|basecolor)\.ktx2',rough=r'(Roughness|roughness|rough)\.ktx2',height=r'(Displacement|height|disp)\.ktx2',ao=r'(AmbientOcclusion|ao)\.ktx2',metal=r'(Metalness)\.ktx2')
def tex(name,kind):
    f=[p for p in L if '/textures/'+name+'/' in p and re.search(KEY[kind]+'$',p)]
    if not f:return None
    npy='cache/'+name+'_'+kind+'.png'
    if not os.path.exists(npy):
        k=blob('pap',f[0]);r=subprocess.run(['node','ktx.mjs',k,'/tmp/t.rgba'],capture_output=True,text=True)
        if r.returncode:print(r.stderr[-600:]);raise SystemExit
        w,h=map(int,r.stdout.split()[-3:-1]);a=np.fromfile('/tmp/t.rgba',np.uint8).reshape(h,w,4);cv2.imwrite(npy,a[:,:,2::-1])
    return cv2.imread(npy)
