import {cityAt as occupiedPlot} from './metro'
import { groundLoot, boxSites } from './pickupSites'
import { islandAt, surfaceCm } from './groundNavigation'
export const GAME = {
  arenaSize: 480,
  centerX: 240,
  centerZ: 240,
  maxPlayers: 20,
  matchSeconds: 15 * 60,
  countdownSeconds: 10,
  resultsSeconds: 15,
  initialZoneRadius: 220,
  finalZoneRadius: 35,
  startingMaterials: 12,
  maxBuildsPerPlayer: 24,
  botCountSolo: 8,
  botCountFill: 12,
  maxEnemies: 600,
  totalMissions: 10,
  missionBasePerFamily: 20,
  missionIncreasePerFamily: 20,
  missionWaveBase: 2,
  pandoraBoxesPerRound: 3
} as const

export const OUTPOST_ZONE = {
  centerX: 96,
  centerZ: 112,
  // Covers the complete imported Outpost shell, stairs and entrance threshold.
  halfWidth: 40,
  halfDepth: 42,
  minY: 0,
  maxY: 32
} as const

// v122: the Outpost *island terrain* is the safe-zone authority.  Do not use the
// Outpost building footprint: the player can be outside the building while still on the island.
export function isInsideOutpost(position: { x: number; y: number; z: number }) {
  const dx = (position.x - 96) / 55
  const dz = (position.z - 112) / 51
  return dx * dx + dz * dz <= 1 && position.y >= OUTPOST_ZONE.minY && position.y <= OUTPOST_ZONE.maxY
}

export type WeaponId = 'pulse-rifle' | 'scattergun' | 'rail-pistol'
export type BuildKind = 'wall' | 'ramp' | 'platform' | 'bench' | 'chair' | 'bed'
export type GameMode = 'solo-bots' | 'coop-bots' | 'pvp' | 'pvp-bots'
export type Difficulty = 'easy' | 'normal' | 'hard'
export type EnemyVariant = 'standard-mutant' | 'berserker-mutant' | 'stalker-mutant' | 'infected-mutant' | 'king-mutant' | 'scout-drone' | 'attack-drone' | 'support-drone'
export type InventoryItem = 'medkit' | 'shield-cell' | 'water' | 'life-credit'

export const BOMB = {
  fuseMs: 3000,
  blastRadius: 11,
  maxDamage: 90,
  throwSpeed: 15,
  startingCount: 2
} as const

export const DIFFICULTY = {
  easy: { enemyCount: 40, damage: 0.35, detection: 0.62, speed: 0.78, reinforcementDelay: 9000, reinforcementCap: 0 },
  normal: { enemyCount: 40, damage: 0.55, detection: 0.9, speed: 0.95, reinforcementDelay: 7000, reinforcementCap: 0 },
  hard: { enemyCount: 40, damage: 0.8, detection: 1.2, speed: 1.12, reinforcementDelay: 5000, reinforcementCap: 0 }
} as const

export const ENEMIES: Record<EnemyVariant, { name: string; family: 'mutant' | 'drone'; hp: number; speed: number; damage: number; range: number; detection: number }> = {
  'standard-mutant': { name: 'Standard Mutant', family: 'mutant', hp: 180, speed: 7.2, damage: 18, range: 2.2, detection: 55 },
  'berserker-mutant': { name: 'Berserker Mutant', family: 'mutant', hp: 340, speed: 6.4, damage: 34, range: 3.2, detection: 58 },
  'stalker-mutant': { name: 'Stalker Mutant', family: 'mutant', hp: 125, speed: 8.8, damage: 16, range: 2, detection: 58 },
  'infected-mutant': { name: 'Infected Mutant', family: 'mutant', hp: 165, speed: 5.8, damage: 14, range: 18, detection: 55 },
  // v75: King Mutant is the boss mutant: roughly x2 Standard Mutant combat settings, ranged-only.
  'king-mutant': { name: 'King Mutant', family: 'mutant', hp: 360, speed: 7.2, damage: 36, range: 22, detection: 110 },
  'scout-drone': { name: 'Scout Drone', family: 'drone', hp: 55, speed: 8.2, damage: 5, range: 24, detection: 68 },
  'attack-drone': { name: 'Attack Drone', family: 'drone', hp: 99, speed: 6.2, damage: 12, range: 30, detection: 58 },
  'support-drone': { name: 'Support Drone', family: 'drone', hp: 155, speed: 5.2, damage: 6, range: 25, detection: 64 }
}

