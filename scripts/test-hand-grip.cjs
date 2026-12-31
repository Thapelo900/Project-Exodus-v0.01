const fs=require('fs'),ts=require('typescript'),assert=require('node:assert/strict')
function load(file,extra=''){
 const out={}
 const code=ts.transpile(fs.readFileSync('src/client/'+file+'.ts','utf8')+extra,{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020})
 Function('require','exports',code)(key=>deps[key]||{},out)
 return out
}
let id=0
const transforms=new Map(),anchors=new Map()
const create=(x,y,z)=>({x,y,z})
const deps={'@dcl/sdk/ecs':{
 engine:{addEntity:()=>++id},Transform:{create:(i,v)=>transforms.set(i,v),getMutable:i=>transforms.get(i)},
 AvatarAttach:{create:(i,v)=>anchors.set(i,v)},AvatarAnchorPointType:{AAPT_RIGHT_HAND:3},
 GltfContainer:{createOrReplace(){}},MeshRenderer:{setBox(){}},Material:{setPbrMaterial(){}}
},'@dcl/sdk/math':{Quaternion:{Identity:()=>[],fromEulerDegrees:(...a)=>a},Color4:{fromHexString:s=>s},
 Vector3:{create,Zero:()=>create(0,0,0),One:()=>create(1,1,1),add:(a,b)=>create(a.x+b.x,a.y+b.y,a.z+b.z)}}}
deps['./gunVisuals']=load('gunVisuals')
const api=load('avatarWeapons','\nexport {createGun,applyWeaponModel,setGunVisible,animateGun}')
const gun=api.createGun('driver')
assert.equal(anchors.get(gun.root).anchorPointId,3)
for(const name of Object.keys(deps['./gunVisuals'].worldGuns)){
 api.applyWeaponModel(gun,name)
 api.setGunVisible(gun,true)
 for(const firing of [true,false]){
  gun.firingUntil=firing?Date.now()+210:0
  api.animateGun(gun)
  assert.deepEqual(transforms.get(gun.root),{})
  const pivot=transforms.get(gun.gripPivot),model=transforms.get(gun.model)
  assert.equal(pivot.rotation[2],180)
  assert(firing ? Math.abs(pivot.rotation[0]+90)<=2.1 : pivot.rotation[0]===0)
  api.animateGun(gun,true)
  assert.deepEqual(pivot.rotation,[-72,0,180])
  assert.equal(model.parent,gun.gripPivot)
  assert.equal(pivot.parent,gun.root)
  assert.deepEqual(model.position,create(0,0,0))
  assert(Math.abs(pivot.position.y)<.025 && Math.abs(pivot.position.z)<.04)
 }
}
console.log('Hand anchor and recoil passed for',Object.keys(deps['./gunVisuals'].worldGuns).length,'guns')
