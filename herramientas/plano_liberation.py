import numpy as np,cv2,json,cairocffi as cairo,math
n=1024;D=np.fromfile('/tmp/plano.bin',np.float32).reshape(n,n,4);S=2;J=json.load(open('/tmp/plano.json'));W=n*S
up=lambda a:cv2.resize(a,(W,W),interpolation=cv2.INTER_CUBIC)
h,f,c,l=[up(D[...,i]) for i in range(4)]
gx=cv2.Sobel(h,cv2.CV_32F,1,0,ksize=3)/8;gz=cv2.Sobel(h,cv2.CV_32F,0,1,ksize=3)/8
nl=1/np.sqrt(1+(gx*1.6)**2+(gz*1.6)**2);sh=np.clip((gx*1.6*.55+gz*1.6*.55+.63)*nl/.63,.45,1.5)
def lerp(a,b,t):return a+(b-a)*t[...,None]
C=lambda x:np.array([(x>>16)&255,(x>>8)&255,x&255],np.float32)
t=np.clip(h/110,0,1);im=lerp(C(0x9aa06a)[None,None],C(0xb79f70)[None,None],np.clip(t*1.6,0,1));im=lerp(im,C(0xa8a39a),np.clip((h-85)/60,0,1))
im=lerp(im,C(0xd9c794),np.clip(1-(c-14)/22,0,1))
im*=sh[...,None]
rng=np.random.default_rng(3);nz=cv2.GaussianBlur(rng.random((W,W)).astype(np.float32),(0,0),1.6);nz=(nz-nz.mean())/nz.std()
tree=(f+nz*.16>.5).astype(np.float32);tree=cv2.GaussianBlur(tree,(0,0),.7)
im=lerp(im,(C(0x46603a)*(1+.13*nz[...,None]))*np.sqrt(sh)[...,None],tree)
k=h/10;dx=np.abs(k-np.round(k))/np.maximum(np.hypot(gx,gz)/10*2,1e-4);ln=np.clip(1.1-dx,0,1)*(c>12)*(np.round(k)>0);maj=(np.round(k)%5==0);im=lerp(im,C(0x4a3c22),ln*np.where(maj,.5,.23))
sea=np.clip(1-(c+1.2)/2.4,0,1);dep=np.clip(-c/170,0,1);wat=lerp(C(0x7fb0ae)[None,None],C(0x2f5f74)[None,None],dep);ring=(np.abs(((-c)%34)-17)>16.2)*(c<0)*(c>-140)*.25;wat=lerp(wat,C(0xd6e6dd),ring.astype(np.float32));im=lerp(im,wat,sea)
lk=np.clip((1-l)*40+.5,0,1);im=lerp(im,lerp(C(0x86b3ae)[None,None],C(0x3f7383)[None,None],np.clip((1-l)*1.6,0,1)),lk*(c>30))
im=np.clip(im,0,255).astype(np.uint8)
buf=np.dstack([im[...,::-1],np.full((W,W),255,np.uint8)]).copy();sf=cairo.ImageSurface.create_for_data(memoryview(buf).cast('B'),cairo.FORMAT_ARGB32,W,W,W*4);x=cairo.Context(sf)
X=lambda a:(a+1024)
def col(v,a=1):x.set_source_rgba(((v>>16)&255)/255,((v>>8)&255)/255,(v&255)/255,a)
x.set_line_cap(cairo.LINE_CAP_ROUND);x.set_line_join(cairo.LINE_JOIN_ROUND)
for w,cc in ((5,0x4a3a26),(0,None)):
    for r in J['roads']:
        for i,p in enumerate(r['line']):(x.move_to if not i else x.line_to)(X(p[0]),X(p[1]))
        x.set_line_width(r['w']*1.15+w);col(cc or (0xf1ead7 if r.get('paved') else 0xd8c08c));x.stroke()
def text(s,px,py,sz,cc=0x1d211c,halo=0xf3eedd,an=.5,bold=True):
    x.select_font_face('Liberation Sans Narrow',cairo.FONT_SLANT_NORMAL,cairo.FONT_WEIGHT_BOLD if bold else cairo.FONT_WEIGHT_NORMAL);x.set_font_size(sz);e=x.text_extents(s);x.move_to(px-e[4]*an,py);x.text_path(s)
    if halo is not None:x.set_line_width(sz*.22);col(halo,.88);x.stroke_preserve()
    col(cc);x.fill()
TC={0:0x2c6fa8,1:0xb23a2c}
KC={'costa':0x1f7f86,'pueblo':0x8a5a2b,'militar':0x5a6b2f,'industria':0x6b5b7a,'ciudad':0xb07a1a,'cerro':0x5b4a3c}
KN={'costa':'desembarco','pueblo':'pueblo','militar':'militar','industria':'industria','ciudad':'ciudad','cerro':'altura'}
for s in J['sectors']:
    px,py=X(s['x']),X(s['z']);cc=TC[s['team']] if 'team' in s else KC[s['kind']]
    x.arc(px,py,s['r'],0,2*math.pi);col(cc,.2);x.fill_preserve();x.set_line_width(5);col(cc);x.set_dash([] if 'team' in s else [16,9]);x.stroke();x.set_dash([])
    x.rectangle(px-11,py-11,22,22);col(cc);x.fill_preserve();x.set_line_width(3);col(0xf3eedd);x.stroke()
    text(s['name'],px,py-s['r']-14,31);text('BASE AMERICANOS' if s.get('team')==0 else 'BASE RUSOS' if s.get('team')==1 else KN[s['kind']],px,py+s['r']+26,20,cc)
for q in J['lakes']:text(q['name'],X(q['x']),X(q['z'])+6,24,0x174a5a,0xcfe3dc)
[text(a,X_,Y_,30,0xe7f1ec,None) for a,X_,Y_ in (('MAR DEL',78,560),('OESTE',78,594),('MAR DEL',W-78,1330),('ESTE',W-78,1364))]
x.set_line_width(1.2);col(0x1d211c,.16)
for i in range(0,W+1,256):x.move_to(i,0);x.line_to(i,W);x.move_to(0,i);x.line_to(W,i)
x.stroke()
x.rectangle(40,W-92,500,8);col(0x1d211c);x.fill();x.rectangle(290,W-90,248,4);col(0xf3eedd);x.fill();text('0',40,W-104,24);text('250 m',290,W-104,24);text('500 m',540,W-104,24)
x.move_to(W-80,60);x.line_to(W-60,120);x.line_to(W-80,106);x.line_to(W-100,120);x.close_path();col(0x1d211c);x.fill();text('N',W-80,50,32)
sf.flush();cv2.imwrite('/home/claude/tienda/final/liberation_plano.jpg',buf[...,:3],[cv2.IMWRITE_JPEG_QUALITY,90])
