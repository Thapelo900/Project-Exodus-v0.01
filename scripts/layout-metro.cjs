const fs=require('fs'),ts=require('typescript')
const modules={'@dcl/sdk/math':{Vector3:{create:(x,y,z)=>({x,y,z})}}}
function load(name){
 if(!modules[name]){
  const code=ts.transpileModule(fs.readFileSync('src/shared/'+name+'.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText
  Function('require','exports',code)(load,modules[name]={})
 }
 return modules[name]
}
const cfg=load('./config'),nav=load('./groundNavigation'),{districts}=load('./districtDetails')
const objects=[],important=[...cfg.WORLD_LOOT_SPAWNS,...cfg.PANDORA_BOX_SPAWNS]
for(const [x,z,a,b] of Object.values(load('./pickupSites').archiveSites))important.push({x,z},{x:a,z:b})
// Reserve full projected footprints on the deck and 18 metres past each landing.
function landing(x,z,w,d){
 return cfg.MUTANT_BRIDGES.some(({a,b})=>{
  const l=Math.hypot(b.x-a.x,b.z-a.z),u=(b.x-a.x)/l,v=(b.z-a.z)/l
  const along=(x-a.x)*u+(z-a.z)*v,side=(x-a.x)*v-(z-a.z)*u
  return Math.abs(along-l/2)<l/2+12+(Math.abs(u)*w+Math.abs(v)*d)/2&&Math.abs(side)<5+(Math.abs(v)*w+Math.abs(u)*d)/2
 })
}
const themes=[[],['Hospital','Mall','Offices','Habitat','Spire','Offices'],['Stand'],['Ruin'],['Refinery','Warehouse','Refinery'],['Warehouse','DockCrane'],['Camp','Camp','Watchtower'],['Warehouse','Watchtower'],['BeachBar']]
for(const [index,[cx,cz]] of [...districts,[336,384]].entries()){
 const base=index===7,safe=index===0,beach=index===8,city=index===1
 const start=objects.length
 function add(kind,dx,dz,w,h,d,hp,scale=1,yaw=0){
  const x=cx+dx+(beach&&['Street','Junction'].includes(kind)?4:0),z=cz+dz
  if(kind==='Street'||kind==='Junction'){
   w=d=10
   if(objects.some(p=>p.x===x&&p.z===z))return
  }
  if(!nav.islandAt(x,z)||cfg.isOnMutantBridge({x,z}))return
  if((hp||kind==='Sand'||kind==='Street'||kind==='Junction')&&Math.abs(x-345)<10+w/2&&Math.abs(z-360)<3+d/2)return
  if(kind==='Street'||kind==='Junction'){
   if(base&&z===350||index===4&&x===290&&z===344)return
   if(landing(x,z,w,d))return
   for(const a of [-1,1])for(const b of [-1,1])if(!nav.islandAt(x+a*w/2,z+b*d/2))return
   if(index===3&&z>326)return
  }
  if(kind==='Sand'&&objects.some(p=>['Street','Junction'].includes(p.kind)&&Math.abs(x-p.x)<10&&Math.abs(z-p.z)<10))return
  if(hp&&!['Lamp','BusStop','Taxi','Kiosk'].includes(kind)&&objects.some(p=>
    ['Street','Junction'].includes(p.kind)&&Math.abs(p.x-x)<(p.w+w)/2&&Math.abs(p.z-z)<(p.d+d)/2))return
  if((kind==='Street'||kind==='Sand'||hp)&&x>315&&z>342&&z<380){
   for(let a=-w/2;a<=w/2;a++)for(let b=-d/2;b<=d/2;b++)if(!nav.islandAt(x+a,z+b))return
  }
  if(hp&&Math.abs(x-113)<5+w/2&&Math.abs(z-338)<20+d/2)return
  if(hp){
   if(landing(x,z,w,d)||base&&Math.abs(dx)<23+w/2&&Math.abs(dz)<23+d/2)return
   for(const sx of [-1,1])for(const sz of [-1,1])if(!nav.islandAt(x+sx*w/2,z+sz*d/2))return
   if(important.some(p=>Math.abs(x-p.x)<w/2+1&&Math.abs(z-p.z)<d/2+1))return
   if(objects.some(p=>p.hp>0&&Math.abs(x-p.x)<(w+p.w)/2+.5&&Math.abs(z-p.z)<(d+p.d)/2+.5))return
  }
  const y=+(cfg.mutantSurfaceY({x,z})+((kind==='Street'||kind==='Junction')?.065:kind==='Garden'||kind==='Sand'?.045:-.025)).toFixed(2)
  objects.push({kind,x,y,z,w,h,d,hp:safe?0:hp,scale,yaw})
  return true
 }
 if(safe)for(const side of [-1,1])for(let j=-3;j<=3;j++){
  add('Street',side*30,j*10,9,.1,10,0)
  if(Math.abs(j)<3)add('Street',j*10,side*30,10,.1,9,0,1,90)
 }
 if(!safe){
  const n=[0,5,4,4,4,4,4,4,2][index]
  const lanes=city?[-40,-20,0,20,40]:base?[-30,30]:index===2?[-20,20]:beach?[0]:[0,20,-20]
  for(const side of lanes)for(let i=-n;i<=n;i++){
   const a=i*10
   if(Math.hypot(a,side)>[0,59,49,43,49,49,49,44,23][index])continue
   if(index===4&&side>0&&a>30)continue
   if(lanes.includes(a)&&(index!==6||side===0))add('Junction',side,a,10,.1,10,0)
   else if(index!==6||side===0)add('Street',side,a,9,.1,10,0)
   if(!lanes.includes(a)||index===6&&a!==0)add('Street',a,side,10,.1,9,0,1,90)
  }
  if(index===6)for(const x of [-40,40])for(const z of [-10,10])add('Street',x,z,10,.1,10,0)
  if(index===5)for(const z of [-10,10])add('Street',40,z,10,.1,10,0)
  if(base)for(const side of [-1,1])for(const a of [-20,20]){
   add('Street',side*30,a,10,.1,10,0)
   add('Street',a,side*30,10,.1,10,0,1,90)
  }
  if(base)for(const x of [-42,42])for(const z of [-18,18])add(x<0?'Watchtower':'Warehouse',x,z,10,10,10,200)
  if(beach)for(const [x,z] of [[-6,10],[-6,-10],[14,10],[-16,-10],[20,12],[10,19],[-15,15]])if(add('BeachBar',x,z,10,10,10,200))break
  let count=0
  for(const r of [10,30,50])for(let x=-r;x<=r;x+=20)for(let z=-r;z<=r;z+=20){
   if(Math.max(Math.abs(x),Math.abs(z))!==r||Math.hypot(x,z)>(city?60:beach?24:48))continue
   if(base||beach||index===2&&(r!==30||Math.abs(x)===Math.abs(z))||index===4&&x>30||city&&x===10&&z===10)continue
   if(index===6&&r===10&&x*z>0||index===3&&x===10&&z<0)continue
   let k=themes[index][count%themes[index].length]
   if(index===5)k=x===30?'DockCrane':'Warehouse'
   let height=[0,k==='Mall'?17:k==='Hospital'?32:28+count*17%38,12,7+count*7%15,k==='Warehouse'?10:24, k==='DockCrane'?19:10,10,10,10][index]
   let angle=index===2?(Math.abs(x)>Math.abs(z)?(x>0?90:270):(z>0?0:180)):90*(count%4)
   if(add(k,x,z,10,height,10,200,1,angle))count++
  }
  if(index===5){
   for(const x of [38,46])for(const z of [-27,-14,-5,5,14,27]){
    add((x+z)%3?'Freight':'ColdStore',x,z,6.1,2.6,2.45,90)
   }
   for(const z of [-10,10])add('Street',50,z,10,.1,9,0,1,90)
  }
  if(city){
   add('Garden',10,10,12,.1,12,0)
   for(const x of [-30,-10,10,30])for(const z of [-20,0,20]){
    add('Taxi',x,z+2,4.4,1.55,1.9,70,1,x<0?180:0)
    add('BusStop',x,z-4,4,2.8,1.6,40)
   }
  }
  if(beach)for(let a=-2;a<=2;a++)for(let b=-2;b<=2;b++){
   if(Math.hypot(a,b)<2.7)add('Sand',10*a,10*b,10,.1,10,0)
  }
  for(const sx of [-1,1])for(const sz of [-1,1]){
   add('Cargo',sx*7,sz*8,1.8,1.3,1.45,42)
   add('Lamp',sx*5,sz*17,.35,5.6,.35,24)
   add('Screen',sx*10,sz*16,6,3,.14,1)
   if(city||index===5||base)add('Kiosk',sx*26,sz*16,2.8,3,2.2,55)
   if([3,5,6].includes(index))for(let j=0;j<4;j++)add('Cargo',sx*(16+j*2.5),sz*25,1.8,1.3,1.45,42)
  }
 }
 for(const [x,z] of [[5,6],[6,6],[-6,6],[6,-6],[-6,-6],[15,5],[-15,5],[0,12],[0,-12],[20,8]])if(add('Standard',safe?x*4:x,base?24:safe?z*4:z,.38,6.9,.38,36))break
 for(let i=0;i<46;i++){
  const a=i*2.4+index,r=(beach?13:city?43:34)+(i*7)%13
  const x=city&&i<5?10+Math.round(4*Math.sin(a)):Math.round(r*Math.sin(a))
  const z=city&&i<5?10+Math.round(4*Math.cos(a)):Math.round(r*Math.cos(a))
  if(Math.abs(x)<6||Math.abs(z)<6||safe&&z>12&&x>12||base&&Math.max(Math.abs(x),Math.abs(z))<26||index===4&&x>35||index===5&&x>20)continue
  const scale=.77+(i%7)*.115
  if(!beach&&index!==5&&i%2===0&&!landing(cx+x,cz+z,6,6)&&!objects.some(p=>Math.abs(cx+x-p.x)<p.w/2+1&&Math.abs(cz+z-p.z)<p.d/2+1))add('Meadow',x,z,6,.42,6,0,1,i*17)
  add(beach?'Palm':i%3?'Pine':'Canopy',x,z,.64,7*scale,.64,48,scale,i*47)
 }
 // Shelter belts and lookouts on the added headlands, clear of the old mission core.
 const groves=[[[54,67],[93,166],[37,139]],[],[[188,49],[265,36]],[[65,301],[105,243]],[[250,427]],[],[[417,58],[443,103],[368,161]],[[72,395],[123,433]],[[353,402],[366,379]]]
 for(const [gx,gz] of groves[index]){
  for(let j=0;j<6;j++){
   const a=j*2.4+gx,r=2+j*1.12,dx=Math.round(gx+r*Math.cos(a))-cx,dz=Math.round(gz+r*Math.sin(a))-cz
   if(add(beach?'Palm':j%3?'Pine':'Canopy',dx,dz,.64,7,.64,48,.8+j*.07,j*51)&&j%2===0)add('Meadow',dx,dz,6,.42,6,0)
  }
 }
 console.log(index,objects.slice(start).filter(p=>p.hp===200).map(p=>p.kind).join(' '))
}
for(const [x,z,w,d] of [[113,338,6,22],[345,360,16,5]]){
 objects.push({kind:'Crossing',x,y:1.14,z,w,h:.2,d,hp:0,scale:1,yaw:0})
}
for(const z of [275,295]){
 objects.push({kind:'Pier',x:446,y:1.12,z,w:14,h:.2,d:6,hp:0,scale:1,yaw:90})
 objects.push({kind:'Boat',x:449,y:0,z:z+6,w:10,h:4,d:4,hp:120,scale:1,yaw:90})
}
for(const [i,[x,z]] of [[38,41],[64,30],[134,29],[166,42],[313,29],[338,26],[445,43],[459,158],[432,197],[53,207],[34,232],[24,315],[31,398],[88,454],[158,455],[200,433],[252,458],[354,448],[405,414],[453,375]].entries()){
 objects.push({kind:'Range',x,y:-.35,z,w:32,h:24+i*19%42,d:32,hp:0,scale:1,yaw:i*53})
}
require('./road-network.cjs')(objects,nav)
fs.writeFileSync('src/shared/metroLayout.ts','// Generated by scripts/layout-metro.cjs\nexport const city='+JSON.stringify(objects)+'\n')
console.log(objects.length,'objects',objects.filter(p=>p.kind==='Standard').length,'flags')
const path='assets/Models/ExodusWorld.glb',backup='scripts/ExodusWorld-original.glb'
if(!fs.existsSync(backup))fs.copyFileSync(path,backup)
const b=fs.readFileSync(backup),end=20+b.readUInt32LE(12),j=JSON.parse(b.subarray(20,end))
for(const i of j.scenes[0].nodes){
 const n=j.nodes[i]
 if(n.name==='Island Terrain GLB')n.children=n.children.filter(c=>!j.nodes[c].name.includes('Pine'))
 else if(n.name!=='Outpost GLB')delete n.children
}
let json=JSON.stringify(j);while(Buffer.byteLength(json)%4)json+=' '
const header=Buffer.from(b.subarray(0,20)),size=Buffer.byteLength(json)
header.writeUInt32LE(size,12);header.writeUInt32LE(b.length+20+size-end,8)
fs.writeFileSync(path,Buffer.concat([header,Buffer.from(json),b.subarray(end)]))
require('./fit-interior.cjs')
require('./clear-atrium.cjs')
