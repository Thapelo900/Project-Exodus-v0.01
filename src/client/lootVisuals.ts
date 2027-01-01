import { inSession } from './sessions'
import { WEAPONS, isWeaponId } from '../shared/config'
import { hasGunVisual, worldGuns } from './gunVisuals'
import { gunBase, newGuns } from '../shared/arsenal'
import { GltfContainer, TextShape, Billboard, BillboardMode, Entity, Material, MaterialTransparencyMode, MeshRenderer, Transform, engine } from '@dcl/sdk/ecs'
import { Color4, Quaternion, Vector3 } from '@dcl/sdk/math'
import { LootState } from '../shared/schemas'

type LootVisual = { root:Entity; label?:Entity; icon:Entity; lastPosition:Vector3; phase:'idle'|'pickup'; age:number; seed:number }
const visuals = new Map<string, LootVisual>()

const styleFor = (kind:string) => {
  const ammoId=kind.slice(5)
  if(kind.startsWith('ammo-')&&hasGunVisual(ammoId)){
    const base=gunBase(ammoId)
    kind=base==='scattergun'?'ammo-shotgun':base==='rail-pistol'?'ammo-pistol':'ammo-rifle'
  }
  if(kind==='medkit')return {image:'images/loot-medkit.png',color:'#ff2525ff'}
  if(kind==='shield-cell')return {image:'Images/loot-shield.png',color:'#39aaffff'}
  if(kind==='water')return {image:'images/loot-water.png',color:'#25a9ffff'}
  if(kind==='bomb')return {image:'images/loot-bomb.png',color:'#b72cffff'}
  if(kind==='ammo-pistol')return {image:'images/loot-ammo-pistol.png',color:'#39e66fff'}
  if(kind==='ammo-rifle')return {image:'images/loot-ammo-rifle.png',color:'#b72cffff'}
  if(kind==='ammo-shotgun')return {image:'images/loot-ammo-shotgun.png',color:'#ffd226ff'}
  if(kind==='life-credit')return {image:'images/loot-bomb.png',color:'#d15cffff'}
  return {image:'images/loot-ammo.png',color:'#ff9d26ff'}
}

function crate(kind:string){
 const gun=kind.slice(4)
 if(kind.startsWith('gun-')&&(isWeaponId(gun)||hasGunVisual(gun)))return worldGuns[gun].world
 if(kind==='petrol')return 'assets/Models/YardGas.glb'
 return kind==='build-kit'?'assets/Models/YardKit.glb':kind==='jetpack'?'assets/Models/YardJet.glb':kind==='gas'?'assets/Models/YardGas.glb':''
}
function createVisual(parent:Entity,kind:string,amount:number,position:Vector3):LootVisual{
  // Hide any authored placeholder pickup mesh (the old white/grey box). The pickup is represented only by its icon.
  MeshRenderer.deleteFrom(parent)
  const style=styleFor(kind),glow=Color4.fromHexString(style.color)
  const root=engine.addEntity();Transform.create(root,{position:Vector3.create(0,.42,0),parent})

  const model=crate(kind)
  if(model){
    const icon=engine.addEntity()
    Transform.create(icon,{parent:root,scale:kind.startsWith('gun-')?Vector3.create(1.75,1.75,1.75):Vector3.One(),rotation:kind.startsWith('gun-')?Quaternion.fromEulerDegrees(0,90,0):Quaternion.Identity()})
    GltfContainer.create(icon,{src:model,visibleMeshesCollisionMask:0,invisibleMeshesCollisionMask:0})
    return {root,icon,lastPosition:Vector3.clone(position),phase:'idle',age:0,seed:Math.random()*10}
  }
  const icon=engine.addEntity();Transform.create(icon,{position:Vector3.create(0,.34,0),scale:Vector3.create(1.9,1.9,1),rotation:Quaternion.fromEulerDegrees(0,180,0),parent:root});MeshRenderer.setPlane(icon);Billboard.create(icon,{billboardMode:BillboardMode.BM_Y})
  const texture=Material.Texture.Common({src:style.image})
  Material.setPbrMaterial(icon,{texture,emissiveTexture:texture,emissiveColor:glow,emissiveIntensity:1.8,roughness:.35,metallic:0,transparencyMode:MaterialTransparencyMode.MTM_ALPHA_BLEND})
  return {root,icon,lastPosition:Vector3.clone(position),phase:'idle',age:0,seed:Math.random()*10}
}

