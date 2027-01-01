import { inSession } from './sessions'
import { Billboard,MaterialTransparencyMode } from '@dcl/sdk/ecs'
import { mutantSurfaceY,BOMB } from '../shared/config'
import { Entity, Material, MeshRenderer, Transform, engine } from '@dcl/sdk/ecs'
import { Color4, Quaternion, Vector3 } from '@dcl/sdk/math'
import { BombState } from '../shared/schemas'
import { playBombExplosionSound } from './audio'

type Visual={root:Entity;parts:Entity[];phase:string;age:number;lastPosition:Vector3}
const visuals=new Map<string,Visual>()

function part(parent:Entity,position:Vector3,scale:Vector3,color:string,cylinder=false,emissive=0){const entity=engine.addEntity();Transform.create(entity,{position,scale,parent});if(cylinder)MeshRenderer.setCylinder(entity,.5,.5);else MeshRenderer.setBox(entity);const c=Color4.fromHexString(color);Material.setPbrMaterial(entity,{albedoColor:c,emissiveColor:emissive?c:undefined,emissiveIntensity:emissive,metallic:.35,roughness:.42});return entity}
function create(entity:Entity,position:Vector3){const root=engine.addEntity();Transform.create(root,{parent:entity});const parts=[part(root,Vector3.create(0,.02,0),Vector3.create(1.08,.18,1.08),'#ffd62aff',true,3),part(root,Vector3.create(0,.43,0),Vector3.create(.55,.26,.55),'#14171aff'),part(root,Vector3.create(.28,.45,0),Vector3.create(.12,.48,.18),'#24282dff',false),part(root,Vector3.create(.45,.52,0),Vector3.create(.28,.045,.28),'#b72cffff',true,5)];return{root,parts,phase:'thrown',age:0,lastPosition:Vector3.clone(position)}}
function destroy(v:Visual){for(const entity of v.parts)engine.removeEntity(entity);engine.removeEntity(v.root)}

