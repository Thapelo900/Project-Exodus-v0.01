import numpy as n,wave
files={"viper":"C:/Users/ntlab/Documents/Exodus-SFX/music-1s-0592ebf30224.wav","spectre":"C:/Users/ntlab/Documents/Exodus-SFX/music-1.6s-2f05628918aa.wav","nova":"C:/Users/ntlab/Documents/Exodus-SFX/music-1s-810e102268ac.wav","talon":"C:/Users/ntlab/Documents/Exodus-SFX/music-1s-bb5f150e30ee.wav","arc":"C:/Users/ntlab/Documents/Exodus-SFX/music-1s-e4c2ef6683ed.wav","hit":"C:/Users/ntlab/Documents/Exodus-SFX/music-1s-c07c63d40e94.wav","metal":"C:/Users/ntlab/Documents/Exodus-SFX/music-1s-d90659b801f0.wav"}
def save(path,a):
 with wave.open(path,'wb') as f:
  f.setparams((1,2,48000,0,'NONE',''))
  f.writeframes((n.clip(a,-1,1)*32767).astype('<i2').tobytes())
raw=[]
for k,p in files.items():
 f=wave.open(p);assert f.getframerate()==48000
 x=n.frombuffer(f.readframes(f.getnframes()),dtype='<i2').reshape(-1,2).mean(1)/32768
 raw.append(x)
 env=n.max(abs(x.reshape(-1,2400)),axis=1)
 print(k,' '.join(str(round(float(e/env.max()*9))) for e in env))
save('C:/Users/ntlab/Documents/Exodus-SFX/raw.wav',n.concatenate(raw))
import subprocess
from pathlib import Path
directory=Path(next(iter(files.values()))).parent
def clean(a):
 a=a/(abs(a).max()+1e-9)
 start=max(0,n.argmax(abs(a)>.065)-96)
 return a[start:]
def pitch(a,r,t):
 return n.interp(t*r*48000,n.arange(len(a)),a,right=0)
final=[]
for k,x,r,bass,tail,layer in zip(files,raw,[1.25,.94,.83,.89,1.45,1,.98],[116,62,69,83,96,90,140],[.17,1.2,.52,.44,.435,.21,.32],[.78,.25,.86,.8,.43,0,0]):
 t=n.arange(round(tail*48000))/48000
 a=pitch(clean(x),r,t)
 if layer:
  a+=layer*pitch(clean(raw[1]),{'viper':1.58,'spectre':.67,'nova':.82,'talon':1.16,'arc':1.34}[k],t)*n.exp(-t*(17 if k=='viper' else 6))
  a+=.42*n.sin(2*n.pi*bass*(t+.007*(1-n.exp(-125*t))))*n.exp(-t*28)
 if k=='arc':a+=.65*pitch(clean(x)[5600:],1.55,t)
 a=n.tanh(a*2.05)*n.minimum(1,t*1800)*n.minimum(1,(tail-t)/min(.08,tail*.24))
 a*=.85/abs(a).max()
 name={'metal':'metal-hit','hit':'mutant-hit'}.get(k,k+'-shot')
 path=directory/(name+'.wav')
 save(str(path),a)
 subprocess.run(['ffmpeg','-v','error','-y','-i',str(path),'-b:a','160k','assets/Audio/User/'+name+'.mp3'],check=True)
 final.extend([a,n.zeros(16000)])
save(str(directory/'Exodus-Sound-Preview.wav'),n.concatenate(final))