function ammoLabel(v:LootVisual,kind:string,amount:number,visible:boolean,eligible:boolean){
  if(!kind.startsWith('ammo-')&&!crate(kind))return
  if(!visible){
    if(v.label!==undefined){engine.removeEntity(v.label);v.label=undefined}
    return
  }
  const id=kind.slice(4)
  const text=kind.startsWith('gun-')?(hasGunVisual(id)?newGuns[id].name:isWeaponId(id)?WEAPONS[id].name:id).toUpperCase()+(eligible?'':'  -  REQUIRES 0/0'):
    kind==='build-kit'?'BUILD KIT +1':kind==='petrol'?'VEHICLE PETROL +200 M':kind==='gas'?'JET FUEL +40':kind==='jetpack'?'JETPACK':kind.slice(5).toUpperCase()+' AMMO  +'+amount
  if(v.label!==undefined){
    if(TextShape.get(v.label).text!==text)TextShape.getMutable(v.label).text=text
    return
  }
  const label=v.label=engine.addEntity()
  Transform.create(label,{parent:v.root,position:Vector3.create(0,1.48,0)})
  Billboard.create(label,{billboardMode:BillboardMode.BM_Y})
  TextShape.create(label,{text,fontSize:kind.startsWith('gun-')?3:2.5,textColor:kind.startsWith('gun-')?Color4.fromHexString('#ffdb55ff'):Color4.White(),outlineColor:Color4.Black(),outlineWidth:.22})
}

function destroyVisual(visual:LootVisual){if(visual.label!==undefined)engine.removeEntity(visual.label);engine.removeEntity(visual.icon);engine.removeEntity(visual.root)}

function lootVisualSystem(dt:number,eligible:(kind:string,id:string)=>boolean){
  const seen=new Set<string>(),now=Date.now()/1000
  const player=Transform.getOrNull(engine.PlayerEntity)?.position
  for(const[entity,loot,transform]of inSession(LootState,Transform)){
    if(player&&loot.active&&(transform.position.x-player.x)**2+(transform.position.z-player.z)**2>85**2)continue
    const available=eligible(loot.kind,loot.lootId)
    if(!available&&!loot.kind.startsWith('gun-')&&!loot.kind.startsWith('ammo-'))continue
    seen.add(loot.lootId)
    let visual=visuals.get(loot.lootId)
    if(!visual&&loot.active){visual=createVisual(entity,loot.kind,loot.amount,transform.position);visuals.set(loot.lootId,visual)}
    if(!visual)continue
    ammoLabel(visual,loot.kind,loot.amount,!!player&&loot.active&&Vector3.distanceSquared(player,transform.position)<(loot.kind.startsWith('gun-')?32*32:18*18)&&Math.abs(player.y-transform.position.y)<2.1,available)
    if(loot.active&&player&&(transform.position.x-player.x)**2+(transform.position.z-player.z)**2>32**2)continue
    if(loot.active){visual.lastPosition=Vector3.clone(transform.position);const t=Transform.getMutable(visual.root),pulse=1+Math.sin(now*4+visual.seed)*.06;t.position.y=(loot.kind.startsWith('gun-')?.85:.45)+Math.sin(now*2.6+visual.seed)*.16;t.rotation=Quaternion.fromEulerDegrees(0,now*42+visual.seed*20,0);const glitch=Math.sin(now*19+visual.seed)>.93?1.16:1;if(!crate(loot.kind))Transform.getMutable(visual.icon).scale=Vector3.create(1.65*glitch,1.65/glitch,1)}
    else if(visual.phase==='idle'){visual.phase='pickup';visual.age=0;const t=Transform.getMutable(visual.root);t.parent=engine.RootEntity;t.position=Vector3.add(visual.lastPosition,Vector3.create(0,.5,0))}
  }
  for(const[id,visual]of visuals){
    if(visual.phase==='pickup'){visual.age+=dt;const t=Transform.getMutable(visual.root),p=Math.min(1,visual.age/.48),scale=Math.max(.001,1-p);t.position.y+=dt*(2.4+p*3);t.rotation=Quaternion.fromEulerDegrees(0,p*520,0);t.scale=Vector3.create(scale,scale,scale);if(p>=1){destroyVisual(visual);visuals.delete(id)}}
    else if(!seen.has(id)){destroyVisual(visual);visuals.delete(id)}
  }
}

export function setupLootVisuals(filter:()=>(kind:string,id:string)=>boolean){engine.addSystem(dt=>lootVisualSystem(dt,filter()))}
