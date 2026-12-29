const fs=require('fs'),assert=require('node:assert/strict'),ts=require('typescript')
const source=fs.readFileSync('src/shared/ballistics.ts','utf8')
const out={}
const v=(x,y,z)=>({x,y,z})
const add=(a,b)=>v(a.x+b.x,a.y+b.y,a.z+b.z)
const scale=(a,t)=>v(a.x*t,a.y*t,a.z*t)
Function('require','exports',ts.transpile(source,{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}))(name=>name.includes('math')?{Vector3:{add,scale}}:{crossesWall:(a,b)=>b.z>=6},out)
const {hitZone,wallDistance,zones}=out
const pose={position:v(0,0,0),rotation:{x:0,y:0,z:0,w:1}}
function fire(x,y,variant='standard-mutant',range=20){
 return hitZone(v(x,y,10),v(0,0,-1),range,pose,variant)
}
for(const type of ['standard-mutant','stalker-mutant','berserker-mutant','infected-mutant','king-mutant','scout-drone','attack-drone','support-drone']){
 for(const zone of zones(type)){
  const p=v(zone.x,zone.y,zone.z)
  const test=hitZone(p,v(0,0,1),.01,pose,type)
  assert(test&&test.distance===0)
 }
}
assert.equal(fire(0,1.68).zone.part,'head')
assert.equal(fire(0,1.26).zone.part,'chest')
assert.equal(fire(-.35,1.25).zone.part,'leftArm')
assert.equal(fire(.35,1.25).zone.part,'rightArm')
assert.equal(fire(-.15,.25).zone.part,'leftLeg')
assert.equal(fire(.15,.25).zone.part,'rightLeg')
assert.equal(fire(0,1.68,'standard-mutant',8),undefined)
assert.equal(fire(.74,1.2),undefined)
assert.equal(fire(0,-.28,'attack-drone').zone.critical,true)
assert.equal(fire(.7,-.3,'attack-drone').zone.critical,false)
assert.equal(fire(0,1.94,'king-mutant').zone.part,'head')
assert.equal(fire(.76,1.75,'king-mutant').zone.part,'rightArm')
assert.equal(fire(.31,.35,'king-mutant').zone.part,'rightLeg')
assert(Math.abs(wallDistance(v(0,0,0),v(0,0,1),12)-6)<.1)
pose.rotation={x:0,y:1,z:0,w:0}
assert.equal(fire(.35,1.25).zone.part,'leftArm')
for(const name of ['king','mutant'])for(const key of ['head','body','leftArm','rightArm','leftLeg','rightLeg']){
 const b=fs.readFileSync('assets/Models/Breaks/'+name+'-'+key+'.glb')
 assert.equal(b.readUInt32LE(8),b.length)
 const j=JSON.parse(b.subarray(20,20+b.readUInt32LE(12)))
 for(const a of j.accessors)assert(a.count>0&&a.count%3===0&&a.min.every(Number.isFinite))
}
console.log('Hit areas, critical zones, cover, range, rotation and 12 breakaway assets passed')
