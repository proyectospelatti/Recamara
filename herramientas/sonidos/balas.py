"""Balas que pasan cerca, calculadas: el chasquido es la onda de choque en N y sus rebotes; el silbido, aire turbulento con el
corrimiento Doppler de algo que pasa a esa distancia. Escribe .mp3 en la carpeta actual."""
import numpy as np, subprocess, wave
from scipy.signal import butter, sosfilt
SR=44100; R=np.random.default_rng(17)
def filt(x,kind,f,o=2): return sosfilt(butter(o,np.array(f)/(SR/2) if np.ndim(f) else f/(SR/2),kind,output='sos'),x)
def save(n,x,pk=.92):
    x=x-np.mean(x); x=np.tanh(x/np.max(np.abs(x))*1.5)/np.tanh(1.5)*pk
    f=int(.012*SR); x[-f:]*=np.linspace(1,0,f); y=(x*32767).astype('<i2')
    w=wave.open(n+'.wav','wb');w.setnchannels(1);w.setsampwidth(2);w.setframerate(SR);w.writeframes(y.tobytes());w.close()
    subprocess.run(['ffmpeg','-y','-loglevel','error','-i',n+'.wav','-ac','1','-ar','44100','-b:a','80k',n+'.mp3'],check=True)
def nwave(L,at,ms,amp):
    x=np.zeros(L);n=max(4,int(ms/1000*SR));i=int(at*SR);t=np.linspace(1,-1,n);x[i:i+n]=t*amp;return x
def crack(i,near):
    L=int(.32*SR);at=.004;x=nwave(L,at,R.uniform(.26,.42),1.0)
    for k in range(4):  # rebotes en el piso y lo que haya cerca
        d=R.uniform(.0025,.02)*(1+k*.7);x+=filt(nwave(L,at+d,R.uniform(.3,.7),R.choice([-1,1])*.55/(1+k)),'low',R.uniform(4500,8000))
    t=np.arange(L)/SR-at;on=(t>0)
    n=R.standard_normal(L)
    x+=filt(n,'high',R.uniform(1500,2400))*np.exp(-np.maximum(t,0)/R.uniform(.007,.013))*on*(.5 if near else .3)
    x+=filt(R.standard_normal(L),'band',[600,3200])*np.exp(-np.maximum(t,0)/R.uniform(.035,.07))*on*(.2 if near else .12)
    x+=np.sin(2*np.pi*R.uniform(150,240)*t)*np.exp(-np.maximum(t,0)/.011)*on*(.5 if near else .15)
    if not near: x=filt(x,'low',R.uniform(5200,7000))
    return x
def zip_(hi,lo,wide,tail,whistle,flutter,air):
    L=int((.12+tail*4.2+.05)*SR);t=np.arange(L)/SR-.12
    fc=lo+(hi-lo)*(.5-np.arctan(t/wide)/np.pi)
    env=np.where(t<0,1/(1+(t/(wide*1.1))**2)**1.25,1/(1+(t/tail)**2)**1.15)
    # ruido por una banda que baja con el Doppler (filtro de estado variable)
    n=R.standard_normal(L);lo1=bp=0.;out=np.zeros(L);q=R.uniform(.5,.85)
    for i in range(L):
        f=2*np.sin(np.pi*min(fc[i],9000)/SR)
        lo1+=f*bp;h=n[i]-lo1-q*bp;bp+=f*h;out[i]=bp
    x=out*env
    ph=2*np.pi*np.cumsum(fc*.62*(1+.012*filt(R.standard_normal(L),'low',60)*8))/SR
    x+=whistle*np.sin(ph)*env**1.4*np.std(out)*2.4
    if flutter: x*=1+.75*np.sin(2*np.pi*np.cumsum(flutter*(.6+.4*(fc-lo)/(hi-lo)))/SR)
    x+=air*filt(R.standard_normal(L),'band',[250,900])*env*1.1
    return x
for i in range(5): save(f'bala-seca-{i+1}',crack(i,True))
for i in range(3): save(f'bala-lejos-{i+1}',crack(i,False),.8)
Z=[(7200,1500,.020,.045,.0,0,.2),(6400,1100,.028,.075,.18,0,.3),(8200,2100,.014,.035,.0,0,.1),(5600,900,.034,.095,.3,0,.4),(6900,1300,.022,.06,.1,95,.3),(6000,1700,.026,.05,.35,0,.15),(7600,1000,.018,.085,.0,140,.35)]
for i,z in enumerate(Z): save(f'bala-roza-{i+1}',zip_(*z))
S=[(3600,700,.040,.08,.12,0,.6),(3100,850,.050,.07,.0,0,.7),(3900,600,.034,.10,.22,70,.5)]
for i,z in enumerate(S): save(f'bala-lenta-{i+1}',zip_(*z),.8)