const vec=Vector3.create
type Kind='glass'|'stone'|'smoke'|'fire'|'spark'|'flash'|'ring'
type Particle={e:Entity,origin:Vector3,kind:Kind,age:number,life:number,s:number,speed:Vector3,spin:number,floor:number}
const debris:Particle[]=[]
const nearby=(p:Vector3)=>{const cam=Transform.getOrNull(engine.CameraEntity);return !!cam&&Vector3.distanceSquared(cam.position,p)<110*110}
function emit(kind:Kind,p:Vector3,speed:Vector3,s:number,life:number){
 if(debris.length>=(kind==='fire'||kind==='flash'?220:190))return
 const e=engine.addEntity(),spin=Math.random()*720-360
 Transform.create(e,{position:Vector3.clone(p),scale:vec(.001,.001,.001)})
 if(kind==='smoke'){
  MeshRenderer.setPlane(e);Billboard.create(e,{})
  Material.setPbrMaterial(e,{texture:Material.Texture.Common({src:'Images/ui/combat-smoke.png'}),albedoColor:Color4.fromHexString('#403e42df'),transparencyMode:MaterialTransparencyMode.MTM_ALPHA_BLEND,castShadows:false})
 }else{
  if(kind==='stone'||kind==='glass')MeshRenderer.setBox(e)
  else MeshRenderer.setSphere(e)
  const color=Color4.fromHexString(({glass:'#83dceaff',stone:spin>0?'#5c5652ff':'#38383eff',fire:spin>0?'#ff4706ff':'#ff9c17ff',spark:'#ffb544ff',flash:'#fff4baff',ring:'#d3a379ff'})[kind])
  Material.setPbrMaterial(e,{albedoColor:color,emissiveColor:color,emissiveIntensity:kind==='stone'?0:kind==='glass'?.55:kind==='flash'?9:kind==='ring'?.7:3,castShadows:false})
 }
 debris.push({e,origin:Vector3.clone(p),kind,age:0,speed,s,life,spin,floor:mutantSurfaceY(p)+.04})
}
function radial(i:number,r:number,y:number){return vec(Math.cos(i*2.4)*r,y,Math.sin(i*2.4)*r)}
export function fracture(p:Vector3&{kind:string,h:number,w:number}){
 if(!nearby(p))return
 const glass=p.kind==='Screen',big=p.h>=12
 for(let i=0;i<(glass?25:big?32:9);i++){
  const pos=Vector3.add(p,vec((Math.random()-.5)*p.w,Math.random()*Math.min(p.h,14),0))
  emit(glass?'glass':'stone',pos,radial(i,1+Math.random()*5,1+Math.random()*4),glass?.12:big?.4+Math.random()*.6:.18,big?2.6:1.1)
  if(big&&i%2===0)emit('smoke',pos,radial(i,2,1.25),6,2.75)
 }
}
function blast(p:Vector3){
 if(!nearby(p))return
 playBombExplosionSound()
 emit('flash',p,vec(0,1,0),6,.135)
 for(let i=0;i<15;i++){
  emit('fire',p,radial(i,2+Math.random()*5,2+Math.random()*6),2.25+Math.random()*2.8,.38+Math.random()*.44)
  emit('smoke',p,radial(i,1+Math.random()*2,1.4+Math.random()*3),3+Math.random()*4,2.1+Math.random()*1.5)
 }
 for(let i=0;i<32;i++){
  emit('spark',p,radial(i,6+Math.random()*14,Math.random()*14),.05,.38+Math.random()*.68)
  emit('ring',p,radial(i,1,.06),.86,.62)
  if(i%3===0)emit('stone',p,radial(i,2+Math.random()*7,4+Math.random()*9),.12+Math.random()*.22,1.85)
 }
}
function animateBlast(dt:number){
 for(let i=debris.length-1;i>=0;i--){
  const f=debris[i],u=(f.age+=dt)/f.life
  if(u>=1){engine.removeEntity(f.e);debris.splice(i,1);continue}
  const t=Transform.getMutable(f.e),s=f.s*Math.min(1,(1-u)*4)
  if(f.kind==='ring'){
   const distance=BOMB.blastRadius*(1-(1-u)**3)
   t.position=Vector3.add(f.origin,Vector3.scale(f.speed,distance))
   t.scale=vec(s*2,s*.22,s*2)
   continue
  }
  const solid=f.kind==='glass'||f.kind==='stone'||f.kind==='spark'
  if(solid)f.speed=vec(f.speed.x,f.speed.y-17*dt,f.speed.z)
  t.position=Vector3.add(t.position,Vector3.scale(f.speed,dt))
  if(solid&&t.position.y<f.floor&&f.speed.y<0){
   t.position.y=f.floor;f.speed=vec(f.speed.x*.56,-f.speed.y*.32,f.speed.z*.56);f.spin*=.68
  }
  if(f.kind==='smoke'){
   const size=s*(.05+1.35*Math.sqrt(u))
   t.scale=vec(size,size,1)
  }else if(f.kind==='spark'){
   t.rotation=Quaternion.lookRotation(Vector3.normalize(f.speed));t.scale=vec(s,s,s*11)
  }else{
   t.rotation=Quaternion.fromEulerDegrees(f.spin*f.age,f.spin*f.age*.7,35)
   const size=solid?s:s*Math.sin(Math.PI*Math.sqrt(u))
   t.scale=vec(size,size*(solid?.54:1.2),size*(f.kind==='glass'?.06:.83))
  }
 }
}
function system(dt:number){
 animateBlast(dt)
 const seen=new Set<string>()
 for(const [entity,bomb,t] of inSession(BombState,Transform)){
  seen.add(bomb.bombId)
  let v=visuals.get(bomb.bombId)
  if(!v){v=create(entity,t.position);visuals.set(bomb.bombId,v)}
  if(bomb.phase==='thrown'){
   v.age+=dt
   Transform.getMutable(v.root).rotation=Quaternion.fromEulerDegrees(v.age*170,v.age*230,v.age*90)
  }else if(v.phase!=='blast'){
   v.phase='blast'
   destroy(v);blast(t.position)
  }
 }
 for(const [id,v] of visuals)if(!seen.has(id)){
  if(v.phase!=='blast')destroy(v)
  visuals.delete(id)
 }
}
export function setupBombVisuals(){engine.addSystem(system)}