const BASE_AVATAR_URN = 'urn:decentraland:off-chain:base-avatars:'
const mutantWearables = (...items: string[]) => items.map((item) => `${BASE_AVATAR_URN}${item}`)

export const MUTANT_AVATARS = {
  'standard-mutant': {
    skin: { r: 0.35, g: 0.36, b: 0.32 }, eye: { r: 1, g: 0.03, b: 0.02 }, hair: { r: 0.08, g: 0.07, b: 0.06 },
    wearables: mutantWearables('eyebrows_07', 'mouth_03', 'eyes_08', 'black_tshirt', 'cargo_pants', 'sport_shoes', 'mohawk'),
    attackEmote: 'swingWeaponOneHand'
  },
  'berserker-mutant': {
    skin: { r: 0.43, g: 0.29, b: 0.24 }, eye: { r: 1, g: 0, b: 0 }, hair: { r: 0.05, g: 0.04, b: 0.03 },
    wearables: mutantWearables('eyebrows_06', 'mouth_04', 'eyes_09', 'red_tshirt', 'brown_pants', 'classic_shoes', 'bald'),
    attackEmote: 'swingWeaponTwoHands'
  },
  'stalker-mutant': {
    skin: { r: 0.19, g: 0.21, b: 0.19 }, eye: { r: 0.95, g: 0.02, b: 0.02 }, hair: { r: 0.03, g: 0.03, b: 0.03 },
    wearables: mutantWearables('eyebrows_05', 'mouth_02', 'eyes_10', 'striped_shirt', 'shorts', 'sneakers', 'short_hair'),
    attackEmote: 'punch'
  },
  'king-mutant': {
    skin: { r: 0.48, g: 0.22, b: 0.16 }, eye: { r: 1, g: 0.02, b: 0 }, hair: { r: 0.05, g: 0.03, b: 0.02 },
    wearables: mutantWearables('eyebrows_06', 'mouth_04', 'eyes_09', 'red_tshirt', 'cargo_pants', 'classic_shoes', 'mohawk'),
    attackEmote: 'throw'
  },
  'infected-mutant': {
    skin: { r: 0.36, g: 0.48, b: 0.18 }, eye: { r: 1, g: 0.08, b: 0 }, hair: { r: 0.13, g: 0.16, b: 0.06 },
    wearables: mutantWearables('eyebrows_04', 'mouth_04', 'eyes_11', 'green_tshirt', 'cargo_pants', 'sport_shoes', 'cool_hair'),
    attackEmote: 'throw'
  }
} as const

export const COMBAT_LAND_ZONES = [
  // v57: combat-only land/building clusters. The Outpost is intentionally excluded.
  { name: 'Exodus City', x: 240, z: 216, halfWidth: 14, halfDepth: 14 },
  { name: 'The Arena', x: 240, z: 80, halfWidth: 14, halfDepth: 12 },
  { name: 'The Ruins', x: 111, z: 296, halfWidth: 13, halfDepth: 13 },
  { name: 'The Plant', x: 270, z: 384, halfWidth: 14, halfDepth: 13 },
  { name: 'The Docks', x: 387, z: 285, halfWidth: 13, halfDepth: 13 },
  { name: 'Scavenger Camp', x: 384, z: 107, halfWidth: 13, halfDepth: 12 },
  { name: 'The Beach', x: 331, z: 384, halfWidth: 12, halfDepth: 12 }
] as const

