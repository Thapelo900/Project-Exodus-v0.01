const fs=require('fs')
const file='assets/scene/main.composite',scene=JSON.parse(fs.readFileSync(file))
const components=n=>scene.components.find(c=>c.name==='core::'+n).data
const transforms=components('Transform'),names=Object.entries(scene.components.find(c=>c.data?.[1921]?.json?.value==='Outpost City Bridge Deck').data).map(([k,v])=>[k,v.json.value])
const survey=[
 ['Outpost City',145,145,190,184,2,55],
 ['Arena City',240,126,240,165,7,25],
 ['Camp City',337,145,293,182,5,50],
 ['Ruins City',142,282,187,246,21,53],
 ['Docks City',338,270,296,243,7,47],
 ['Plant Docks',304,355,353,314,6,49],
 ['Plant City',238,264,262,338,17,71],
 ['Base Plant',170,380,216,380,5,33]
]
const lines=[],calls=[]
for(const [name,x,z,bx,bz,lo,hi] of survey){
 const l=Math.hypot(bx-x,bz-z),u=(bx-x)/l,v=(bz-z)/l
 const parts=names.filter(([id,n])=>n.startsWith(name+' Bridge '))
 const n=parts.filter(([id,s])=>s.includes('Support')).length/2
 const at=(t,r=0)=>({x:+(x+t*u+r*v).toFixed(5),z:+(z+t*v-r*u).toFixed(5)})
 const a=at(lo),b=at(hi)
 lines.push('  {a:'+JSON.stringify(a)+',b:'+JSON.stringify(b)+'}, // '+name)
 if(name!=='Base Plant'){
  if(parts.length<4)throw Error(name)
  calls.push("bridgeBetween('"+name+" Bridge',"+[a.x,a.z,b.x,b.z].join(',')+")")
 }
 for(const [id,s] of parts){
  const t=transforms[id].json
  const support=s.match(/Support (\d+)([LR])/)
  const along=support?lo+(hi-lo)*Number(support[1])/(n+1):(lo+hi)/2
  const r=support?(support[2]==='L'?1:-1)*4.15*.72:s.endsWith('Left')?4.15:s.endsWith('Right')?-4.15:0
  Object.assign(t.position,at(along,r))
  if(!support)t.scale.z=hi-lo
 }
 console.log(name,parts.length,hi-lo)
}
const cfg='src/shared/config.ts',gen='scripts/generate-composite.mjs'
fs.writeFileSync(cfg,fs.readFileSync(cfg,'utf8').replace(/export const MUTANT_BRIDGES = \[[^]*?\] as const/,'export const MUTANT_BRIDGES = [\n'+lines.join('\n')+'\n] as const'))
fs.writeFileSync(gen,fs.readFileSync(gen,'utf8').replace('pad=10,ux','pad=0,ux').replace(/bridgeBetween\('Outpost City Bridge'[^]*?bridgeBetween\('Plant City Bridge'.*?\)/,calls.join('\n')))
fs.writeFileSync(file,JSON.stringify(scene,null,2)+'\n')
