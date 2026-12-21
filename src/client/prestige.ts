import { Animator, Entity, GltfContainer, Material, MeshRenderer, Transform, engine } from '@dcl/sdk/ecs'
import { Color4, Vector3 } from '@dcl/sdk/math'
import { getPlayer } from '@dcl/sdk/src/players'
import { room } from '../shared/messages'
import { clientState } from './state'

export type PrestigeSlot = 'hologram'|'drone'|'aura'
const thresholds: Record<PrestigeSlot, number[]> = {
  hologram:[2700,55000,150000], drone:[12000,36000,110000,150000], aura:[6000,22000,80000,150000]
}
const selected: Record<PrestigeSlot, number> = {hologram:-1,drone:-1,aura:-1}
let root: Entity|undefined
let pieces: Entity[]=[]
let shotFlashUntil=0
let companionProjectiles: {entity:Entity; age:number; channel:number}[]=[]
let muzzleFlashes:Entity[]=[]
let shotFlash:Entity|undefined
let lastUpdate=0
let prestigeSystemStarted=false
let positionWarningShown=false
let droneRoot:Entity|undefined
let droneModel:Entity|undefined
let droneRings:Entity[]=[]
let auraEntity:Entity|undefined
let shoulderGlow:Entity|undefined
let auraPhase=0
let footsteps:Entity[]=[]
let footstepTime=0
let lastFootPosition:Vector3|undefined
let footSide=1
const prestigeColors=['#298BFFFF','#25E6FFFF','#FF534FFF','#BD6CFFFF']
// v97 Creator Hub preview: visual-only, never sends equip requests or changes RP.
let previewActive=false
let previewSaved:Record<PrestigeSlot,number>|undefined
export function prestigePreviewActive(){return previewActive}
export function prestigePreviewEnable(){
  if(!clientState.localSolo)return false
  if(!previewActive){previewSaved={...selected};previewActive=true}
  return true
}
export function prestigePreviewEquip(slot:PrestigeSlot,tier:number){
  if(!previewActive||!clientState.localSolo||tier < -1||tier>=thresholds[slot].length)return false
  selected[slot]=tier;rebuild();return true
}
export function prestigePreviewRank(rank:number){
  if(!prestigePreviewEnable())return false
  const r=Math.max(0,Math.min(9,rank))
  selected.hologram=r>=9?2:r>=6?1:r>=1?0:-1
  selected.drone=r>=9?3:r>=8?2:r>=5?1:r>=3?0:-1
  selected.aura=r>=9?3:r>=7?2:r>=4?1:r>=2?0:-1
  rebuild();return true
}
export function prestigePreviewDisable(){
  if(!previewActive)return
  previewActive=false
  if(previewSaved)for(const slot of ['hologram','drone','aura'] as PrestigeSlot[])selected[slot]=previewSaved[slot]
  previewSaved=undefined;rebuild()
}
export function prestigeTier(slot:PrestigeSlot){return selected[slot]}
// Utility requires an earned and equipped reward; visual previews never grant abilities.
export function prestigeAuraProtection(){
  return !previewActive && selected.aura>=0 && (clientState.operationsData?.rp??0)>=prestigeRequirement('aura',selected.aura) ? 0.5 : 0
}
export function prestigeInsiAvailable(){
  return !previewActive && selected.hologram>=2 && (clientState.operationsData?.rp??0)>=150000
}

