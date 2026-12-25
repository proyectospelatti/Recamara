# Bocinas eléctricas: dos diafragmas (grave y agudo) que golpean contra un tope, por eso suenan llenas de armónicos, más la
# resonancia de la trompeta y el eco del aire libre. python3 herramientas/sonidos/bocinas.py
import numpy as np,subprocess,os
R=44100
D=os.path.join(os.path.dirname(__file__),'../../src/sonidos')
def reed(f,n,seed,bright):
    r=np.random.default_rng(seed);t=np.arange(n)/R
    # Arranca apenas más bajo y tiembla un poco: la bobina tarda en tomar el ritmo.
    w=f*(1-.05*np.exp(-t/.018)+.0016*np.interp(t,np.linspace(0,n/R,24),r.normal(0,1,24)));ph=2*np.pi*np.cumsum(w)/R
    x=np.zeros(n)
    for k in range(1,60):
        if k*f>15000:break
        a=k**-.75*np.exp(-k*f/bright)
        # Resonancias de la trompeta
        for c,b,g in((f*3.1,f*.9,1.6),(2350,520,2.6),(3600,700,1.5)):a*=1+g*np.exp(-((k*f-c)/b)**2)
        x+=a*np.sin(k*ph+r.uniform(0,6.28))
    return np.tanh(x/np.abs(x).max()*2.2)
def horn(name,fs,dur,bright,tail=.35,gap=None):
    n=int((dur+tail)*R);t=np.arange(n)/R;x=sum(reed(f,n,i+7,bright)*(1-.12*i) for i,f in enumerate(fs))
    e=np.clip(t/.012,0,1)*np.where(t<dur,1,np.exp(-(t-dur)/.018))
    if gap:e*=np.where((t>gap[0])&(t<gap[1]),np.exp(-np.minimum(t-gap[0],gap[1]-t)/.012),1)
    x=x*e;r=np.random.default_rng(3);ir=np.zeros(int(.5*R));ir[0]=1
    for d,g in((.021,.2),(.047,.13),(.083,.09),(.131,.06)):ir[int(d*R)]+=g
    m=len(ir);ir+=r.normal(0,1,m)*np.exp(-np.arange(m)/R/.09)*.006
    y=np.fft.irfft(np.fft.rfft(x,2*n)*np.fft.rfft(ir,2*n))[:n];y*=np.clip((n-np.arange(n))/(.05*R),0,1);y/=np.abs(y).max()*1.12
    subprocess.run(['ffmpeg','-v','error','-y','-f','f32le','-ar',str(R),'-ac','1','-i','-','-b:a','80k',f'{D}/bocina-{name}.mp3'],input=y.astype(np.float32).tobytes(),check=True)
horn('auto',(415,522),.5,5200)
horn('camion',(233,311,392),.75,3600,.45)
horn('cuatri',(610,),.32,6500,.22)
horn('tanque',(155,196,233),.85,2600,.5)
