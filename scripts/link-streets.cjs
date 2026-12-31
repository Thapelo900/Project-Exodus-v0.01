const ts=require('typescript'),fs=require('fs'),assert=require('node:assert/strict')
const modules={'@dcl/sdk/math':{Vector3:{create:(x,y,z)=>({x,y,z})}}}
function load(name){
 if(!modules[name]){
  const out=ts.transpileModule(fs.readFileSync('src/shared/'+name+'.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText
  const exports=modules[name]={}
  Function('require','exports',out)(load,exports)
 }
 return modules[name]
}
const nav=load('./groundNavigation'),config=load('./config'),rows=load('./worldGrid').wallRows

const t=load('./taxi'),{city}=load('./metroLayout')

const tiles=load('./roadLevels').roadLevels,links=[],open={},used=new Set(),guns=[]
const ends=tiles.filter(p=>[1,2,4,8].includes(p[2]))
const dist=([x,z],[a,b])=>Math.hypot(x-a,z-b)
const dirs=[[1,0],[0,1],[-1,0],[0,-1]]
function clear(x,z){return t.taxiGround(x,z)>0&&!nav.crossesWall({x,z},{x,z})}
function path(a,b){
 const d=dist(a,b),n=Math.ceil(d),ux=(b[0]-a[0])/d,uz=(b[1]-a[1])/d
 let blocked=0
 for(let i=1;i<n;i++)for(const r of [0,-2,2]){
  if(!clear(a[0]+ux*i-uz*r,a[1]+uz*i+ux*r))blocked++
 }
 return blocked
}
function connect(points){
 for(let j=0;j<points.length-1;j++){
 const a=points[j],b=points[j+1]
 if(dist(a,b)<.1)continue
 for(const [p,q] of [[a,b],[b,a]])if(tiles.includes(p)){
   const i=dirs.map(([x,z])=>x*(q[0]-p[0])+z*(q[1]-p[1]))
   const k=p.slice(0,2).join(',')
   open[k]=(open[k]||0)|(1<<i.indexOf(Math.max(...i)))
   used.add(p)
 }
 links.push([a,b].map(p=>[p[0],p[1],p[7]?p[7]/100: p[2]||1.17]))
 }
}
for(const [i,{a,b}] of config.MUTANT_BRIDGES.entries())for(const [p,q,s] of [[a,b,-1],[b,a,1]]){
 const run=config.bridgeSlopeLength(i,s),d=Math.hypot(p.x-q.x,p.z-q.z)
 const foot=[p.x+(p.x-q.x)*run/d,p.z+(p.z-q.z)*run/d,1.17]
 const near=tiles.filter(t=>dist(t,foot)<44).map(t=>[t,dist(t,foot)+path(foot,t)*3-(ends.includes(t)?3:0)]).sort((a,b)=>a[1]-b[1])
 const target=near[0][0]
 console.log(i,s,foot.slice(0,2).map(Math.round),target.slice(0,2),path(foot,target))
 foot[2]=Math.max(108,nav.surfaceCm(foot[0],foot[1]))/100+.025
 if(i===0&&s===-1){
  const fork=[135,137]
  connect([foot,fork,target])
  connect([fork,ends.find(p=>p[0]===116&&p[1]===142)])
 }else connect([foot,target])
}
for(const p of ends){
 if(used.has(p))continue
 const [dx,dz]=dirs[Math.log2(p[2])]
 const candidates=[]
 for(const q of tiles){
  if(q===p||dist(p,q)>34||Math.abs((q[0]-p[0])*dz-(q[1]-p[1])*dx)<9)continue
  const mid=[(p[0]+q[0])/2-4*dx,(p[1]+q[1])/2-4*dz]
  const cost=path(p,mid)+path(mid,q)
  candidates.push({q,mid,score:cost*8+dist(p,q)+(ends.includes(q)?0:6),cost})
 }
 const best=candidates.sort((a,b)=>a.score-b.score)[0]
 if(best&&best.cost===0)connect([p,best.mid,best.q])
 else {
  // Try an offset return lane around the last block.
  search:for(const reach of [8,12,16,20])for(const side of [1,-1]){
   const a=[p[0]-dx*reach,p[1]-dz*reach]
   const b=[a[0]+side*dz*10,a[1]-side*dx*10]
   for(const q of tiles.filter(q=>q!==p&&dist(q,b)<27&&dist(q,p)>9)){
    if(path(p,a)+path(a,b)+path(b,q)===0){connect([p,a,b,q]);break search}
   }
  }
 }
}
const remaining=ends.filter(p=>!used.has(p)).map(p=>p.slice(0,3))
console.log('links',links.length,'remaining',remaining)
const heights={}
for(const [a,b] of links){
 const n=Math.ceil(dist(a,b))
 for(let j=0;j<=n;j++){
  const x=Math.round(a[0]+(b[0]-a[0])*j/n),z=Math.round(a[1]+(b[1]-a[1])*j/n)
  for(let u=x-5;u<=x+5;u++)for(let v=z-5;v<=z+5;v++)heights[u+','+v]=Math.max(108,nav.surfaceCm(u,v))
 }
}
fs.writeFileSync('scripts/street-links.json',JSON.stringify({links,open,remaining,heights}))
for(const p of tiles.filter(p=>p[2]===5||p[2]===10)){
 const [x,z,m]=p
 if(config.isInsideOutpost({x,z,y:1})||guns.some(g=>dist(g,p)<29))continue
 const a=[x+(m===10?2:0),z+(m===5?2:0)],b=[a[0]+(m===5?3:0),a[1]+(m===10?3:0)]
 if(clear(...a)&&clear(...b))guns.push([x,z,...a,...b,p[7]])
}
console.log('guns',guns.length)
fs.writeFileSync('scripts/street-sites.json',JSON.stringify(guns))
