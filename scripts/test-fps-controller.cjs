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
const visuals={}
new Function('exports',ts.transpile(fs.readFileSync('src/client/gunVisuals.ts','utf8'),{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}))(visuals)
const arsenal={gunBase:id=>['talon','rail-pistol'].includes(id)?'rail-pistol':['nova','scattergun'].includes(id)?'scattergun':'pulse-rifle'}
new Function('require','exports',code)(id=>id.endsWith('ecs')?ecs:id.endsWith('arsenal')?arsenal:id.endsWith('gunVisuals')?visuals:math,vm)
Transform.create(0,{})
vm.setupFirstPersonViewModel(()=>weapon,()=>visible,()=>shift)
const check=(dt,next)=>{tick(dt);assert.equal(last,next)}
check(.016,'Equip');check(.34,'Idle')
vm.switchViewModel(weapon);check(.02,'Inspection')
vm.kickViewModel();check(.025,'Firing');check(.06,'Recoil');check(.2,'Idle')
vm.reloadViewModel();check(.55,'Reloading');check(.57,'Idle')
vm.emptyViewModel();check(.15,'Empty');check(.25,'Idle')
vm.setViewModelAim(true);check(.12,'Aiming');assert(vm.aimingIn());check(.12,'Idle')
Transform.getMutable(0).position.x=.32;check(.1,'Idle')
Transform.getMutable(0).position.x=1.12;check(.1,'Idle')
shift=true
Transform.getMutable(0).position.x=1.92;check(.1,'Idle')
const rig=Transform.getMutable(2),sway=rig.position.x
Transform.getMutable(0).position.x=2.72;check(.1,'Idle')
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
// Idle is a stable hand grip. All eight weapons use the same continuous
// camera-relative rig while walking, sprinting and changing direction.
for(const id of ['pulse-rifle','scattergun','rail-pistol','nova','viper','spectre','talon','arc']){
 if(weapon!==id){weapon=id;check(.016,'Unequip');check(.25,'Equip');check(.4,'Idle')}
 for(let frame=0;frame<180;frame++){
   const dt=[1/30,1/60,1/120,1/48][frame%4]
   shift=frame%50>16
   Transform.getMutable(0).position.x+=dt*(shift?9:4)*(frame<90?1:-1)
   const previous=rig.position.x
   check(dt,'Idle')
   assert(Math.abs(rig.position.x-previous)<.006 && Math.abs(rig.rotation.z)<2)
   assert(Math.abs(rig.position.y)<.012)
 }
}
visible=false;check(.016,'hidden');visible=true;check(.016,'Equip')
console.log('Passed mocked viewmodel actions, 8 moving weapon rigs, 1440 variable-rate frames and visibility')
