// Apply Blender's Y-up export directly under the Outpost anchor, outside its Z-up group.
const fs=require('fs')
const path='assets/Models/ExodusWorld.glb'
function read(p){
 const b=fs.readFileSync(p),end=20+b.readUInt32LE(12)
 return [JSON.parse(b.subarray(20,end)),b.subarray(end+8)]
}
const [j,bin]=read(path)
if(j.nodes.some(p=>p.name==='Outpost Interior'))throw Error('Regenerate the base world first with layout-metro.cjs')
const [kit,extra]=read('scripts/outpost-interior.glb')
if(kit.nodes.length!==1||kit.meshes.length!==1||kit.images||kit.nodes[0].rotation)throw Error('Unexpected furniture export')
const anchor=j.nodes.find(p=>p.name==='Outpost GLB')
const group=j.nodes[anchor.children[0]]
const old=group.children.filter(i=>/GF_Command|UF_Operations|UF_Research/.test(j.nodes[i].name))
if(old.length!==418)throw Error('Check furniture IDs')
group.children=group.children.filter(i=>!old.includes(i))
for(const view of kit.bufferViews)view.byteOffset=(view.byteOffset||0)+bin.length
for(const accessor of kit.accessors)accessor.bufferView+=j.bufferViews.length
for(const p of kit.meshes[0].primitives){
 for(const k in p.attributes)p.attributes[k]+=j.accessors.length
 p.indices+=j.accessors.length
 p.material+=j.materials.length
}
anchor.children.push(j.nodes.length)
j.nodes.push({name:'Outpost Interior',mesh:j.meshes.length})
for(const k of ['bufferViews','accessors','materials','meshes'])j[k].push(...kit[k])
j.buffers[0].byteLength=bin.length+extra.length
let json=Buffer.from(JSON.stringify(j))
json=Buffer.concat([json,Buffer.alloc((-json.length)&3,32)])
const head=Buffer.alloc(20),tag=Buffer.alloc(8)
head.write('glTF');head.writeUInt32LE(2,4);head.writeUInt32LE(28+json.length+j.buffers[0].byteLength,8)
head.writeUInt32LE(json.length,12);head.write('JSON',16)
tag.writeUInt32LE(j.buffers[0].byteLength);tag.write('BIN',4)
const result=Buffer.concat([head,json,tag,bin,extra])
if(result.length!==head.readUInt32LE(8))throw Error('Invalid length')
fs.writeFileSync('scripts/interior-stage.glb',result)
fs.renameSync('scripts/interior-stage.glb',path)
console.log('Installed Outpost interior at preserved anchor',anchor.translation)
