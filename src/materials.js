// Materiales del mundo, pintados por la placa de video al empezar: una capa por material, con el
// color en RGB y el relieve en alfa. Todas se repiten sin costura. Se usan con medidas reales
// (metros por repetición), así una pared larga no estira el dibujo.
import * as T from 'three';
import { LAYER_PHOTO, openPhoto, track } from './fotos.js';
import { gastar } from './memoria.js';

// Orden de las capas y cuántos metros mide cada repetición.
export const LAYERS = {
  metal: [0, 2.2], plaster: [1, 3.4], tiles: [2, 3.6], stone: [3, 2.6], corrugated: [4, 1.8], planks: [5, 1.6], adobe: [6, 3.2], concrete: [7, 3.4],
  slate: [8, 3.8], bark: [9, 1.4], sand: [10, 2.8], paving: [11, 2.8], hay: [12, 1.7], shutter: [13, 1.8], bags: [14, 2.2], grass: [15, 1.5], dirt: [16, 2.4], rock: [17, 3.4],
  cloth: [18, 1.6], mosaic: [19, 1.8], rust: [20, 1.9], worn: [21, 1.6], canvas: [22, 0.55], ash: [23, 2.6], meadow: [24, 3.3], litter: [25, 2.3],
};
export const COUNT = 26;
export const SIZES = Object.values(LAYERS).map((l) => l[1]);

