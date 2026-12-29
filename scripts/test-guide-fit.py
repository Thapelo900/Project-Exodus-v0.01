from pathlib import Path
exec((Path('scripts/fit-guide.py').read_text().split('g,data=load(folder')[0]).replace('Path(__file__).resolve().parents[1]','Path.cwd()'))
g,data=load(folder/'patrolOnyx_upper_body.glb')
assert names(g)==target
bind=array(g,data,g['skins'][0]['inverseBindMatrices']).reshape(-1,4,4).transpose(0,2,1)
refbind=array(ref,buf,ref['skins'][0]['inverseBindMatrices']).reshape(-1,4,4).transpose(0,2,1)
head=target.index('Avatar_Head')
pivot=np.linalg.inv(refbind[head])[:3,3]
print('head',head,pivot)
pts=[]
for p in g['meshes'][0]['primitives']:
 a=p['attributes'];idx=array(g,data,p['indices']).ravel()
 j=array(g,data,a['JOINTS_0'])[idx]
 w=array(g,data,a['WEIGHTS_0'])[idx]
 pos=array(g,data,a['POSITION'])[idx]
 assert np.allclose(w.sum(1),1,atol=.001)
 if g['materials'][p['material']]['name']=='Carbon':assert abs(pos[:,0]).max()<.4
 mask=(w*(j==head)).sum(1)>.999
 if mask.any():pts.extend(pos[mask])
pts=np.array(pts)
assert len(pts)>1000
for angle in [-60,0,60]:
 c,s=np.cos(np.radians(angle)),np.sin(np.radians(angle))
 rot=np.array([[c,0,s],[0,1,0],[-s,0,c]])
 world=np.linalg.inv(refbind[head])
 world[:3,:3]=rot@world[:3,:3]
 actual=(world@bind[head]@np.c_[pts,np.ones(len(pts))].T).T[:,:3]
 error=np.max(abs(actual-((pts-pivot)@rot.T+pivot)))
 print(angle,'degrees, max head tracking error',error)
 assert error<.001
print('all passed')
