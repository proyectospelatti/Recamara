# Arma las texturas del juego a partir de fotos CC0. Mundo: tira color | relieve. Armas y equipo:
# tira color | rugosidad | relieve.
import json,sys,subprocess,re,numpy as np,cv2
from fuente import tex
from get import blob
OUT='/home/claude/recamara/src/texturas/'
S=json.load(open('stats.json'));J=[l.strip().split(' ') for l in open('jpg1k.txt')]
def jpg(name,kinds):
    for k in kinds:
        for r,p in J:
            if p.endswith(f'/{name}_{k}_1k.jpg'):return cv2.imread(blob(r,p))
def src(name,kind):
    if name[0].islower():
        i=jpg(name,dict(color=['diff','col','col_1','col_01','diffuse'],height=['disp','bump'],rough=['rough'])[kind])
        if i is not None:return i
    i=tex(name,kind)
    if i is None:print('falta',name,kind)
    return i
def f(i):return i.astype(np.float32)
def g1(i):return f(i)[:,:,1]
def flat(i,k):  # quita manchas grandes que delatan la repeticion
    n=i.shape[0];b=cv2.GaussianBlur(cv2.copyMakeBorder(i,n//2,n//2,n//2,n//2,cv2.BORDER_WRAP),(0,0),n/7)[n//2:-(n//2),n//2:-(n//2)]
    return i/(np.maximum(b,4)/b.mean((0,1)))**k
def fit(i,m,s,lo=.85,hi=1.5):
    st=i.std();k=np.clip(1,lo*s/max(st,.01),hi*s/max(st,.01));return np.clip((i-i.mean())*k+m,0,255)
W=[('metal','PaintedMetal012',0),('plaster','PaintedPlaster015',0),('tiles','clay_roof_tiles_02',0),('stone','stone_wall',.4),('corrugated','worn_corrugated_iron',.2),('planks','brown_planks_03',0),('adobe','rough_plaster_broken',.3),('concrete','concrete_wall_008',.3),('slate','roof_slates_02',.2),('bark','pine_bark',.5),('sand','coast_sand_01',.8),('paving','stone_pathway',.3),('hay','ThatchedRoof002A',.5),('shutter','painted_metal_shutter',0),None,('grass','Grass01',.8),('dirt','brown_mud_dry',.8),('rock','rock_face_03',.4),None,('mosaic','marble_mosaic_tiles',.2),('rust','rusty_metal_04',0),('worn','rusty_metal_02',0),('canvas','hessian_380',.7),('ash','burned_ground_01',.6)]
EXTRA={20:[104,74,58,128,30,22,18,24],21:[190,178,160,140,30,30,34,18],22:[190,186,176,128,14,14,14,28],23:[92,84,78,120,26,24,22,40]}
SAT=dict(tiles=.8,corrugated=.3,adobe=.55,mosaic=.6,grass=.22,bark=.5,hay=.7,rock=.7,sand=.6,plaster=.8,metal=.8,dirt=.8)
def mundo(only=None):
    tot=0
    for l,w in enumerate(W):
        if not w or(only and w[0] not in only):continue
        name,n,k=w;c=flat(f(src(n,'color')),k);h=src(n,'height');st=S[l] if l<20 else EXTRA[l]
        h=g1(h) if h is not None else c.mean(2)
        m=np.array(st[2::-1],np.float32);sd=np.array(st[6:3:-1]).mean()
        # el tono medio es el de siempre; SAT: cuanto del color propio de la foto queda
        c=c*(m/c.mean((0,1))) if name not in('worn','rust','ash') else c*(m.mean()/c.mean())
        if name in('worn','rust','ash'):m=c.mean((0,1))
        ll=c.mean(2,keepdims=True);sa=SAT.get(name,1);c=c*sa+(1-sa)*ll*(m/m.mean())
        # contraste de la foto, sin pasarse del doble del que tenia
        sd=sd*dict(grass=.5,corrugated=.8).get(name,1);lum=c.mean(2,keepdims=True);q=np.clip(1,1.0*sd/max(lum.std(),.1),1.9*sd/max(lum.std(),.1));c=(c-c.mean((0,1)))*q+m
        c=np.clip(c,0,255);h=fit(h,st[3],st[7])
        z=c.shape[0];z=1024 if z>=1024 else 512
        c=cv2.resize(c,(z,z),interpolation=cv2.INTER_AREA);h=cv2.resize(h,(z,z),interpolation=cv2.INTER_AREA)
        o=np.vstack([c,cv2.merge([h]*3)]).astype(np.uint8);p=OUT+f'mundo_{l:02d}.webp';cv2.imwrite(p,o,[cv2.IMWRITE_WEBP_QUALITY,80 if z==512 else 70])
        import os;b=os.path.getsize(p);tot+=b;print(name,n,z,b//1024,'kB contraste x%.2f'%q)
    print('total',tot//1024)
def n01(i):i=f(i);return (i-i.mean())/max(i.std(),.01)
def r5(i):return cv2.resize(i,(512,512),interpolation=cv2.INTER_AREA)
def roll(i,a,b):return np.roll(np.roll(i,a,0),b,1)
def scratch(n):return np.clip(r5(g1(src(n,'color')))/90,0,1)
def equipo():
    import os
    grime=n01(r5(g1(src('SurfaceImperfections014','color'))));prints=n01(r5(g1(src('Fingerprints002','color'))));blot=n01(r5(g1(src('SurfaceImperfections008','color'))))
    s3=scratch('Scratches003');s2=scratch('Scratches002');s5=scratch('Scratches005');s1=scratch('Scratches001')
    chips=np.clip((r5(g1(src('SheetMetal004','color')))-70)/120,0,1)
    def lum(n):return n01(r5(g1(src(n,'color'))))
    def hh(n):return n01(r5(g1(src(n,'height'))))
    def ro(n):return n01(r5(g1(src(n,'rough'))))
    rng=np.random.default_rng(3);grain=n01(cv2.GaussianBlur(rng.normal(0,1,(512,512)).astype(np.float32),(0,0),.8))
    R={}
    # pavonado / fosfatado: grano fino, grasa de manos y rayitas claras
    R['metal']=(196+15*lum('black-metal-1')+13*grime-8*grain+120*s3,112+26*prints+18*grime+4*grain-60*s3,128+16*grain+7*hh('Metal019')-80*s3)
    R['steel']=(232+5*lum('brushed-metal-1')+4*blot+34*s5,72+12*prints+9*grime+20*s1,128+13*lum('brushed-metal-1')+60*s1-70*s5)
    st=n01(cv2.GaussianBlur(rng.normal(0,1,(512,512)).astype(np.float32),(0,0),1.6));st=np.tanh(st)
    R['polymer']=(206+10*blot+12*st+9*grime+80*s3,158+20*prints+9*grime-12*st-22*s3,128+38*st-46*s3)
    R['rubber']=(212+13*lum('Rubber004')+7*blot,206+10*grime,128+26*hh('Rubber004'))
    w=f(r5(src('Wood051','color')));w=w/w.mean((0,1))
    R['wood']=(np.clip(196*w**.8+10*s3[...,None]*3,0,255),118+13*prints+18*ro('Wood051')+14*s3,128+24*hh('Wood051')-44*s3)
    fb=lum('hessian_380')
    R['canvas']=(205+17*fb+9*blot,232+8*grime,128+34*hh('hessian_380'))
    R['tread']=(202+12*lum('Rubber003')+15*grime,222+9*grime,128+26*hh('Rubber003')+10*grime)
    gm=lum('green_metal_rust')
    R['paint']=(218+9*gm+8*grime+22*s2+34*s3-70*chips,128+18*grime+12*blot-20*s2-24*s3+40*chips,128+8*grain+10*grime-26*s2-40*s3-70*chips)
    ol=lum('Metal019')
    R['armor']=(212+11*ol+10*grime+14*s2+26*s3-60*chips,150+16*grime+12*ol-26*s3,128+22*hh('Metal019')+12*grain-24*s2-40*s3-60*chips)
    tot=0
    for k,(a,b,c) in R.items():
        t=lambda i:np.clip(i if i.ndim==3 else cv2.merge([i.astype(np.float32)]*3),0,255)
        a=t(a)
        if k in('metal','paint','armor'): pass
        o=np.hstack([a,t(b),t(c)]).astype(np.uint8);p=OUT+k+'.webp';cv2.imwrite(p,o,[cv2.IMWRITE_WEBP_QUALITY,84]);b_=os.path.getsize(p);tot+=b_;print(k,b_//1024)
    print('total equipo',tot//1024)
if __name__=='__main__':
    if 'mundo' in sys.argv[1]:mundo(sys.argv[2:])
    if 'equipo' in sys.argv[1]:equipo()