const HEAD = `
precision highp float;precision highp int;
in vec2 vUv;out vec4 outColor;uniform int layer;uniform sampler2D photo;
float h1(vec2 p,float s){p=mod(p,s);uvec2 q=uvec2(ivec2(p)+ivec2(int(s)*3+7,layer*37+11));q*=uvec2(1597334677u,3812015801u);uint n=(q.x^q.y)*1597334677u;n^=n>>15;return float(n)*(1./4294967295.);}
vec2 h2(vec2 p,float s){return vec2(h1(p,s),h1(p+vec2(31.,17.)*1.,s));}
float vn(vec2 u,float s){vec2 p=u*s,i=floor(p),f=fract(p);f=f*f*f*(f*(f*6.-15.)+10.);return mix(mix(h1(i,s),h1(i+vec2(1,0),s),f.x),mix(h1(i+vec2(0,1),s),h1(i+vec2(1,1),s),f.x),f.y);}
float fbm(vec2 u,float s){float a=.5,r=0.;for(int i=0;i<6;i++){r+=a*vn(u,s);s*=2.;a*=.5;}return r/.984;}
float fb3(vec2 u,float s){float a=.5,r=0.;for(int i=0;i<3;i++){r+=a*vn(u,s);s*=2.;a*=.5;}return r/.875;}
// Celdas: x distancia al centro, y distancia al borde, z número propio.
vec3 cell(vec2 u,float s,float jit){vec2 p=u*s,i=floor(p),f=fract(p);float a=9.,b=9.,id=0.;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=vec2(x,y),o=.5+jit*(h2(i+g,s)-.5),r=g+o-f;float d=length(r);if(d<a){b=a;a=d;id=h1(i+g+3.,s);}else b=min(b,d);}return vec3(a,b-a,id);}
float sm(float a,float b,float x){return smoothstep(a,b,x);}
float crack(vec2 u,float s,float w){vec2 q=u+.018*(vec2(vn(u,16.),vn(u+.37,16.))-.5);vec3 c=cell(q,s,1.);return 1.-sm(0.,w,c.y);}
vec3 lum(vec3 c,float k){return clamp(c*k,0.,1.);}
`;
const BODY = `
vec4 metal(vec2 u){float n=fbm(u,6.),f=vn(u,180.);float scr=pow(vn(vec2(u.x*1.,u.y),1.)*0.+vn(vec2(u.x,u.y*1.),220.),8.);vec3 c=vec3(.88)*(.9+.14*n+.05*f);float r=sm(.62,.78,fbm(u+.31,9.));c=mix(c,vec3(.50,.33,.21),r*.45);return vec4(c-scr*.1,.5+.05*n-r*.12+.03*f);}
vec4 plaster(vec2 u){float n=fbm(u,4.),m=fbm(u+.5,22.),g=vn(u,240.);float h=.62+.14*m+.05*g;vec3 c=vec3(.93,.895,.82)*(.84+.2*n+.07*m);
 float st=sm(.5,.9,fbm(vec2(u.x,u.y)*vec2(1.,1.),3.));c*=1.-.12*st;
 float b=sm(.675,.70,fbm(u+.21,5.)+.06*(m-.5));vec2 q=u*vec2(20.,60.);float row=floor(q.y);q.x+=mod(row,2.)*.5;vec2 f=fract(q);float mort=sm(.0,.07,f.x)*sm(1.,.93,f.x)*sm(0.,.16,f.y)*sm(1.,.84,f.y);float id=h1(floor(q),1200.);
 vec3 brick=mix(vec3(.62,.57,.5),mix(vec3(.60,.33,.22),vec3(.72,.46,.32),id)*(.8+.3*m),mort);c=mix(c,brick,b);h=mix(h,.22+.2*mort+.05*m,b);
 float k=crack(u,7.,.012)*(1.-b)*sm(.56,.72,vn(u+.7,5.));c*=1.-.32*k;h-=.13*k;return vec4(c,h);}
vec4 tiles(vec2 u,vec3 A,vec3 B,float round_){vec2 q=u*vec2(12.,8.);float row=floor(q.y);vec2 id=floor(q);vec2 f=fract(q);float r=h1(id,96.),r2=h1(id+5.,96.);
 float arc=round_>.5?sqrt(max(0.,1.-pow(abs(f.x-.5)*2.,2.))):1.-.25*step(f.x,.04)-.25*step(.96,f.x);float lip=sm(0.,.1,f.y);float slope=1.-f.y;float h=.22+.42*arc*(.75+.25*r2)+.22*slope;h*=mix(.35,1.,lip);
 float n=fbm(u,18.),g=vn(u,200.);vec3 c=mix(A,B,r)*(.68+.4*n+.1*g);c*=.55+.5*arc;c*=mix(.42,1.,lip);float moss=sm(.56,.74,fbm(u+.4,5.));c=mix(c,vec3(.40,.42,.24)*(.7+.5*n),moss*.5*(1.-.4*arc));vec3 lc=cell(u,34.,1.);float li=sm(.34,.18,lc.x+.12*g)*step(.6,lc.z)*sm(.5,.7,vn(u+.2,8.));c=mix(c,vec3(.72,.70,.55),li*.45);if(r>.93)c*=.62;return vec4(c,h);}
vec4 stone(vec2 u){vec2 w=u+.012*(vec2(vn(u,12.),vn(u+.5,12.))-.5);float R=7.;float ry=w.y*R,row=floor(ry);float hr=h1(vec2(row,3.),R);float cols=5.+floor(h1(vec2(row,9.),R)*2.);float qx=w.x*cols+hr*7.;vec2 id=vec2(mod(floor(qx),cols),mod(row,R));vec2 f=vec2(fract(qx),fract(ry));
 float ex=min(f.x,1.-f.x)*R/cols,ey=min(f.y,1.-f.y);float e=min(ex*1.,ey);float m=sm(.02,.15,e+.05*(vn(u,40.)-.5));float r=h1(id+vec2(1.,40.),64.),n=fbm(u,16.),g=vn(u,150.);
 vec3 c=mix(vec3(.70,.66,.58),vec3(.86,.80,.69),r)*(.68+.42*n+.1*g);if(r>.8)c*=vec3(.85,.88,.92);c=mix(vec3(.50,.46,.39)*(.8+.3*g),c,m);float moss=sm(.55,.75,fbm(u+.17,6.));c=mix(c,vec3(.36,.4,.24),moss*.35*(1.-m*.5));return vec4(c,.12+m*(.5+.2*r+.22*(n-.5)));}
vec4 corrugated(vec2 u){float a=u.x*16.*6.28318;float w=sin(a);float s=sign(w)*pow(abs(w),.55);float n=fbm(u,7.),g=vn(u,190.);vec3 c=vec3(.90,.90,.87)*(.86+.13*n);c*=.8+.2*s;float joint=1.-sm(0.,.012,abs(fract(u.y*1.)-.5));c*=1.-.35*joint;
 float dr=fbm(vec2(u.x,u.y*.999),5.);float rust=sm(.56,.76,dr+.12*(vn(u*vec2(1.,1.),64.)-.5));c=mix(c,vec3(.44,.25,.14)*(.7+.6*g),rust*.75);return vec4(c,.5+.3*s-.1*joint-.05*rust);}
vec4 planks(vec2 u){float N=9.;float x=u.x*N,i=floor(x),f=fract(x);float r=h1(vec2(i,1.),N),off=h1(vec2(i,5.),N);float gap=sm(0.,.045,min(f,1.-f));float yy=fract(u.y+off);float cut=sm(0.,.006,abs(yy-.5));
 vec2 q=vec2(u.x*1.,u.y);float gr=0.,am=.5;vec2 s=vec2(90.,5.);for(int k=0;k<4;k++){vec2 p=vec2(u.x*s.x+vn(u+off,6.)*4.,u.y*s.y),ii=floor(p),ff=fract(p);ff=ff*ff*(3.-2.*ff);float P=s.y;gr+=am*mix(mix(h1(vec2(ii.x+i*13.,mod(ii.y,P)),4096.),h1(vec2(ii.x+1.+i*13.,mod(ii.y,P)),4096.),ff.x),mix(h1(vec2(ii.x+i*13.,mod(ii.y+1.,P)),4096.),h1(vec2(ii.x+1.+i*13.,mod(ii.y+1.,P)),4096.),ff.x),ff.y);s*=2.;am*=.5;}
 vec3 k3=cell(u+vec2(off,off*.7),6.,1.);float knot=(1.-sm(.05,.13,k3.x))*step(.72,k3.z);vec3 c=mix(vec3(.62,.50,.37),vec3(.80,.69,.54),r)*(.55+.75*gr);c=mix(c,vec3(.30,.20,.13),knot*.7);float grey=sm(.45,.7,fbm(u+.3,5.));c=mix(c,vec3(dot(c,vec3(.33)))*vec3(1.05,1.04,1.),grey*.6);float g2=gap*mix(.4,1.,cut);c*=mix(.28,1.,g2);
 float nail=1.-sm(.004,.009,length(vec2((f-.5)/N,abs(yy-.5)-.02)));c=mix(c,vec3(.2,.17,.15),nail);return vec4(c,(.2+.55*gr+.1*r)*g2);}
vec4 adobe(vec2 u){float n=fbm(u,4.),m=fbm(u+.3,14.),g=vn(u,220.),s=vn(u,90.);float hand=fb3(u*vec2(1.,1.)+vec2(0.,.0),9.);float h=.5+.24*hand+.16*m+.04*g;vec3 c=vec3(.93,.90,.86)*(.78+.22*n+.14*m+.05*g);
 float straw=step(.975,vn(u*vec2(1.,1.),130.))*step(.4,s);c+=straw*.08;h+=straw*.04;
 float worn=sm(.655,.70,fbm(u+.61,4.)+.05*(m-.5));vec2 q=u*vec2(14.,40.);float row=floor(q.y);q.x+=mod(row,2.)*.5;vec2 f=fract(q);float mort=sm(0.,.06,f.x)*sm(1.,.94,f.x)*sm(0.,.14,f.y)*sm(1.,.86,f.y);float id=h1(floor(q),560.);vec3 b=mix(vec3(.60,.53,.45),vec3(.80,.72,.63)*(.75+.35*id),mort)*(.8+.3*m);c=mix(c,b,worn);h=mix(h,.2+.24*mort,worn);
 float k=max(crack(u,6.,.011)*sm(.5,.68,vn(u+.3,5.)),crack(u+.4,13.,.012)*.7*sm(.58,.75,vn(u+.9,4.)))*(1.-worn);c*=1.-.3*k;h-=.13*k;return vec4(c,h);}
vec4 concrete(vec2 u){float n=fbm(u,5.),m=fbm(u+.2,26.),g=vn(u,230.);float h=.6+.08*m+.04*g;vec3 c=vec3(.86,.85,.82)*(.76+.27*n+.09*m);vec2 q=fract(u*vec2(2.,2.));float j=min(min(q.x,1.-q.x),min(q.y,1.-q.y));float seam=1.-sm(0.,.008,j);c*=1.-.3*seam;h-=.2*seam;
 vec2 t=abs(fract(u*4.)-.5);float hole=1.-sm(.018,.026,length(t));c*=1.-.45*hole;h-=.3*hole;vec3 pc=cell(u,46.,1.);float pore=sm(.24,.12,pc.x)*step(.72,pc.z);c*=1.-.2*pore;h-=.12*pore;float k=crack(u+.13,5.,.009)*sm(.5,.7,vn(u+.6,4.));c*=1.-.4*k;h-=.15*k;float st=sm(.52,.8,fbm(u+.7,4.));c*=1.-.2*st;return vec4(c,h);}
vec4 bark(vec2 u){float v=fb3(vec2(u.x,u.y)+.02*vn(u,8.),6.);float r=0.,a=.55;vec2 s=vec2(22.,5.);for(int k=0;k<4;k++){vec2 p=u*s+vec2(vn(u,9.)*1.8,0.);vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);r+=a*mix(mix(h1(mod(i,s),512.),h1(mod(i+vec2(1,0),s),512.),f.x),mix(h1(mod(i+vec2(0,1),s),512.),h1(mod(i+vec2(1,1),s),512.),f.x),f.y);s*=2.;a*=.5;}float d=sm(.36,.58,r);vec3 c=mix(vec3(.30,.24,.18),vec3(.50,.41,.31),d)*(.75+.4*v);c=mix(c,vec3(.42,.46,.30),sm(.66,.8,v)*.35);return vec4(c,d*.8+.1*v);}
vec4 sand(vec2 u){float w=fbm(u,3.);float a=(u.y*11.+u.x*3.+w*1.7)*6.28318;float rip=pow(.5+.5*sin(a),1.6)*sm(.32,.62,fbm(u+.33,3.));float g=vn(u,256.),m=fbm(u+.6,30.);float peb=1.-sm(.10,.26,cell(u,34.,1.).x);peb*=step(.72,cell(u,34.,1.).z);vec3 c=vec3(.52)*(.82+.16*rip+.16*m+.16*g);c=mix(c,vec3(.5,.47,.44)*(.7+.5*g),peb);return vec4(c,.35+.28*rip+.12*m+.06*g+.35*peb);}
vec4 paving(vec2 u){vec3 q=cell(u+.006*vec2(vn(u,30.),vn(u+.4,30.)),9.,.72);float e=sm(.02,.12,q.y),n=fbm(u,20.),g=vn(u,210.);vec3 c=mix(vec3(.66,.61,.53),vec3(.88,.82,.72),q.z)*(.72+.35*n+.08*g);c=mix(vec3(.55,.47,.37)*(.8+.3*g),c,e);return vec4(c,.15+e*(.5+.15*q.z+.12*n));}
vec4 hay(vec2 u){float h=0.;vec3 c=vec3(.42,.31,.15);for(int k=0;k<4;k++){float a=float(k)*.7+.2;vec2 s=k%2==0?vec2(60.,7.):vec2(9.,52.);vec2 p=u*s+vn(u+float(k)*.2,5.)*vec2(2.2,2.2);vec2 i=floor(p),f=fract(p);float r=h1(mod(i,s)+float(k)*9.,512.);float w=k%2==0?f.x:f.y;float l=sm(0.,.3,w)*sm(1.,.7,w)*step(.35,r);float z=l*(.4+.18*float(k));if(z>h){h=z;c=mix(vec3(.62,.47,.22),vec3(.93,.80,.47),r)*(.6+.5*l);}}return vec4(c*(.85+.25*vn(u,8.)),h);}
vec4 shutter(vec2 u){float y=u.y*16.,f=fract(y);float s=sm(0.,.2,f)*(1.-.65*f);float n=fbm(u,6.),g=vn(u,180.);vec3 c=vec3(.52,.55,.54)*(.55+.62*s)*(.85+.25*n);float r=sm(.6,.8,fbm(u+.5,7.));c=mix(c,vec3(.42,.25,.15)*(.7+.5*g),r*.7);return vec4(c,.25+.6*s);}
vec4 bags(vec2 u){vec2 q=u*vec2(4.,11.);float row=floor(q.y);q.x+=mod(row,2.)*.5+.12*(h1(vec2(row,2.),11.)-.5);vec2 i=vec2(mod(floor(q.x),4.),mod(row,11.)),f=fract(q)-.5;float r=h1(i,44.);f.y+=.09*(vn(u,8.)-.5);float d=pow(pow(abs(f.x)*2.03,4.)+pow(abs(f.y)*2.02,2.6),.33);float b=sqrt(max(0.,1.-d*d));vec2 wv=u*190.;float weave=.5+.25*sin(wv.x*6.28318)+.25*sin(wv.y*6.28318);float n=fbm(u,12.);vec3 c=mix(vec3(.66,.58,.42),vec3(.83,.75,.57),r)*(.62+.42*b)*(.8+.3*n)*(.9+.14*weave);c*=mix(.34,1.,sm(0.,.4,b));float seam=1.-sm(.0,.03,abs(abs(f.x)-.43));c*=1.-.25*seam*step(.2,b);return vec4(c,.06+.8*b+.04*weave);}
vec4 grass(vec2 u){float h=.12+.12*fbm(u,14.);float tone=.40;for(int k=0;k<7;k++){float N=k==0?23.:k==1?37.:k==2?29.:k==3?47.:k==4?41.:k==5?61.:53.;vec2 p=(k%2==0?u:u.yx)*N+vec2(float(k)*3.71,float(k)*5.37)+.9*(vec2(vn(u+float(k)*.13,7.),vn(u.yx+float(k)*.29,7.))-.5);vec2 i=floor(p),f=fract(p)-.5;vec2 r=h2(i+float(k)*11.,N);float a=r.x*6.28318;vec2 d=vec2(cos(a),sin(a));float al=dot(f,d),ac=dot(f,vec2(-d.y,d.x))+.5*al*al*(r.y-.5);float l=sm(.09,.02,abs(ac))*sm(.5,.32,abs(al))*(.55+.45*(al+.5));float z=.25+l*(.35+.09*float(k));if(l>.05&&z>h){h=z;tone=mix(tone,.34+.34*r.y+.1*float(k)/6.,min(1.,l*2.));}}tone*=.8+.38*fbm(u+.7,6.);tone*=mix(.62,1.12,sm(.1,.75,h));return vec4(vec3(tone*.98,tone,tone*.9),h);}
vec4 dirt(vec2 u){float n=fbm(u,5.),m=fbm(u+.4,24.),g=vn(u,240.);float h=.28+.2*n+.12*m;float t=.42+.12*n+.08*m+.07*g;vec3 c=vec3(t);for(int k=0;k<3;k++){float s=k==0?11.:k==1?23.:47.;vec3 q=cell(u+float(k)*.17,s,1.);float R=.16+.2*fract(q.z*7.);float st=1.-sm(R*.55,R,q.x);st*=step(k==0?.9:k==1?.8:.66,q.z);float up=sqrt(max(0.,1.-pow(q.x/max(R,.01),2.)));c=mix(c,vec3(.36+.26*fract(q.z*13.))*(.6+.5*up),st);h=max(h,st*(.4+.4*up*(k==0?1.:.7)));}float k2=crack(u,7.,.02)*sm(.5,.7,fbm(u+.2,4.));c*=1.-.35*k2;return vec4(c*vec3(1.02,1.,.96),h-.1*k2);}
vec4 rock(vec2 u){vec2 w=u+.06*(vec2(fbm(u,4.),fbm(u+.5,4.))-.5);vec3 a=cell(w,4.,1.),b=cell(w+.3,9.,1.);float n=fbm(u,7.),m=fbm(u+.6,28.),g=vn(u,230.);float h=.2+.3*(1.-a.x)+.18*b.x+.3*n;float k=max(1.-sm(0.,.05,a.y),.7*(1.-sm(0.,.04,b.y)));h-=.16*k;vec3 c=vec3(.80,.78,.74)*(.5+.42*n+.16*m+.08*g+.12*a.z);c*=1.-.38*k;float li=sm(.6,.72,fbm(u+.13,11.));c=mix(c,vec3(.78,.77,.62),li*.28);return vec4(c,h+.05*m);}
vec4 cloth(vec2 u){vec2 w=u*140.*6.28318;float t=.5+.25*sin(w.x)+.25*sin(w.y);float fold=fb3(u*vec2(1.,1.),5.);float st=step(.5,fract(u.x*6.));vec3 c=mix(vec3(.93),vec3(.74,.73,.70),st)*(.78+.3*fold)*(.88+.16*t);float d=sm(.55,.8,fbm(u+.4,4.));c*=1.-.22*d;return vec4(c,.4+.25*fold+.12*t);}
vec4 mosaic(vec2 u){vec2 q=u*10.;vec2 i=floor(q),f=fract(q)-.5;float r=h1(i,10.);float e=max(abs(f.x),abs(f.y));float g=sm(.48,.44,e);vec2 k=abs(f);float star=min(max(k.x,k.y),(k.x+k.y)*.7071);float s=sm(.30,.27,star),in_=sm(.16,.13,star);vec3 c=mix(vec3(.93,.90,.82),vec3(.62,.80,.82),s);c=mix(c,vec3(.98,.78,.45),in_);c*=.8+.25*r;c=mix(vec3(.55,.5,.42),c,g);float n=fbm(u,9.);return vec4(c*(.8+.3*n),.25+.4*g+.05*n);}
vec4 rust(vec2 u){float n=fbm(u,6.),f=vn(u,150.);vec3 c=mix(vec3(.30,.17,.12),vec3(.50,.36,.28),n)*(.8+.35*f);c=mix(c,vec3(.52,.50,.47),sm(.58,.7,fbm(u+.3,5.)));return vec4(c,.45+.2*n+.06*f);}
vec4 worn(vec2 u){float n=fbm(u,7.),f=vn(u,150.);vec3 c=vec3(.75,.73,.69)*(.85+.2*n);c=mix(c,vec3(.50,.32,.18)*(.7+.5*f),sm(.52,.62,fbm(u+.2,6.)));return vec4(c,.5+.1*n);}
vec4 canvas(vec2 u){vec2 w=u*60.*6.28318;float t=.5+.25*sin(w.x)+.25*sin(w.y);return vec4(vec3(.74,.73,.69)*(.86+.18*t),.35+.3*t);}
vec4 ash(vec2 u){float n=fbm(u,6.),m=fbm(u+.4,24.);return vec4(vec3(.36,.33,.30)*(.6+.5*n+.4*m),.3+.25*n+.15*m);}
void main(){vec2 u=vUv;vec4 c;
 if(layer==0)c=metal(u);else if(layer==1)c=plaster(u);else if(layer==2)c=tiles(u,vec3(.72,.36,.22),vec3(.86,.50,.33),1.);else if(layer==3)c=stone(u);else if(layer==4)c=corrugated(u);else if(layer==5)c=planks(u);else if(layer==6)c=adobe(u);else if(layer==7)c=concrete(u);else if(layer==8)c=tiles(u,vec3(.36,.39,.43),vec3(.50,.53,.57),0.);else if(layer==9)c=bark(u);else if(layer==10)c=sand(u);else if(layer==11)c=paving(u);else if(layer==12)c=hay(u);else if(layer==13)c=shutter(u);else if(layer==14)c=bags(u);else if(layer==15)c=grass(u);else if(layer==16)c=dirt(u);else if(layer==17)c=rock(u);else if(layer==18)c=cloth(u);else if(layer==19)c=mosaic(u);else if(layer==20)c=rust(u);else if(layer==21)c=worn(u);else if(layer==22)c=canvas(u);else c=ash(u);
 PHOTO
 outColor=clamp(c,0.,1.);}
`;