export function isInsideCombatLand(position: { x: number; z: number }) {
  return COMBAT_LAND_ZONES.some((zone) =>
    Math.abs(position.x - zone.x) <= zone.halfWidth &&
    Math.abs(position.z - zone.z) <= zone.halfDepth
  )
}

export function mutantSpawnPoint(index:number,u:number,v:number){
 const zone=COMBAT_LAND_ZONES[index]
 const x=zone.x+u*Math.max(3,zone.halfWidth-1.8)
 const z=zone.z+v*Math.max(3,zone.halfDepth-1.8)
 // Search dry ground with body clearance when a plot or water occupies the spawn.
 for(let i=0;i<120;i++){
  const radius=1.35*Math.sqrt(i)
  const px=x+radius*Math.cos(i*2.4),pz=z+radius*Math.sin(i*2.4)
  if(!islandAt(px,pz)||occupiedPlot(px,pz)||occupiedPlot(px-.55,pz)||occupiedPlot(px+.55,pz)||occupiedPlot(px,pz-.55)||occupiedPlot(px,pz+.55))continue
  return {x:px,y:mutantSurfaceY({x:px,z:pz}),z:pz}
 }
 return {x:zone.x,y:mutantSurfaceY(zone),z:zone.z}
}
export const ENEMY_SPAWN_ZONES = COMBAT_LAND_ZONES.flatMap((zone, index) => [
  { x: zone.x, z: zone.z, family: 'mutant' as const, zoneIndex: index },
  // Offset drone anchors so a drone and mutant never begin on the exact same point.
  { x: zone.x + 0.8, z: zone.z + 0.8, family: 'drone' as const, zoneIndex: index }
])

// v75 mutant navigation surfaces. These match the authored/rebuilt bridge center-lines.
export const MUTANT_BRIDGES = [
  {a:{"x":146.51138,"z":146.30986},b:{"x":186.5629,"z":181.02118}}, // Outpost City
  {a:{"x":240,"z":133},b:{"x":240,"z":151}}, // Arena City
  {a:{"x":333.17319,"z":148.218},b:{"x":298.7319,"z":177.18}}, // Camp City
  {a:{"x":158.39824,"z":268.8814},b:{"x":183.38605,"z":248.89116}}, // Ruins City
  {a:{"x":332.11175,"z":266.2147},b:{"x":298.46461,"z":244.58439}}, // Docks City
  {a:{"x":308.60162,"z":351.14966},b:{"x":341.5799,"z":323.55559}}, // Plant Docks
  {a:{"x":243.24458,"z":280.17079},b:{"x":259.90383,"z":331.53682}}, // Plant City
  {a:{"x":175,"z":380},b:{"x":203,"z":380}}, // Base Plant
] as const

