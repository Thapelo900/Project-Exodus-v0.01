// Each tile shares its border elevations with its neighbours. Coordinates are metres.
module.exports=function connect(objects,nav){
 const fs=require('fs'),roads=objects.filter(p=>['Street','Junction'].includes(p.kind))
 const key=(x,z)=>x+z*512, lookup=new Map(roads.map(p=>[key(p.x,p.z),p]))
 const dirs=[[1,0],[0,1],[-1,0],[0,-1]]
 const neighbor=(p,[x,z])=>lookup.get(key(p.x+10*x,p.z+10*z))
 const seen=new Set(),components=[]
 for(const p of roads){
  if(seen.has(p))continue
  const group=new Set([p])
  for(const q of group){
   seen.add(q)
   for(const d of dirs){const next=neighbor(q,d);if(next)group.add(next)}
  }
  components.push([...group])
 }
 console.log('road groups',components.map(g=>[g.length,g[0].x,g[0].z]))
 if(components.length!==8||components.some(g=>g.length<10))throw Error('Disconnected road grid')
 const heights=new Map()
 for(const p of roads){
  for(let x=p.x-5;x<=p.x+5;x+=5)for(let z=p.z-5;z<=p.z+5;z+=5){
   let h=0
   for(let i=-2;i<=2;i++)for(let j=-2;j<=2;j++)h=Math.max(h,nav.surfaceCm(x+i,z+j))
   heights.set(key(x,z),Math.max(110,h)+7)
  }
 }
 const grid=[]
 for(const p of roads){
  const mask=dirs.reduce((s,d,i)=>neighbor(p,d)?s|(1<<i):s,0)
  p.kind=mask===5||mask===10?'Street':'Junction'
  p.yaw=mask===5?90:0
  p.y=heights.get(key(p.x,p.z))/100
  grid.push([p.x,p.z,mask,...[-5,0,5].flatMap(z=>[-5,0,5].map(x=>heights.get(key(p.x+x,p.z+z))))])
 }
 fs.writeFileSync('src/shared/roadLevels.ts','// Generated tile elevations in cm, ordered south to north.\nexport const roadLevels:number[][]='+JSON.stringify(grid)+'\n')
}