// Encima de lo pintado va la foto: color en la mitad de arriba y relieve en la de abajo.
const PHOTO = `
 vec2 w=vec2(u.x,1.-u.y);vec2 px=1./vec2(textureSize(photo,0));
 vec4 fc=vec4(textureLod(photo,vec2(w.x,clamp(w.y*.5,px.y,.5-px.y)),0.).rgb,textureLod(photo,vec2(w.x,clamp(.5+w.y*.5,.5+px.y,1.-px.y)),0.).r);
 if(layer==14||layer==18){
  // Bolsas y telas: el dibujo queda y la trama es la de la lona de verdad.
  vec2 z=fract(u*(layer==14?5.:4.));z.y=clamp((1.-z.y)*.5,px.y,.5-px.y);vec3 t=textureLod(photo,z,0.).rgb/vec3(.745,.73,.69);float r=textureLod(photo,vec2(z.x,z.y+.5),0.).r-.5;
  c=vec4(c.rgb*mix(vec3(1.),t,1.25),c.a+r*.12);
 }else{
  // Grano fino, para que de cerca no se vea borrosa.
  float g=vn(u,512.)-.5;fc.rgb*=1.+.14*g;fc.a+=.02*g;
  // Las ondas del viento en la arena siguen siendo dibujadas.
  c=layer==10?vec4(fc.rgb*mix(vec3(1.),c.rgb/.528,.75),mix(fc.a,c.a,.6)):fc;
 }`;