function segmentDistance2D(x:number,z:number,ax:number,az:number,bx:number,bz:number){
  const dx=bx-ax,dz=bz-az,l2=dx*dx+dz*dz;if(l2<=.0001)return Math.hypot(x-ax,z-az)
  const t=Math.max(0,Math.min(1,((x-ax)*dx+(z-az)*dz)/l2)),px=ax+t*dx,pz=az+t*dz
  return Math.hypot(x-px,z-pz)
}
// Bridge endpoints are the deck lips at the surveyed shores.
// Rail centres are 4.15 m from the axis. Keep bodies on the 6.8 m paved strip.
// End-specific slopes stop on level ground before the street setback.
export function bridgeSlopeLength(index:number,end:number){
 return index===1?(end<0?7.75:7.5):index===6?(end<0?8.25:8):3.5
}
const roads=MUTANT_BRIDGES.map(({a,b},index)=>{
 const length=Math.hypot(b.x-a.x,b.z-a.z)
 return {index,x:(a.x+b.x)/2,z:(a.z+b.z)/2,ux:(b.x-a.x)/length,uz:(b.z-a.z)/length,half:length/2}
})
type GroundPoint={x:number,z:number}
function roadAt(p:GroundPoint,extra=0){
 for(const r of roads){
  const dx=p.x-r.x,dz=p.z-r.z
  if(Math.abs(dx)>r.half+extra+5||Math.abs(dz)>r.half+extra+5)continue
  if(Math.abs(dx*r.ux+dz*r.uz)<=r.half+extra&&Math.abs(dx*r.uz-dz*r.ux)<=4.04)return r
 }
}
// Protect the approach from both flanks, including airborne pursuit.
export function protectedApproach(p:GroundPoint){
 const r=roads[0],dx=p.x-r.x,dz=p.z-r.z
 return dx*r.ux+dz*r.uz<0 && dx*r.ux+dz*r.uz>=-r.half-8 && Math.abs(dx*r.uz-dz*r.ux)<12
}
export function isOnMutantBridge(position:GroundPoint){return !!roadAt(position)}
export function deckMotion(p:GroundPoint,d:GroundPoint,step:number){
 const r=roadAt(p,1.5)
 if(!r)return
 const side=(p.x-r.x)*r.uz-(p.z-r.z)*r.ux
 const speed=Math.hypot(d.x,d.z)
 if(speed<.00001)return
 const lateral=(d.x*r.uz-d.z*r.ux)/speed
 const along=(d.x*r.ux+d.z*r.uz)/speed
 const limit=3.12
 const shift=Math.max(-step,Math.min(step,Math.max(-limit,Math.min(limit,side+lateral*step))-side))
 const forward=Math.sign(along)*Math.min(step,Math.sqrt(Math.max(0,step*step-shift*shift)))
 return {x:p.x+forward*r.ux+shift*r.uz,z:p.z+forward*r.uz-shift*r.ux}
}
export function alignedForCharge(position:GroundPoint,rotation:{x:number,y:number,z:number,w:number},target:GroundPoint){
 const dx=target.x-position.x,dz=target.z-position.z
 const forwardX=2*(rotation.x*rotation.z+rotation.w*rotation.y)
 const forwardZ=1-2*(rotation.x*rotation.x+rotation.y*rotation.y)
 return dx*forwardX+dz*forwardZ>=.96*Math.hypot(dx,dz)
}

