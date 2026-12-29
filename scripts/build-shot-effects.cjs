const fs=require('fs'),{PNG}=require('pngjs')
// Revolved spent casings, model units in metres, open neck and recessed primer.
for(const name of ['Rifle','Pistol','Shotgun']){
 const shell=name==='Shotgun',rifle=name==='Rifle',r=shell?.010:rifle?.0059:.005,l=shell?.062:rifle?.045:.019
 const neck=rifle?.63:.97
 const rings=[[0,0,2],[.28,0,1],[.3,.009,2],[.37,.009,2],[.4,0,0],[1.05,0,0],[1.05,.046,0],[.88,.05,2],[.88,.09,0],[1,.11,0],[1,.24,0],[.99,.25,shell?3:0],[.97,.72,shell?3:0],[neck,.82,shell?3:0],[neck,1,shell?3:0],[neck-.085,1,1],[neck-.085,.77,2],[0,.76,2]]
 const g={asset:{version:'2.0'},scene:0,scenes:[{nodes:[0]}],nodes:[{mesh:0}],meshes:[{primitives:[]}],bufferViews:[],accessors:[],materials:[]},chunks=[]
 let len=0
 function add(a){const b=Buffer.from(new Float32Array(a).buffer)
 const bufferView=g.bufferViews.push({buffer:0,byteOffset:len,byteLength:b.length})-1;len+=b.length;chunks.push(b)
 const axes=[0,1,2].map(i=>a.filter((_,k)=>k%3===i))
 return g.accessors.push({bufferView,componentType:5126,count:a.length/3,type:'VEC3',min:axes.map(v=>Math.min(...v)),max:axes.map(v=>Math.max(...v))})-1}
 for(const [material,rgb] of [[.86,.49,.13],[.75,.63,.4],[.05,.025,.013],[.65,.008,.01]].entries()){
  const pos=[],norm=[]
  for(let k=1;k<rings.length;k++){
   const [a,y]=rings[k-1],[b,z,m]=rings[k];if(m!==material)continue
   const dr=(b-a)*r,dy=(z-y)*l,h=Math.hypot(dr,dy)
   for(let i=0;i<20;i++)for(const [end,t] of [[0,i],[1,i],[1,i+1],[0,i],[1,i+1],[0,i+1]]){
    const theta=t*Math.PI/10,x=Math.cos(theta),q=Math.sin(theta),R=(end?b:a)*r
    pos.push(x*R,((end?z:y)-.5)*l,q*R);norm.push(x*dy/h,-dr/h,q*dy/h)
   }
  }
  if(!pos.length)continue
  g.materials.push({pbrMetallicRoughness:{baseColorFactor:[...rgb,1],metallicFactor:material===3?.1:.72,roughnessFactor:.32},emissiveFactor:rgb.map(x=>x*.14)})
  g.meshes[0].primitives.push({attributes:{POSITION:add(pos),NORMAL:add(norm)},material})
 }
 g.buffers=[{byteLength:len}]
 const json=Buffer.from(JSON.stringify(g)),pad=Buffer.alloc((4-json.length%4)%4,32),head=Buffer.alloc(20),bin=Buffer.alloc(8)
 head.write('glTF');head.writeUInt32LE(2,4);head.writeUInt32LE(28+json.length+pad.length+len,8);head.writeUInt32LE(json.length+pad.length,12);head.write('JSON',16);bin.writeUInt32LE(len);bin.write('BIN',4)
 fs.writeFileSync('assets/Models/FPS/Spent'+name+'.glb',Buffer.concat([head,json,pad,bin,...chunks]))
 const im=new PNG({width:128,height:128})
 for(let y=0;y<128;y++)for(let x=0;x<128;x++){
  const u=(x-63.5)/64,v=(y-63.5)/64,t=Math.atan2(v,u),d=Math.hypot(u,v)
  const rays=Math.pow(Math.max(0,Math.cos((shell?9:rifle?6:5)*t+.28*Math.sin(13*t))),5)
  const noise=.88+.12*Math.sin(17*t+d*22)*Math.cos(11*t-d*31)
  const flame=d/(noise*(.22+.105*Math.cos(3*t)+.56*rays+.08*Math.cos(7*t)))
  const i=(y*128+x)*4
  im.data[i]=255;im.data[i+1]=Math.max(80,255-310*d);im.data[i+2]=Math.max(8,255-790*d)
  im.data[i+3]=Math.min(255,Math.round(255*(Math.exp(-flame*flame*2)+.53*Math.exp(-d*d*8))*Math.min(1,(1-d)*5))) 
  if(d>=1)im.data[i+3]=0
 }
 fs.writeFileSync('Images/ui/flash-'+name.toLowerCase()+'.png',PNG.sync.write(im))
}