// La misma para todos los materiales que la usan.
export const surfU = { value: null };
// Uno sobre el color medio de cada capa, en luz lineal. Antes se leía de la textura en cada píxel del suelo.
export const meanU = { value: Array.from({ length: COUNT }, () => new T.Vector3(1, 1, 1)) };
// En el celular, una cuenta corta en vez de tres potencias por píxel; la diferencia no llega al 3 %.
const QUICK = globalThis.matchMedia?.('(pointer: coarse)').matches;
const lin = (c) => (QUICK ? c * c * (c * 0.28 + 0.72) : c ** 2.2);
function means(renderer, tex) {
  const rt = new T.WebGLRenderTarget(COUNT, 1, { depthBuffer: false, minFilter: T.NearestFilter, magFilter: T.NearestFilter }),
    mat = new T.RawShaderMaterial({
      glslVersion: T.GLSL3,
      uniforms: { surf: { value: tex } },
      vertexShader: 'in vec3 position;void main(){gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader: 'precision highp float;precision highp sampler2DArray;uniform sampler2DArray surf;out vec4 o;void main(){o=textureLod(surf,vec3(.5,.5,floor(gl_FragCoord.x)),9.);}',
      depthTest: false,
      depthWrite: false,
    }),
    quad = new T.Mesh(new T.PlaneGeometry(2, 2), mat),
    scene = new T.Scene(),
    was = renderer.getRenderTarget(),
    auto = renderer.shadowMap.autoUpdate,
    px = new Uint8Array(COUNT * 4);
  quad.frustumCulled = false;
  scene.add(quad);
  renderer.shadowMap.autoUpdate = false;
  renderer.setRenderTarget(rt);
  renderer.render(scene, new T.Camera());
  renderer.readRenderTargetPixels(rt, 0, 0, COUNT, 1, px);
  renderer.setRenderTarget(was);
  renderer.shadowMap.autoUpdate = auto;
  meanU.value.forEach((v, i) => v.set(...[0, 1, 2].map((k) => 1 / Math.max(0.02, lin(px[4 * i + k] / 255)))));
  rt.dispose(), mat.dispose(), quad.geometry.dispose();
}
let shared = null;
// Pinta las capas una sola vez. size: lado en píxeles.
// sharp: cuántas muestras de más se leen en lo que se ve de refilón (el suelo). En el celular cuestan mucho.
export function surfaceArray(renderer, size, sharp = 8) {
  if (shared) return shared;
  const program = (body) =>
    new T.RawShaderMaterial({
      glslVersion: T.GLSL3,
      uniforms: { layer: { value: 0 }, photo: { value: null } },
      vertexShader: 'in vec3 position;in vec2 uv;out vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader: HEAD + BODY.replace('PHOTO', body),
      depthTest: false,
      depthWrite: false,
    });
  const rt = new T.WebGLArrayRenderTarget(size, size, COUNT, { depthBuffer: false, type: T.UnsignedByteType, format: T.RGBAFormat, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter });
  const tex = rt.texture;
  tex.wrapS = tex.wrapT = T.RepeatWrapping;
  tex.anisotropy = Math.min(sharp, renderer.capabilities.getMaxAnisotropy());
  tex.generateMipmaps = false;
  const mat = program('');
  const quad = new T.Mesh(new T.PlaneGeometry(2, 2), mat),
    scene = new T.Scene(),
    cam = new T.Camera(),
    was = renderer.getRenderTarget(),
    auto = renderer.shadowMap.autoUpdate;
  quad.frustumCulled = false;
  scene.add(quad);
  renderer.shadowMap.autoUpdate = false;
  for (let i = 0; i < COUNT; i++) {
    mat.uniforms.layer.value = i;
    // Los niveles de detalle se calculan una vez, con la última capa ya pintada.
    tex.generateMipmaps = i === COUNT - 1;
    renderer.setRenderTarget(rt, i);
    renderer.render(scene, cam);
  }
  renderer.setRenderTarget(was);
  renderer.shadowMap.autoUpdate = auto;
  mat.dispose();
  means(renderer, tex);
  track(photographs(renderer, rt, quad, scene, cam, program(PHOTO)).then(() => means(renderer, tex)));
  return (shared = surfU.value = tex);
}

