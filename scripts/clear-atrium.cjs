// Preserve the antenna base above the roof. Remove only the atrium fixtures below.
const fs=require('fs'),assert=require('node:assert/strict')
const path='assets/Models/ExodusWorld.glb',b=fs.readFileSync(path),end=20+b.readUInt32LE(12)
const j=JSON.parse(b.subarray(20,end)),anchor=j.nodes.find(n=>n.name==='Outpost GLB')
const group=j.nodes[anchor.children[0]]
const remove=/^(Spawn_Teleport_Globe|TeleportGlobe|TeleportPlinth|TeleportRing|TeleportConsoleGlow_\d+|CoreNeon_\d+)$/
const old=group.children.length
group.children=group.children.filter(i=>!remove.test(j.nodes[i].name))
assert([16,0].includes(old-group.children.length))
for(const i of group.children){
 const n=j.nodes[i]
 if(!/^(Central_Core|Core_Column|CoreGlow_\d+)$/.test(n.name))continue
 const p=j.accessors[j.meshes[n.mesh].primitives[0].attributes.POSITION]
 const top=p.max[2],s=(top-6.95)/(top-p.min[2])
 assert(s>0&&s<1)
 n.scale=[1,1,s];n.translation=[0,0,top*(1-s)]
}
assert(group.children.some(i=>j.nodes[i].name==='GF_Floor'))
let json=Buffer.from(JSON.stringify(j))
json=Buffer.concat([json,Buffer.alloc((-json.length)&3,32)])
const header=Buffer.from(b.subarray(0,20))
header.writeUInt32LE(json.length,12);header.writeUInt32LE(b.length+20+json.length-end,8)
const result=Buffer.concat([header,json,b.subarray(end)])
if(!result.equals(b)){
 fs.writeFileSync('scripts/atrium-stage.glb',result)
 fs.renameSync('scripts/atrium-stage.glb',path)
}
const inside=(x,z)=>Math.hypot((x+.5)/2-96,(z+.5)/2-112)<4.85
function update(p,fn){
 const prev=fs.readFileSync(p,'utf8'),next=fn(prev)
 if(next!==prev)fs.writeFileSync(p,next)
}
let count=0
update('src/shared/worldGrid.ts',s=>s.replace(/wallRows=(\[[^\r\n]+\])/,(_,v)=>{
 const rows=JSON.parse(v)
 for(let z=214;z<234;z++){
  const row=Buffer.from(rows[z],'hex')
  for(let x=182;x<202;x++)if(inside(x,z)&&row[x>>3]&(1<<(x&7))){
   row[x>>3]&=~(1<<(x&7));count++
  }
  rows[z]=row.toString('hex')
 }
 return 'wallRows='+JSON.stringify(rows)
}))
update('src/shared/climbGrid.ts',s=>s.replace(/\[\[.*\]\]/,v=>JSON.stringify(JSON.parse(v).filter(([key])=>!inside(key%960,Math.floor(key/960))))))
console.log('Removed fixtures',old-group.children.length,'cleared blocked cells',count)