// v103: IslandTerrain.glb is the Mutant/King walking floor.  The older code only
// treated the small building/combat rectangles as land, which made normal mutants
// drop to the river floor while they were still standing on the island mesh.
// These footprints follow the authored island shorelines/bridge approaches.
export const MUTANT_ISLAND_GROUND = [
  { name:'Outpost Island', x:96,  z:112, rx:55, rz:51 },
  { name:'Exodus City Island', x:240, z:216, rx:53, rz:52 },
  { name:'Arena Island', x:240, z:80,  rx:48, rz:48 },
  { name:'Scavenger Island', x:384, z:107, rx:49, rz:48 },
  { name:'Ruins Island', x:111, z:296, rx:42, rz:42 },
  { name:'Docks Island', x:387, z:285, rx:51, rz:46 },
  { name:'Plant Island', x:270, z:384, rx:48, rz:47 },
  { name:'Beach Island', x:336, z:384, rx:31, rz:31 }
] as const
export function isOnMutantIslandGround(position:{x:number;z:number}){
  return islandAt(position.x,position.z)
}
export function mutantSurfaceY(position:{x:number;z:number}){
  if(isOnMutantBridge(position))return 2.18
  const {x,z}=position
  const ramp=roadAt(position,8.25)
  if(ramp){
   const dx=x-ramp.x,dz=z-ramp.z
   const axis=dx*ramp.ux+dz*ramp.uz
   const t=Math.abs(axis)-ramp.half
   const run=bridgeSlopeLength(ramp.index,axis)
   if(t>=0&&t<=run&&Math.abs(dx*ramp.uz-dz*ramp.ux)<=3.4){
    const end=Math.sign(axis)*(ramp.half+run)
    const base=Math.max(108,surfaceCm(ramp.x+end*ramp.ux,ramp.z+end*ramp.uz))/100
    return Math.max(surfaceCm(x,z)/100,2.18+(base-2.18)*t/run)
   }
  }
  const floor=surfaceCm(x,z)
  if(!floor)return isOnMutantIslandGround(position)?1.2:-.45
  // Sample the stance width at ledges so the leading foot clears raised pads.
  return Math.max(floor,surfaceCm(x-.23,z),surfaceCm(x+.23,z),surfaceCm(x,z-.23),surfaceCm(x,z+.23))/100+.025
}
function landIndex(p:{x:number;z:number}){return COMBAT_LAND_ZONES.findIndex(z=>Math.abs(p.x-z.x)<=z.halfWidth&&Math.abs(p.z-z.z)<=z.halfDepth)}
export function mutantNavigationTarget(current:{x:number;z:number}, target:{x:number;z:number}){
  const ci=landIndex(current),ti=landIndex(target)
  if(ci>=0&&ci===ti)return {x:target.x,z:target.z}
  // v105 bridge traversal: once a mutant enters a bridge corridor, commit to crossing it.
  // Choosing an endpoint only from the target distance could make the mutant repeatedly
  // select the endpoint under its own feet and freeze on the bridge. Pick the opposite
  // endpoint from the mutant instead; near an exit, release it back to normal routing.
  for(const r of MUTANT_BRIDGES) if(segmentDistance2D(current.x,current.z,r.a.x,r.a.z,r.b.x,r.b.z)<=4.6){
    const ca=Math.hypot(current.x-r.a.x,current.z-r.a.z),cb=Math.hypot(current.x-r.b.x,current.z-r.b.z)
    const exit=ca<cb?r.b:r.a
    if(Math.hypot(current.x-exit.x,current.z-exit.z)>2.4)return {x:exit.x,z:exit.z}
  }
  // From land, use the bridge entrance nearest the mutant whose opposite end makes progress toward target.
  let best:{x:number;z:number}|undefined,bestScore=Infinity
  for(const r of MUTANT_BRIDGES){for(const pair of [[r.a,r.b],[r.b,r.a]] as const){const [near,far]=pair
    const approach=Math.hypot(current.x-near.x,current.z-near.z),after=Math.hypot(target.x-far.x,target.z-far.z)
    const score=approach+after*.72;if(score<bestScore){bestScore=score;best={x:near.x,z:near.z}}
  }}
  return best??{x:target.x,z:target.z}
}

export const LOCATIONS = {
  outpost: { name: 'The Outpost', x: 96, z: 112 },
  city: { name: 'Exodus City', x: 240, z: 216 },
  arena: { name: 'The Arena', x: 240, z: 80 },
  camp: { name: 'Scavenger Camp', x: 384, z: 107 },
  ruins: { name: 'The Ruins', x: 111, z: 296 },
  plant: { name: 'The Plant', x: 270, z: 384 },
  docks: { name: 'The Docks', x: 387, z: 285 },
  beach: { name: 'The Beach', x: 331, z: 384 }
} as const

export type LocationId = keyof typeof LOCATIONS

export const MISSIONS = {
  'reach-city': { name: 'Reach Exodus City', target: 'city', rewardMaterials: 8 },
  'reach-arena': { name: 'Reach the Arena', target: 'arena', rewardMaterials: 10 },
  'reach-docks': { name: 'Reach the Docks', target: 'docks', rewardMaterials: 12 }
} as const

export type MissionId = keyof typeof MISSIONS
export const MISSION_ORDER: MissionId[] = ['reach-city', 'reach-arena', 'reach-docks']