export function prestigeRequirement(slot:PrestigeSlot,tier:number){return thresholds[slot][tier]??Infinity}
export function prestigeSet(slot:PrestigeSlot,tier:number){
  if(previewActive)return false // preview cannot equip persistent rewards
  const rp=Math.max(0,clientState.operationsData?.rp??0)
  if(tier < -1 || tier>=thresholds[slot].length || (tier>=0&&rp<prestigeRequirement(slot,tier)))return false
  selected[slot]=tier
  if(!clientState.localSolo)void room.send('prestigeEquip',{slot,tier})
  rebuild()
  return true
}
export function prestigeApplyServer(payload:string){
  if(previewActive)return // prevent preview from altering authoritative loadout
  try {const d=JSON.parse(payload);const id=getPlayer()?.userId.toLowerCase();if(d.playerId!==id)return;for(const slot of ['hologram','drone','aura'] as PrestigeSlot[]){if(typeof d[slot]==='number')selected[slot]=d[slot]}rebuild()}catch{}
}
function piece(parent:Entity,position:Vector3,scale:Vector3,color:string,kind:'sphere'|'box'='sphere'){
  const e=engine.addEntity();Transform.create(e,{parent,position,scale});if(kind==='sphere')MeshRenderer.setSphere(e);else MeshRenderer.setBox(e)
  Material.setPbrMaterial(e,{albedoColor:Color4.fromHexString(color),emissiveColor:Color4.fromHexString(color),emissiveIntensity:2.5,metallic:.65,roughness:.3});pieces.push(e);return e
}
function rebuild(){for(const e of pieces)engine.removeEntity(e);pieces=[];shotFlash=undefined;companionProjectiles=[];muzzleFlashes=[]
  if(root){engine.removeEntity(root);root=undefined}
  droneRoot=undefined;droneModel=undefined;droneRings=[];auraEntity=undefined;shoulderGlow=undefined
  if(Object.values(selected).every(v=>v<0))return
  root=engine.addEntity();Transform.create(root,{position:Vector3.Zero()})
  if(selected.drone>=0){
    const tier=selected.drone
    // Shared Sergeant asset and approved shoulder anchor for every rank.
    // Distinct prestige tiers change colors and weapon attachment count, not GLB scale.
    const droneSrc=[
      'assets/Models/Prestige/SharedDrone_Sergeant.glb',
      'assets/Models/Prestige/SharedDrone_Captain.glb',
      'assets/Models/Prestige/SharedDrone_General.glb',
      'assets/Models/Prestige/SharedDrone_Commander.glb'
    ][Math.min(tier,3)]
    droneRoot=engine.addEntity()
    // Avatar-local shoulder mount. No independent animation or orbit.
    Transform.create(droneRoot,{parent:root,position:Vector3.create(1.05,1.58,-.12)})
    pieces.push(droneRoot)
    droneModel=engine.addEntity()
    // The shared model has a near-zero centered GLB origin. Avoid adding a second lateral offset.
    Transform.create(droneModel,{parent:droneRoot,
      position:Vector3.Zero(),scale:Vector3.create(22,22,22)})
    GltfContainer.create(droneModel,{src:droneSrc})
    pieces.push(droneModel)
    // The GLB already contains weapon geometry. No duplicate gun boxes or position dots.
    // Weapon channels (0/2/4) are defined in the loadout; combat firing still requires server logic.
    const accent=tier===0?'#236DCEFF':tier===1?'#20C9FFFF':'#E83A40FF'
    // Each muzzle is attached to the existing drone model; no extra gun meshes.
    // Four channels fit inside the shoulder companion's small visual footprint.
    for(let i=0;i<4;i++){
      const x=(i%2===0?-.17:.17),y=(i<2?-.07:.09)
      const flash=piece(droneRoot,Vector3.create(x,y,-.43),Vector3.create(.001,.001,.001),'#FFCE58FF')
      muzzleFlashes.push(flash)
    }
    shotFlash=muzzleFlashes[0]

  }
  if(selected.hologram>=0){
    const tier=Math.min(selected.hologram,3)
    const insignia=engine.addEntity()
    // Restore compact shoulder companion size; do not magnify baked GLB transforms.
    Transform.create(insignia,{parent:root,position:Vector3.create(-1.05,1.78,.22),
      scale:Vector3.create(0.75,0.75,0.75)})
    const insigniaSrc=tier===0?'Guardian_Insignia_Yellow.glb':tier===1?'Guardian_Insignia_Red.glb':'Guardian_Insignia_Tier1.glb'
    GltfContainer.create(insignia,{src:`assets/Models/Prestige/${insigniaSrc}`})
    pieces.push(insignia)
  }
  if(selected.aura>=0){
    // v120: isolated energy-aura test; no tier palette or opacity overrides.
    auraEntity=engine.addEntity()
    // The test mesh is modeled at avatar height (2.2m) and has native blue/violet materials.
    Transform.create(auraEntity,{parent:root,position:Vector3.Zero(),
      scale:Vector3.One()})
    GltfContainer.create(auraEntity,{src:'assets/Models/Prestige/BlueViolet_Energy_Aura_Test.glb'})
    pieces.push(auraEntity)
  }
  if(selected.drone>=0 || selected.hologram>=0 || selected.aura>=0){
    // Blue shoulder glow, separate from GLB material so it remains visible.
    shoulderGlow=piece(root,Vector3.create(-.37,1.63,0),Vector3.create(.16,.12,.16),'#248DFFFF')
  }
}
export function prestigeCombatChannels(){
  if(previewActive)return 0 // visual preview cannot grant combat damage
  const rp=Math.max(0,clientState.operationsData?.rp??0)
  return rp>=110000 && selected.drone>=2 ? 4 : rp>=36000 && selected.drone>=1 ? 2 : 0
}
// Visual-only: the existing solo/server combat paths remain authoritative for hits.
// Trigger once per accepted player shot, spawning one miniature projectile per active gun.
export function prestigeShot(){
  const channels=prestigeCombatChannels()
  if(!droneRoot||channels<=0)return
  shotFlashUntil=Date.now()+120
  for(let i=0;i<channels;i++){
    const x=(i%2===0?-.17:.17),y=(i<2?-.07:.09)
    const bullet=piece(droneRoot,Vector3.create(x,y,-.48),Vector3.create(.045,.045,.095),'#FFB83FFF')
    companionProjectiles.push({entity:bullet,age:0,channel:i})
  }
}
let visualErrorCount=0
function updatePrestige(dt:number){
  if(!root)return
  try {
    lastUpdate+=dt
    // SDK7's player entity is scene-local; avoid the getPlayer().position accessor
    // which can throw in some Explorer runtime builds.
    const playerTransform=Transform.getOrNull(engine.PlayerEntity)
    const p=playerTransform?.position
    if(!p || !Number.isFinite(p.x) || !Number.isFinite(p.y) || !Number.isFinite(p.z)) {
      if(!positionWarningShown){console.log('[PRESTIGE] Waiting for PlayerEntity transform');positionWarningShown=true}
      return
    }
    positionWarningShown=false
    const t=Transform.getMutable(root)
    t.position=Vector3.create(p.x,p.y,p.z)
    // Keep the Sergeant-approved right shoulder offset in avatar-local coordinates.
    // Previously the root stayed at world rotation zero, causing side-view drift.
    if(playerTransform) t.rotation=playerTransform.rotation
    if(droneRoot){
      const d=Transform.getMutable(droneRoot)
      d.position=Vector3.create(1.05,1.58,-.12)
    }
    if(auraEntity){
      // Gentle motion for this standalone test, independent of previous 10x requirements.
      auraPhase+=dt
      const a=Transform.getMutable(auraEntity)
      const angle=auraPhase*.65
      a.rotation={x:0,y:Math.sin(angle/2),z:0,w:Math.cos(angle/2)}
      a.position=Vector3.Zero()
    }
    if(shoulderGlow){
      const g=Transform.getMutable(shoulderGlow)
      const pulse=1+.22*Math.sin(lastUpdate*5)
      g.scale=Vector3.create(.16*pulse,.12*pulse,.16*pulse)
    }
    // Footstep ground-contact markers: alternate feet only while moving on the ground.
    const now=Vector3.create(p.x,p.y,p.z)
    if(lastFootPosition){
      const dx=p.x-lastFootPosition.x,dz=p.z-lastFootPosition.z
      const horizontal=Math.sqrt(dx*dx+dz*dz)
      const grounded=Math.abs(p.y-lastFootPosition.y)<.055
      footstepTime+=dt
      if(horizontal>.008 && grounded && footstepTime>.32){
        footstepTime=0;footSide*=-1
        const f=engine.addEntity()
        Transform.create(f,{position:Vector3.create(p.x+footSide*.13,p.y+.025,p.z),scale:Vector3.create(.13,.012,.24)})
        MeshRenderer.setSphere(f)
        Material.setPbrMaterial(f,{albedoColor:Color4.create(.52,.67,.75,.32),metallic:0,roughness:1})
        footsteps.push(f)
        if(footsteps.length>8)engine.removeEntity(footsteps.shift()!)
      }
    }
    lastFootPosition=now
    const flashOn=Date.now()<shotFlashUntil
    const channels=prestigeCombatChannels()
    for(let i=0;i<muzzleFlashes.length;i++){
      const f=Transform.getMutable(muzzleFlashes[i])
      const on=flashOn&&i<channels
      f.scale=on?Vector3.create(.09,.09,.12):Vector3.create(.001,.001,.001)
    }
    for(let i=companionProjectiles.length-1;i>=0;i--){
      const shot=companionProjectiles[i];shot.age+=dt
      if(shot.age>.28){engine.removeEntity(shot.entity);companionProjectiles.splice(i,1);const pi=pieces.indexOf(shot.entity);if(pi>=0)pieces.splice(pi,1);continue}
      const t=Transform.getMutable(shot.entity)
      t.position=Vector3.create(shot.channel%2===0?-.17:.17,shot.channel<2?-.07:.09,-.48-shot.age*24)
    }
  } catch(err) {
    // Prevent a broken visual from repeatedly throwing on every game frame.
    if(visualErrorCount++<3)console.log('[PRESTIGE] Visual update error:',String(err))
  }
}

export function setupPrestige(){
  if(prestigeSystemStarted)return
  prestigeSystemStarted=true
  engine.addSystem(updatePrestige)
  console.log('[PRESTIGE] v122 miniature companion projectiles and per-channel muzzle flashes; v121 solid aura, larger insignia and companion combat channels; v119: Private–Captain yellow, Major–General red, Exodus Commander original; v118: original-color basic/commander insignia, solid red mid-tier guardian, 1.5x insignia, 10x aura animation, 10% aura opacity; rank-colored guardian, translucent aura, shoulder glow and footsteps initialized')
}