// Pone las fotos, de a una por vez para no trabar la partida.
async function photographs(renderer, rt, quad, scene, cam, mat) {
  const todo = Object.keys(LAYER_PHOTO)
    .map(Number)
    .sort((a, b) => (b === 22) - (a === 22) || a - b);
  const tex = new T.Texture();
  tex.generateMipmaps = false;
  tex.flipY = false;
  tex.minFilter = tex.magFilter = T.LinearFilter;
  const put = (layers, last) => {
    quad.material = mat;
    mat.uniforms.photo.value = tex;
    const was = renderer.getRenderTarget(),
      auto = renderer.shadowMap.autoUpdate;
    renderer.shadowMap.autoUpdate = false;
    layers.forEach((l, i) => {
      mat.uniforms.layer.value = l;
      rt.texture.generateMipmaps = last && i === layers.length - 1;
      renderer.setRenderTarget(rt, l);
      renderer.render(scene, cam);
    });
    rt.texture.generateMipmaps = false;
    renderer.setRenderTarget(was);
    renderer.shadowMap.autoUpdate = auto;
  };
  for (const [i, l] of todo.entries()) {
    const image = await openPhoto(LAYER_PHOTO[l]);
    // dispose: cada foto puede tener otro tamaño.
    tex.dispose();
    tex.image = image;
    tex.needsUpdate = true;
    put(l === 22 ? [22, 14, 18] : [l], i === todo.length - 1);
    image.close?.();
    gastar(LAYER_PHOTO[l]);
    await new Promise((ok) => setTimeout(ok, 8));
  }
  tex.dispose();
  mat.dispose();
  quad.geometry.dispose();
}

// Trozos de shader que comparten el suelo, las construcciones, los troncos y las rocas.
export const SURF_PARS = `
precision highp sampler2DArray;
uniform sampler2DArray surf;
const float SURF_SIZE[${COUNT}]=float[${COUNT}](${SIZES.map((s) => s.toFixed(2)).join(',')});
vec3 surfLin(vec3 c){return ${QUICK ? 'c*c*(c*.28+.72)' : 'pow(c,vec3(2.2))'};}
`;
