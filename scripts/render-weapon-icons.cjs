const fs=require('fs'),{PNG}=require('pngjs')
// First-person render from the actual skinned mesh at bind pose.
for(const name of ['Pistol','Shotgun','Rifle']){
 const buf=fs.readFileSync('assets/Models/FPS/FPS_'+name+'.glb'),end=20+buf.readUInt32LE(12)
 const g=JSON.parse(buf.subarray(20,end)),m=g.meshes[0].primitives[0]
 function read(id){
  const a=g.accessors[id],v=g.bufferViews[a.bufferView],T={5126:Float32Array,5121:Uint8Array,5123:Uint16Array,5125:Uint32Array}[a.componentType]
  return new T(buf.buffer,buf.byteOffset+end+8+v.byteOffset,v.byteLength/T.BYTES_PER_ELEMENT)
 }
 const {POSITION:p,JOINTS_0:j,NORMAL:n,TEXCOORD_0:uv,WEIGHTS_0:weights}=Object.fromEntries(Object.entries(m.attributes).map(([k,i])=>[k,read(i)]))
 const v=g.bufferViews[g.images[0].bufferView],tex=PNG.sync.read(buf.subarray(end+8+v.byteOffset,end+8+v.byteOffset+v.byteLength))
 const [a,b,c,d]=g.nodes[2].rotation
 function local(x,y,z){
  const l=2*(a*x+b*y+c*z)
  return [(2*d*d-1)*x+a*l-2*d*(b*z-c*y),(2*d*d-1)*y+b*l-2*d*(c*x-a*z),(2*d*d-1)*z+c*l-2*d*(a*y-b*x)]
 }
 const pts=[],ids=read(m.indices)
 const W=768,H=384,img=new PNG({width:W,height:H}),depth=new Float32Array(W*H).fill(-Infinity)
 const sleeve={}
 for(const channel of g.animations[0].channels){
  const node=g.nodes[channel.target.node]
  if(channel.target.path!=='translation'||!node.name.startsWith('Sleeve.'))continue
  const vals=read(g.animations[0].samplers[channel.sampler].output)
  const [x,y,z]=node.translation.map((v,i)=>vals[i]-v),l=2*(a*x+b*y+c*z)
  sleeve[channel.target.node]=[(2*d*d-1)*x+a*l+2*d*(b*z-c*y),(2*d*d-1)*y+b*l+2*d*(c*x-a*z),(2*d*d-1)*z+c*l+2*d*(a*y-b*x)]
 }
 for(let i=0;i<p.length/3;i++){
  const delta=sleeve[2+j[4*i+1]]||[0,0,0]
  const [x,y,z]=[0,1,2].map(k=>p[3*i+k]+delta[k]*weights[4*i+1])
  const [nx,ny,nz]=n.subarray(i*3,i*3+3)
  const pistol=name==='Pistol',distance=z+.18,zoom=(pistol?970:765)/distance
  pts[i]=[(pistol?188:203)-zoom*x,(pistol?60:82)-zoom*y,-distance,uv[i*2],uv[i*2+1],Math.max(.66,1.24+ny*.72+nx*.58-nz*.38)]
 }
 for(let i=0;i<ids.length;i+=3){
  const A=pts[ids[i]],B=pts[ids[i+1]],C=pts[ids[i+2]]
  if(!A||!B||!C)continue
  const u=B[0]-A[0],v=B[1]-A[1],r=C[0]-A[0],s=C[1]-A[1],det=u*s-v*r
  if(Math.abs(det)<1e-7)continue
  for(let y=Math.max(0,Math.ceil(Math.min(A[1],B[1],C[1])));y<H&&y<=Math.max(A[1],B[1],C[1]);y++)
   for(let x=Math.max(0,Math.ceil(Math.min(A[0],B[0],C[0])));x<W&&x<=Math.max(A[0],B[0],C[0]);x++){
    const h=((x-A[0])*s-(y-A[1])*r)/det,k=((y-A[1])*u-(x-A[0])*v)/det
    if(h<0||k<0||h+k>1)continue
    const at=t=>A[t]*(1-h-k)+B[t]*h+C[t]*k,l=y*W+x
    if(at(2)<depth[l])continue
    depth[l]=at(2)
    const ix=(Math.floor(at(3)*512)+512*Math.floor(at(4)*512))*4
    for(let ch=0;ch<3;ch++)img.data[l*4+ch]=Math.min(255,tex.data[ix+ch]*at(5)+5)
    img.data[l*4+3]=255
   }
 }
 const icon=new PNG({width:256,height:128})
 for(let y=0;y<128;y++)for(let x=0;x<256;x++){
  const sums=[0,0,0,0]
  for(let a=0;a<3;a++)for(let b=0;b<3;b++)for(let k=0;k<4;k++)sums[k]+=img.data[((y*3+a)*W+x*3+b)*4+k]
  if(sums[3])for(let k=0;k<4;k++)icon.data[(y*256+x)*4+k]=Math.round(k===3?sums[k]/9:sums[k]*255/sums[3])
 }
 fs.writeFileSync('Images/ui/onyx-'+name.toLowerCase()+'.png',PNG.sync.write(icon))
}
