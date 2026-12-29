const fs=require('fs'),ts=require('typescript'),assert=require('node:assert/strict')
const code=ts.transpileModule(fs.readFileSync('src/client/viewmodel.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText
let shift=false,tick,seq=2,weapon='pulse-rifle',visible=true,last
const component=()=>{
 const map=new Map()
 return {create:(e,o)=>map.set(e,{position:{x:0,y:0,z:0},...o}),createOrReplace:(e,o)=>map.set(e,o),getOrNull:e=>map.get(e),getMutable:e=>map.get(e)}
}
const Transform=component(),VisibilityComponent=component(),GltfContainer=component()
const engine={PlayerEntity:0,CameraEntity:1,addEntity:()=>seq++,removeEntity:()=>{},addSystem:f=>tick=f}
const Animator={...component(),playSingleAnimation(e,n){assert(this.getMutable(e).states.find(s=>s.clip===n));last=n},stopAllAnimations(){last='hidden'}}
const ecs={Animator,Transform,VisibilityComponent,GltfContainer,engine,MaterialTransparencyMode:{MTM_ALPHA_BLEND:2},Material:{Texture:{Common:o=>o},setPbrMaterial(){}},MeshRenderer:{setPlane(){},setSphere(){},setCylinder(){}}}
const math={Vector3:{create:(x,y,z)=>({x,y,z}),clone:p=>({...p})},Quaternion:{lookRotation:()=>({}),fromEulerDegrees:(x,y,z)=>({x,y,z})},Color4:{White:()=>({}),fromHexString:()=>({})}}
const vm={}
new Function('require','exports',code)(id=>id.endsWith('ecs')?ecs:math,vm)
Transform.create(0,{})
vm.setupFirstPersonViewModel(()=>weapon,()=>visible,()=>shift)
const check=(dt,next)=>{tick(dt);assert.equal(last,next)}
check(.016,'Equip');check(.34,'Idle')
vm.switchViewModel(weapon);check(.02,'Inspection')
vm.kickViewModel();check(.025,'Firing');check(.06,'Recoil');check(.2,'Idle')
vm.reloadViewModel();check(.55,'Reloading');check(.57,'Idle')
vm.emptyViewModel();check(.15,'Empty');check(.25,'Idle')
vm.setViewModelAim(true);check(.12,'Aiming');assert(vm.aimingIn());check(.12,'Idle')
Transform.getMutable(0).position.x=.32;check(.1,'Walking')
Transform.getMutable(0).position.x=1.12;check(.1,'Walking')
shift=true
Transform.getMutable(0).position.x=1.92;check(.1,'Sprinting')
const rig=Transform.getMutable(2),sway=rig.position.x
Transform.getMutable(0).position.x=2.72;check(.1,'Sprinting')
assert.notEqual(rig.position.x,sway)
assert(Math.abs(rig.position.x)<.03&&Math.abs(rig.rotation.z)<7)
shift=false
for(const [id,file] of [['rail-pistol','Pistol'],['scattergun','Shotgun'],['pulse-rifle','Rifle']]){
 weapon=id
 check(.016,'Unequip');check(.25,'Equip')
 assert(GltfContainer.getOrNull(seq-1).src.endsWith('FPS_'+file+'.glb'))
 check(.4,'Idle')
 vm.kickViewModel();check(.016,'Firing')
 const spent=Array.from({length:seq},(_,i)=>i).find(i=>GltfContainer.getOrNull(i)?.src.endsWith('Spent'+file+'.glb')&&VisibilityComponent.getOrNull(i)?.visible)
 assert(spent!==undefined)
 const x=Transform.getMutable(spent).position.x
 check(.07,'Recoil');assert(Transform.getMutable(spent).position.x>x)
 check(.2,'Idle');check(.4,'Idle');check(.02,'Idle')
 assert(!VisibilityComponent.getOrNull(spent).visible)
}
visible=false;check(.016,'hidden');visible=true;check(.016,'Equip')
console.log('Passed mocked viewmodel transitions for all 11 clips, 3 switches and camera visibility')