// The same verified coordinates are used by the server and local solo.
export const INTERIOR_LOOT_SPAWNS = groundLoot.map(([x,z])=>({x,z,y:1.35}))
export const FRONTIER_LOOT_SPAWNS = INTERIOR_LOOT_SPAWNS
export const PANDORA_BOX_SPAWNS = boxSites.map(([x,z])=>({x,z,y:1.92}))

// Bridges also carry loot, but at wide intervals so pickups appear individually rather than in piles.
const bridgeTrail = (ax:number, az:number, bx:number, bz:number, count:number) => Array.from({length:count}, (_,i) => {
  const t=(i+1)/(count+1)
  const side=-1.45
  const dx=bx-ax, dz=bz-az, len=Math.max(1,Math.hypot(dx,dz))
  return {x:ax+dx*t+(-dz/len)*side, y:2.75, z:az+dz*t+(dx/len)*side}
})
export const BRIDGE_LOOT_SPAWNS = MUTANT_BRIDGES.slice(0,7).flatMap(({a,b},i)=>
 bridgeTrail(a.x,a.z,b.x,b.z,i===6?5:4))

// Shuffle the fixed safe positions deterministically so every new scene load feels scattered
// without allowing two pickups to occupy the same location.
const LOOT_POOL = [...INTERIOR_LOOT_SPAWNS, ...BRIDGE_LOOT_SPAWNS]
export const WORLD_LOOT_SPAWNS = LOOT_POOL
  .map((p,index)=>({p,key:(index*73+index*index*17+41)%1009}))
  .sort((a,b)=>a.key-b.key)
  .map(({p})=>p)

export type WeaponDefinition = {
  id: WeaponId
  name: string
  damage: number
  range: number
  fireDelayMs: number
  magazine: number
  ammoField: 'ammoRifle' | 'ammoShotgun' | 'ammoPistol'
  magazineField: 'magazineRifle' | 'magazineShotgun' | 'magazinePistol'
  fireMode: string
}

export const WEAPONS: Record<WeaponId, WeaponDefinition> = {
  'pulse-rifle': {
    id: 'pulse-rifle',
    name: 'Pulse Rifle',
    damage: 22,
    range: 70,
    fireDelayMs: 190,
    magazine: 30,
    ammoField: 'ammoRifle',
    magazineField: 'magazineRifle',
    fireMode: 'AUTO'
  },
  scattergun: {
    id: 'scattergun',
    name: 'Scattergun',
    damage: 48,
    range: 18,
    fireDelayMs: 850,
    magazine: 8,
    ammoField: 'ammoShotgun',
    magazineField: 'magazineShotgun',
    fireMode: 'PUMP'
  },
  'rail-pistol': {
    id: 'rail-pistol',
    name: 'Rail Pistol',
    damage: 34,
    range: 50,
    fireDelayMs: 430,
    magazine: 12,
    ammoField: 'ammoPistol',
    magazineField: 'magazinePistol',
    fireMode: 'SEMI'
  }
}

export function isWeaponId(value: string): value is WeaponId {
  return value === 'pulse-rifle' || value === 'scattergun' || value === 'rail-pistol'
}

export function isBuildKind(value: string): value is BuildKind {
  return value === 'wall' || value === 'ramp' || value === 'platform' || value==='bench' || value==='chair' || value==='bed'
}

export function isGameMode(value: string): value is GameMode {
  return value === 'solo-bots' || value === 'coop-bots' || value === 'pvp' || value === 'pvp-bots'
}

export function isDifficulty(value: string): value is Difficulty {
  return value === 'easy' || value === 'normal' || value === 'hard'
}

export function isInventoryItem(value: string): value is InventoryItem {
  return value === 'medkit' || value === 'shield-cell' || value === 'water' || value === 'life-credit'
}

export function isMissionId(value: string): value is MissionId {
  return value === 'reach-city' || value === 'reach-arena' || value === 'reach-docks'
}
