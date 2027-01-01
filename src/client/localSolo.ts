import { isMissionUnlocked } from '../shared/missionLocks'
import { inSession } from './sessions'
import { city as plots } from '../shared/metroLayout'
import { demolished as wrecks } from '../shared/metro'
import { vehicleDamage,crossedByCar,runOverDamage } from '../shared/taxi'
import { gunStats, welcomeKit, gunBase, clearDry, dryFire, grantGunLoot } from '../shared/arsenal'
import { reportHit } from './hitFeedback'
import { supplySpawns, reservePacks, withinPickupFloor } from '../shared/roomLoot'
import { hitZone, detachable, bulletSpeed, wallDistance } from '../shared/ballistics'
import { impact, tracer } from './ballistics'
import { nearStep } from '../shared/groundNavigation'
import { clearEnemyDrop, coversPickup } from '../shared/pickupPlacement'
import { EnemyMotion, droneInterval, slamHits, mutantFootY } from '../shared/enemyMotion'
import { pacedDamage, resetPressure, RELOAD_MS } from '../shared/pacing'
import { deckMotion, alignedForCharge, BRIDGE_LOOT_SPAWNS } from '../shared/config'
import { crossesWall, beginCrowd, reserveGround, groundStep } from '../shared/groundNavigation'
import { prestigeCombatChannels, prestigeAuraProtection } from './prestige'
import {
  BotState,
  BombState,
  LootState,
  MatchState,
  PlayerState
} from '../shared/schemas'
import {
  DIFFICULTY,
  BOMB,
  ENEMIES,
  ENEMY_SPAWN_ZONES,
  COMBAT_LAND_ZONES,
  MUTANT_ISLAND_GROUND,
  mutantSurfaceY, mutantSpawnPoint,
  isOnMutantIslandGround,
  isOnMutantBridge,
  isInsideCombatLand,
  MUTANT_AVATARS,
  GAME,
  PANDORA_BOX_SPAWNS,
  WORLD_LOOT_SPAWNS,
  LOCATIONS,
  type MissionId,
  MISSIONS,
  OUTPOST_ZONE,
  isInsideOutpost,
  type BuildKind,
  type Difficulty,
  type EnemyVariant,
  type InventoryItem,
  type WeaponId
} from '../shared/config'
import {
  ColliderLayer,
  AvatarShape,
  Animator,
  Entity,
  GltfContainer,
  Material,
  MeshCollider,
  MeshRenderer,
  Raycast,
  RaycastQueryType,
  RaycastResult,
  Transform,
  engine
} from '@dcl/sdk/ecs'
import { Color4, Quaternion, Vector3 } from '@dcl/sdk/math'
import { getPlayer } from '@dcl/sdk/src/players'
import { playMutantAlertSound, playEnemyBigExplosionSound, playMutantAcidAttackSound, playEnemyMissileFireSound } from './audio'
import { clientState, notify } from './state'
import { GENERATED_MISSIONS } from '../shared/generatedMissions'
import { BADGE_GEAR, completedMissionMask, completedPlaceMask, isInGameNight, missionForIndex, missionIsFast } from '../shared/badgeTracking'

let matchEntity: Entity | undefined
let playerEntity: Entity | undefined
let started = false
let worldTick = 0
let survivalTick = 0
let previousSurvivalPosition = Vector3.Zero()
const botEntities: Entity[] = []
const lootEntities: Entity[] = []
const botLastShotAt = new Map<string, number>()
const botHasSeenPlayer = new Map<string, boolean>()
const botParts = new Map<string, Entity[]>()
const kingModels = new Map<string, Entity>()
const kingAnimationState = new Map<string, string>()
const kingAttackFlip = new Map<string, boolean>()
const kingChargeReadyAt = new Map<string,number>()
const kingChargeUntil = new Map<string,number>()
const kingChargeHit = new Set<string>()
function faceLocalMutantToPlayer(transform:ReturnType<typeof Transform.getMutable>,target:Vector3){
  const toward=Vector3.create(target.x-transform.position.x,0,target.z-transform.position.z)
  if(Vector3.length(toward)>.01)transform.rotation=Quaternion.lookRotation(Vector3.normalize(toward))
}
const localProjectiles = new Map<Entity, { velocity: Vector3; damage: number; expiresAt: number; toxic:boolean }>()
const localImpactFx = new Map<Entity,{expiresAt:number;toxic:boolean;damage:number;lastTick:number}>()
const localBombs = new Map<Entity, { velocity: Vector3; explodeAt: number; blastUntil: number; exploded: boolean }>()
let localDifficulty: Difficulty = 'normal'
let localMissionAdvanceAt = 0
const localBuildStacks = new Map<string, number>()

export function getLocalSoloMatch() {
  return matchEntity ? MatchState.getOrNull(matchEntity) : undefined
}

export function getLocalSoloPlayer() {
  return playerEntity ? PlayerState.getOrNull(playerEntity) : undefined
}

function selectedMissionPlan(wave=1){
  const gm=GENERATED_MISSIONS[Math.max(0,Math.min(GENERATED_MISSIONS.length-1,clientState.missionAcceptedIndex>=0?clientState.missionAcceptedIndex:0))]
  const scale=gm.difficulty==='SPECIAL'?4:gm.difficulty==='HARD'?3:gm.difficulty==='MEDIUM'?2:1
  const base=Math.max(4,GAME.missionBasePerFamily+scale*2+Math.floor((wave-1)*1.5))
  const set=gm.enemySet.toLowerCase()
  let mutants=0,drones=0,kings=0
  if(set.includes('mixed')){mutants=base;drones=base;kings=Math.max(1,scale)}
  else if(set.includes('mutants + drones')){mutants=base;drones=base}
  else if(set.includes('king')){mutants=Math.max(3,Math.floor(base*.6));kings=Math.max(1,scale+Math.floor(wave/3))}
  else if(set.includes('drone'))drones=Math.max(base+2,Math.floor(base*1.25))
  else mutants=Math.max(base+2,Math.floor(base*1.25))
  return {gm,mutants,drones,kings}
}
function deployMissionHostiles(wave:number){
  const plan=selectedMissionPlan(wave),base=botEntities.length
  const mutantVariants:EnemyVariant[]=['standard-mutant','berserker-mutant','stalker-mutant','infected-mutant'],droneVariants:EnemyVariant[]=['scout-drone','attack-drone','support-drone']
  for(let i=0;i<plan.mutants;i++)makeBot(base+i,mutantVariants[i%mutantVariants.length],wave,i)
  for(let i=0;i<plan.kings;i++)makeBot(base+plan.mutants+i,'king-mutant',wave,i)
  for(let i=0;i<plan.drones;i++)makeBot(base+plan.mutants+plan.kings+i,droneVariants[i%droneVariants.length],wave,i)
  return plan
}

function part(botId: string, parent: Entity, position: Vector3, scale: Vector3, color: string, mesh: 'box'|'sphere'|'cylinder'='box', emissive=false, rotation=Quaternion.Identity()) {
  const entity=engine.addEntity(); Transform.create(entity,{position,scale,rotation,parent})
  if(mesh==='sphere')MeshRenderer.setSphere(entity);else if(mesh==='cylinder')MeshRenderer.setCylinder(entity,.5,.5);else MeshRenderer.setBox(entity)
  Material.setPbrMaterial(entity,{albedoColor:Color4.fromHexString(color),emissiveColor:emissive?Color4.fromHexString(color):undefined,emissiveIntensity:emissive?2.5:0,metallic:.45,roughness:.5})
  const parts=botParts.get(botId)??[];parts.push(entity);botParts.set(botId,parts);return entity
}

function playLocalKingAnimation(botId:string, clip:string, force=false){
  const model=kingModels.get(botId); if(!model)return
  if(!force&&kingAnimationState.get(botId)===clip)return
  kingAnimationState.set(botId,clip); Animator.playSingleAnimation(model,clip)
}

function makeEnemyModel(botId:string,root:Entity,variant:EnemyVariant){
  const def=ENEMIES[variant]
  if(def.family==='drone'){
    const model=engine.addEntity();Transform.create(model,{position:Vector3.create(0,-.35,0),scale:Vector3.create(1.15,1.15,1.15),parent:root});GltfContainer.create(model,{src:'assets/Models/Drones.glb'})
    const parts=botParts.get(botId)??[];parts.push(model);botParts.set(botId,parts);return
  }
  if(variant==='king-mutant'){
    const model=engine.addEntity();Transform.create(model,{position:Vector3.create(0,0,0),scale:Vector3.One(),parent:root});GltfContainer.create(model,{src:'assets/Models/KingMutantAnimated.glb',visibleMeshesCollisionMask:0,invisibleMeshesCollisionMask:0})
    Animator.create(model,{states:[
      {clip:'Idle',playing:true,loop:true},{clip:'Walk',playing:false,loop:true},{clip:'Jump',playing:false,loop:false},
      {clip:'Roar',playing:false,loop:false},{clip:'Attack 1',playing:false,loop:false},{clip:'Attack 2',playing:false,loop:false},
      {clip:'Get Hit',playing:false,loop:false},{clip:'Death',playing:false,loop:false}
    ]})
    kingModels.set(botId,model);kingAnimationState.set(botId,'Idle')
    const parts=botParts.get(botId)??[];parts.push(model);botParts.set(botId,parts);return
  }
  const appearance=MUTANT_AVATARS[variant as keyof typeof MUTANT_AVATARS]
  AvatarShape.create(root,{id:`project-exodus-${botId}`,name:'',bodyShape:'urn:decentraland:off-chain:base-avatars:BaseMale',wearables:[...appearance.wearables],skinColor:appearance.skin,eyeColor:appearance.eye,hairColor:appearance.hair,expressionTriggerId:'',expressionTriggerTimestamp:0,emotes:[],talking:false,showOnlyWearables:false})
}

const ZOMBIE_WALK_EMOTE = 'urn:decentraland:matic:collections-v2:0xee3d536845a4750906b3dbc66629f6aed3023f27:5'
 const localMutantWalkStates=new Map<string,boolean>()
 function playLocalMutantEmote(entity:Entity,emote:string){const avatar=AvatarShape.getMutableOrNull(entity);if(!avatar)return;avatar.expressionTriggerId=emote;avatar.expressionTriggerTimestamp=(avatar.expressionTriggerTimestamp??0)+1}

let nextLocalId=0
function makeBot(index: number, forcedVariant?:EnemyVariant, missionNumber=1, spawnOrdinal=index) {
  const mutants:EnemyVariant[]=['standard-mutant','standard-mutant','berserker-mutant','stalker-mutant','infected-mutant'],drones:EnemyVariant[]=['scout-drone','attack-drone','attack-drone','support-drone']
  const provisionalFamily=forcedVariant?ENEMIES[forcedVariant].family:ENEMY_SPAWN_ZONES[index%ENEMY_SPAWN_ZONES.length].family
  const eligibleZones=ENEMY_SPAWN_ZONES.filter((candidate)=>candidate.family===provisionalFamily),zone=eligibleZones[index%eligibleZones.length]
  const variant=forcedVariant??(zone.family==='mutant'?mutants[index%mutants.length]:drones[index%drones.length]),def=ENEMIES[variant],botId=`local-enemy-${nextLocalId++}`
  const entity = engine.addEntity()
  const slot = Math.floor(index / Math.max(1, eligibleZones.length))
  const seedBase = index + slot * 131 + (def.family === 'drone' ? 7919 : 3571)
  let position: Vector3
  if(def.family==='drone'){
    const islandZones=COMBAT_LAND_ZONES.slice(1,7),perIsland=Math.max(3,missionNumber*3),islandSlots=islandZones.length*perIsland,ordinal=spawnOrdinal
    if(ordinal<islandSlots){const islandIndex=Math.floor(ordinal/perIsland)%islandZones.length,local=ordinal%perIsland,land=islandZones[islandIndex],ring=Math.floor(local/6),angle=(local%6)*(Math.PI*2/6)+ring*.41+islandIndex*.27,radius=7+ring*4.2+(local%3)*1.1;position=Vector3.create(land.x+Math.cos(angle)*radius,6.5+((local+islandIndex)%6)*.8,land.z+Math.sin(angle)*radius)}
    else{const roam=ordinal-islandSlots,t=(roam+1)/(Math.max(1,missionNumber*2)+1),routes=[[124,292,226,222],[254,218,373,282],[252,226,267,370],[254,204,371,112],[284,384,346,384],[240,94,240,202]],r=routes[roam%routes.length],lane=Math.floor(roam/routes.length),side=((lane%2)*2-1)*(5+Math.floor(lane/2)*3),dx=r[2]-r[0],dz=r[3]-r[1],len=Math.max(1,Math.hypot(dx,dz));position=Vector3.create(r[0]+dx*t+(-dz/len)*side,7.5+(roam%5)*.9,r[1]+dz*t+(dx/len)*side)}
  }else{
    const seedX=((seedBase*73+19)%1009)/1008,seedZ=((seedBase*151+47)%1013)/1012
    position=mutantSpawnPoint(zone.zoneIndex,seedX*2-1,seedZ*2-1)
  }
  if(def.family==='mutant')position=Vector3.create(position.x,mutantFootY(position,variant==='king-mutant'),position.z)
  Transform.create(entity, { position, scale: variant==='king-mutant'?Vector3.create(10.0,10.0,10.0):Vector3.One() })
  MeshCollider.setBox(entity, ColliderLayer.CL_POINTER)
  BotState.create(entity, { botId, displayName:def.name,hp:def.hp,active:true,targetId:'',family:def.family,variant,aiState:'patrol',maxHp:def.hp,damage:Math.round(def.damage*DIFFICULTY[localDifficulty].damage),speed:def.speed*DIFFICULTY[localDifficulty].speed*1.35,detection:def.detection*DIFFICULTY[localDifficulty].detection,homeX:position.x,homeZ:position.z,lastKnownX:position.x,lastKnownZ:position.z,lastSeenAt:0,stateUntil:0,attackReadyAt:0,reinforcementLevel:0,airborne:def.family==='drone'})
  makeEnemyModel(botId,entity,variant)
  if(def.family==='mutant') Raycast.create(entity,{originOffset:Vector3.create(0,.7,0),direction:{ $case:'globalDirection',globalDirection:Vector3.Forward()},maxDistance:1.4,queryType:RaycastQueryType.RQT_HIT_FIRST,timestamp:Date.now()})
  motion.register(entity,variant==='king-mutant')
  botEntities.push(entity)
}

function makeLoot(index: number) {
  const cache = index < WORLD_LOOT_SPAWNS.length ? undefined : supplySpawns[index - WORLD_LOOT_SPAWNS.length]
  const spawn = cache ?? WORLD_LOOT_SPAWNS[index]
  const kinds = ['ammo-rifle','ammo-shotgun','ammo-pistol','bomb','materials','medkit','ammo-rifle','shield-cell','ammo-pistol','water'] as const
  const kind = cache?.kind ?? (spawn===BRIDGE_LOOT_SPAWNS[0]?'gun-rail-pistol':spawn===BRIDGE_LOOT_SPAWNS[1]?'ammo-pistol':spawn===BRIDGE_LOOT_SPAWNS[2]?'ammo-rifle':kinds[index % kinds.length])
  const insideOutpost = Math.abs(spawn.x - OUTPOST_ZONE.centerX) <= OUTPOST_ZONE.halfWidth && Math.abs(spawn.z - OUTPOST_ZONE.centerZ) <= OUTPOST_ZONE.halfDepth
  if (insideOutpost) return
  const amount = reservePacks[kind] || (kind === 'ammo-rifle' ? 30 : kind === 'ammo-shotgun' ? 8 : kind === 'ammo-pistol' ? 18 : kind === 'materials' ? 5 : 1)
  const entity = engine.addEntity()
  Transform.create(entity, { position: Vector3.create(spawn.x, spawn.y ?? 1.05, spawn.z), scale: Vector3.create(0.85, 0.85, 0.85) })
  LootState.create(entity, { lootId: cache ? `room-${cache.building}-${cache.floor}` : `local-loot-${index}`, kind, amount, active: true })
  lootEntities.push(entity)
}

function makePandoraBox(index: number) {
  const spawn=PANDORA_BOX_SPAWNS[(index*2+1)%PANDORA_BOX_SPAWNS.length],entity=engine.addEntity()
  Transform.create(entity,{position:Vector3.create(spawn.x,1.92,spawn.z),scale:Vector3.create(1.15,.9,.95),rotation:Quaternion.fromEulerDegrees(0,45,0)})
  MeshRenderer.setBox(entity);MeshCollider.setBox(entity,ColliderLayer.CL_POINTER)
  Material.setPbrMaterial(entity,{albedoColor:Color4.fromHexString('#222633ff'),emissiveColor:Color4.fromHexString('#b838ffff'),emissiveIntensity:3.2,metallic:.72,roughness:.28})
  LootState.create(entity,{lootId:`local-pandora-${index}`,kind:'life-credit',amount:1,active:true});lootEntities.push(entity)
}

function makeDroneAmmoDrop(bot:ReturnType<typeof BotState.get>,position:Vector3){
  const drop=clearEnemyDrop(position)
  if(!drop)return
  const reward=bot.variant==='support-drone'?{kind:'ammo-shotgun',amount:8}:bot.variant==='scout-drone'?{kind:'ammo-pistol',amount:18}:{kind:'ammo-rifle',amount:30}
  const entity=engine.addEntity()
  Transform.create(entity,{position:drop,scale:Vector3.create(.9,.5,.68),rotation:Quaternion.fromEulerDegrees(0,35,0)})
  LootState.create(entity,{lootId:`local-drone-ammo-${bot.botId}-${Date.now()}`,kind:reward.kind,amount:reward.amount,active:true})
  lootEntities.push(entity)
}

export function startLocalSolo(difficulty: Difficulty = 'normal') {
  if (started) return
  started = true
  localDifficulty = difficulty
  const now = Date.now()
  matchEntity = engine.addEntity()
  MatchState.create(matchEntity, {
    destroyedCity:'',
    phase: 'active', mode: 'solo-bots', round: 1, startsAt: now, endsAt: now + GAME.matchSeconds * 1000,
    alivePlayers: DIFFICULTY[difficulty].enemyCount + 1, zoneRadius: GAME.initialZoneRadius, heartbeat: now,
    winner: '', announcement: 'Local solo survival active', difficulty, threatLevel: 1
  })
  playerEntity = engine.addEntity()
  const profile = getPlayer()
  clearDry(profile?.userId.toLowerCase() ?? 'local-player')
  carHits.clear();propDamage.clear()
  lastLocalShot=0
  localReloadUntil=0
  PlayerState.create(playerEntity, {
    ...welcomeKit,
    playerId: profile?.userId.toLowerCase() ?? 'local-player', displayName: profile?.name ?? 'Exodus Runner',
    hp: 100, shield: 50, kills: 0, deaths: 0, materials: 0, buildStock:0,missionParts:0,claimedParts:'',petrol:360,boostId:0,jetpack:false,gas:0,researchLevel:0, 
    equippedWeapon: 'pulse-rifle', lifeCredits: 0, stamina: 100, hunger: 100, thirst: 100,
    missionId: 'reach-city', missionComplete: false, missionsCompleted: 0, mutantKills:0, droneKills:0, lootCollected:0, explosivesUsed:0, healingDone:0, watersUsed:0, tradesCompleted:0, soloMissions:0, coopMissions:0, suppliesDelivered:0, outpostDefenses:0, cleanSweeps:0, locationsDiscovered:0, missionTypesMask:0, noHitMissions:0, headshots:0, legendaryLoot:0, weaponsCollected:0, medkitsUsed:0, ammoRoundsCollected:0, gearTypesMask:0, badgeGearUsedMask:0, badgePlacesMask:0, explosiveKills:0, speedRuns:0, nightMissions:0, missionDamageTaken:0, missionStartedAt:now, joined: true, alive: true
  })
  const initialPlan=deployMissionHostiles(1)
  MatchState.getMutable(matchEntity).announcement=`${initialPlan.gm.name} — MUTANTS ${initialPlan.mutants} • DRONES ${initialPlan.drones} • KINGS ${initialPlan.kings}`
  for (let index = 0; index < WORLD_LOOT_SPAWNS.length + supplySpawns.length; index += 1) makeLoot(index)
  for (let index = 0; index < GAME.pandoraBoxesPerRound; index += 1) makePandoraBox(index)
  engine.addSystem(localSoloSystem)
}

function pointToRayDistance(origin: Vector3, direction: Vector3, point: Vector3) {
  const relative = Vector3.subtract(point, origin)
  const along = Vector3.dot(relative, direction)
  if (along < 0) return { along, miss: Number.POSITIVE_INFINITY }
  return { along, miss: Vector3.distance(point, Vector3.add(origin, Vector3.scale(direction, along))) }
}

const playerShotProbes=new Map<Entity,Entity>()
function playerShotClear(target:Entity,origin:Vector3,targetPos:Vector3){
  let e=playerShotProbes.get(target)
  if(!e){e=engine.addEntity();Transform.create(e,{position:Vector3.clone(origin)});Raycast.create(e,{originOffset:Vector3.Zero(),direction:{$case:'globalDirection',globalDirection:Vector3.Forward()},maxDistance:1,queryType:RaycastQueryType.RQT_HIT_FIRST,timestamp:Date.now()});playerShotProbes.set(target,e)}
  const dist=Vector3.distance(origin,targetPos),hit=RaycastResult.getOrNull(e)?.hits?.[0],clear=!hit||hit.length>=Math.max(.5,dist-.8)
  Transform.getMutable(e).position=Vector3.clone(origin);const r=Raycast.getMutable(e);r.originOffset=Vector3.Zero();r.direction={$case:'globalDirection',globalDirection:Vector3.normalize(Vector3.subtract(targetPos,origin))};r.maxDistance=dist;r.timestamp=Date.now()
  return clear
}

let lastLocalShot=0
let localReloadUntil=0
export function fireLocalWeapon(direction: Vector3) {
  if(Date.now()<localReloadUntil)return 'Reloading'
  if (!playerEntity) return 'Solo training is loading'
  const player = PlayerState.getMutable(playerEntity)
  const weapon = gunStats(player)
  const playerTransform = Transform.getOrNull(engine.PlayerEntity)
  if (!playerTransform) return 'Player position unavailable'
  if (isInsideOutpost(playerTransform.position)) return 'Weapons are secured inside the Outpost'
  const now=Date.now()
  if(now-lastLocalShot<weapon.fireDelayMs)return ''
  if(player[weapon.magazineField]<=0)return dryFire(player,now)
  lastLocalShot=now
  clearDry(player.playerId)
  const base=gunBase(weapon.gunId)
  player[weapon.magazineField] -= 1
  player.badgeGearUsedMask |= base==='pulse-rifle'?BADGE_GEAR.rifle:base==='rail-pistol'?BADGE_GEAR.pistol:BADGE_GEAR.shotgun
  const origin = Vector3.create(playerTransform.position.x, playerTransform.position.y + 1.35, playerTransform.position.z)
  const id=--localShotId
  tracer({id,origin,direction,weapon:base},true)
  localRounds.push({id,origin,direction,speed:bulletSpeed(base),remaining:Math.max(90,weapon.range),damage:weapon.damage*(1+prestigeCombatChannels())})
  return 'Shot fired'
}
let localShotId=0
const localRounds:{id:number,origin:Vector3,direction:Vector3,speed:number,remaining:number,damage:number}[]=[]
function advanceLocalRounds(dt:number,player:ReturnType<typeof PlayerState.getMutable>){
 for(let i=localRounds.length-1;i>=0;i--){
  const shot=localRounds[i],{id,origin,direction}=shot
  const length=Math.min(shot.speed*dt,shot.remaining),wall=wallDistance(origin,direction,length)
  let closest:Entity|undefined,part='',critical=false,distance=Math.min(length,wall)
  for(const e of botEntities){
    const b=BotState.getOrNull(e),t=Transform.getOrNull(e)
    if(!b?.active||!t||isInsideOutpost(t.position))continue
    const h=hitZone(origin,direction,distance,t,b.variant)
    if(!h||h.distance>=wall)continue
    closest=e;part=h.zone.part;critical=h.zone.critical;distance=h.distance
  }
  const position=Vector3.add(origin,Vector3.scale(direction,distance))
  shot.origin=position;shot.remaining-=distance
  if(closest===undefined&&wall===Infinity&&shot.remaining>.001)continue
  localRounds.splice(i,1)
  if(closest===undefined){
   impact({id,position,direction,part:wall<Infinity?'wall':'',variant:'',critical:false,sever:false,body:position,yaw:0})
   continue
  }
  damageSoloBot(closest,player,shot.damage,part,critical,id,position,direction)
 }
}
function damageSoloBot(closest:Entity,player:ReturnType<typeof PlayerState.getMutable>,damage:number,part:string,critical:boolean,id:number,position:Vector3,direction:Vector3){
  const bot=BotState.getMutable(closest),t=Transform.getMutable(closest)
  if(part==='head')player.headshots++
  const before=bot.hp
  bot.hp=Math.max(0,bot.hp-damage*(critical?2:1))
  reportHit(bot.botId,bot.hp,Math.round(before-bot.hp),bot.family==='drone')
  const sever=bot.hp===0&&bot.family==='mutant'&&detachable(part)
  impact({id,position,direction,part,variant:bot.variant,critical,sever,body:Vector3.clone(t.position),yaw:2*Math.atan2(t.rotation.y,t.rotation.w)*180/Math.PI})
  if(sever)t.scale=Vector3.create(.001,.001,.001)
  bot.aiState = 'alert'
  if(bot.variant==='king-mutant'){bot.stateUntil=Date.now()+700;playLocalKingAnimation(bot.botId,'Get Hit',true)}else if(bot.family==='mutant')playLocalMutantEmote(closest,'getHit')
  bot.lastSeenAt = Date.now()
  if (bot.hp === 0) {
    bot.active = false
    bot.aiState = 'dead'
    if(bot.variant==='king-mutant')playLocalKingAnimation(bot.botId,'Death',true);else if(bot.family==='mutant')playLocalMutantEmote(closest,'knockOut')
    const defeatedTransform=Transform.getMutable(closest)
    if(bot.family==='drone'||bot.variant==='king-mutant')makeDroneAmmoDrop(bot,defeatedTransform.position)
    if(bot.variant!=='king-mutant') defeatedTransform.rotation = Quaternion.fromEulerDegrees(0,0,bot.family==='mutant'?82:28)
    fallen.set(closest,Date.now()+3000)
    player.kills += 1
    if(bot.family==='mutant')player.mutantKills+=1;else if(bot.family==='drone')player.droneKills+=1
    player.materials += bot.variant === 'berserker-mutant' || bot.variant === 'support-drone' ? 5 : 3
  }
}

export function selectLocalWeapon(weapon: WeaponId) {
  if (!playerEntity) return 'Inventory is loading'
  const player=PlayerState.getMutable(playerEntity)
  if(player.equippedWeapon!==weapon)clearDry(player.playerId)
  player.equippedWeapon=weapon
  return `${gunStats(player).name} equipped`
}

export function reloadLocalWeapon() {
  if(Date.now()<localReloadUntil)return 'Reloading'
  if (!playerEntity) return 'Inventory is loading'
  const player = PlayerState.getMutable(playerEntity)
  const weapon = gunStats(player)
  if(weapon.gunId==='empty')return 'Find a gun first'
  const moved = Math.min(weapon.magazine - player[weapon.magazineField], player[weapon.ammoField])
  if (moved <= 0) return player[weapon.magazineField] >= weapon.magazine ? 'Magazine already full' : 'No reserve ammunition'
  localReloadUntil=Date.now()+RELOAD_MS
  player[weapon.ammoField] -= moved
  player[weapon.magazineField] += moved
  return `${weapon.name} reloaded`
}

export function throwLocalBomb(direction: Vector3) {
  if (!playerEntity) return 'Solo training is loading'
  const player = PlayerState.getMutable(playerEntity), playerTransform = Transform.getOrNull(engine.PlayerEntity)
  if (!player.alive || !playerTransform) return 'Bombs are unavailable'
  if (isInsideOutpost(playerTransform.position)) return 'Explosives are secured inside the Outpost'
  if (player.bombs <= 0) return 'No bombs - find a purple bomb pickup'
  player.bombs -= 1
  player.explosivesUsed+=1
  player.badgeGearUsedMask |= BADGE_GEAR.bomb
  const entity = engine.addEntity(), velocity = Vector3.add(Vector3.scale(direction, BOMB.throwSpeed), Vector3.create(0, 5.6, 0))
  // Start at the visible right-hand side of the FPS view, then throw toward the aim direction.
  const right=Vector3.normalize(Vector3.create(direction.z,0,-direction.x))
  Transform.create(entity,{position:Vector3.create(playerTransform.position.x+direction.x*.55+right.x*.38,playerTransform.position.y+1.12,playerTransform.position.z+direction.z*.55+right.z*.38),scale:Vector3.create(.34,.34,.34)})
  MeshRenderer.setSphere(entity);Material.setPbrMaterial(entity,{albedoColor:Color4.fromHexString('#25291fff'),emissiveColor:Color4.fromHexString('#9b25ffff'),emissiveIntensity:1.7,metallic:.58,roughness:.44})
  BombState.create(entity,{bombId:`local-bomb-${Date.now()}`,ownerId:'local-player',phase:'thrown',explodeAt:Date.now()+BOMB.fuseMs,expiresAt:0,velocityX:velocity.x,velocityY:velocity.y,velocityZ:velocity.z})
  localBombs.set(entity,{velocity,explodeAt:Date.now()+BOMB.fuseMs,blastUntil:0,exploded:false})
  return `Bomb thrown - ${player.bombs} remaining`
}

function updateLocalBombs(dt:number, player:ReturnType<typeof PlayerState.getMutable>){
  const now=Date.now()
  for(const[entity,state]of localBombs){const transform=Transform.getMutableOrNull(entity);if(!transform){localBombs.delete(entity);continue}
    if(!state.exploded){state.velocity=Vector3.create(state.velocity.x,state.velocity.y-9.8*dt,state.velocity.z);const next=Vector3.add(transform.position,Vector3.scale(state.velocity,dt));if(next.y<=.35){next.y=.35;state.velocity=Vector3.create(state.velocity.x*.72,Math.abs(state.velocity.y)*.28,state.velocity.z*.72)}transform.position=next;transform.rotation=Quaternion.fromEulerDegrees(now*.22,now*.31,now*.17)
      if(now>=state.explodeAt){state.exploded=true;state.blastUntil=now+520;BombState.getMutable(entity).phase='blast';Material.setPbrMaterial(entity,{albedoColor:Color4.fromHexString('#fff0a0e8'),emissiveColor:Color4.fromHexString('#ff7a18ff'),emissiveIntensity:12});for(const botEntity of botEntities){const bot=BotState.getMutableOrNull(botEntity),botTransform=Transform.getOrNull(botEntity);if(!bot?.active||!botTransform)continue;const distance=Vector3.distance(transform.position,botTransform.position);if(distance>BOMB.blastRadius)continue;bot.hp=Math.max(0,bot.hp-Math.max(12,Math.round(BOMB.maxDamage*(1-distance/BOMB.blastRadius))));bot.aiState='alert';if(bot.hp===0){bot.active=false;bot.aiState='dead';if(bot.variant==='king-mutant')playLocalKingAnimation(bot.botId,'Death',true);if(bot.family==='drone'||bot.variant==='king-mutant')makeDroneAmmoDrop(bot,botTransform.position);fallen.set(botEntity,now+3000);player.kills+=1;player.explosiveKills+=1;if(bot.family==='mutant')player.mutantKills+=1;else if(bot.family==='drone')player.droneKills+=1}}}
    }else{const life=1-Math.max(0,state.blastUntil-now)/520,size=.4+Math.sin(Math.min(1,life)*Math.PI)*BOMB.blastRadius*.8;transform.scale=Vector3.create(size,size,size);if(now>=state.blastUntil){engine.removeEntity(entity);localBombs.delete(entity)}}
  }
}

export function useLocalItem(item: InventoryItem) {
  if (!playerEntity) return 'Inventory is loading'
  const player = PlayerState.getMutable(playerEntity)
  if (item === 'life-credit') {
    if (player.lifeCredits <= 0) return 'No Life Credits'
    if (player.hp >= 100) return 'Health is already full'
    player.lifeCredits -= 1
    player.hp = 100
    return 'Life Credit restored full health'
  }
  if (item === 'medkit') {
    if (player.medkits <= 0) return 'No medkits'
    if (player.hp >= 100) return 'Health is already full'
    player.medkits -= 1
    player.hp = Math.min(100, player.hp + 40)
    player.medkitsUsed+=1;player.badgeGearUsedMask|=BADGE_GEAR.medkit
    return 'Medkit restored 40 health'
  }
  if (item === 'water') {
    if (player.water <= 0) return 'No water'
    if (player.stamina >= 100) return 'Stamina is already full'
    player.water -= 1
    player.stamina = Math.min(100, player.stamina + 45)
    player.watersUsed+=1;player.badgeGearUsedMask|=BADGE_GEAR.water
    return 'Water restored stamina for faster running'
  }
  if (player.shieldCells <= 0) return 'No shield cells'
  if (player.shield >= 100) return 'Shield is already full'
  player.shieldCells -= 1
  player.shield = Math.min(100, player.shield + 30)
  return 'Shield cell restored 30 shield'
}

export function acceptLocalMission(missionId:MissionId,index:number) {
  if (!playerEntity || !matchEntity) return 'Mission system is loading'
  if (!isMissionUnlocked(index,clientState.completedGeneratedMissions)) return 'Mission locked'
  const player = PlayerState.getMutable(playerEntity)
  if(clientState.missionAcceptedIndex!==index)clientState.missionMemoryFound=clientState.missionDataRamFound=0
  clientState.missionAcceptedIndex=clientState.missionTerminalSelected=index
  player.missionId=missionId
  player.missionComplete=false
  player.missionStartedAt=Date.now()
  player.missionDamageTaken=0
  MatchState.getMutable(matchEntity).threatLevel=index%GAME.totalMissions+1
  respawnLocalPlayer('rejoin')
  return GENERATED_MISSIONS[index].name+' accepted'
}

export function buyLocalSupply(item: string) {
  if (!playerEntity) return 'Trader is loading'
  if(item!=='medkit'&&item!=='water')return 'Ammunition must be scavenged from the island'
  const player = PlayerState.getMutable(playerEntity)
  const price = item === 'medkit' ? 6 : 3
  if (player.materials < price) return 'Not enough materials'
  player.materials -= price
  if (item === 'medkit') player.medkits += 1
  else if (item === 'water') player.water += 1
  return `Purchased ${item.replace('-', ' ')}`
}

export function respawnLocalPlayer(choice: 'continue' | 'rejoin' | 'outpost') {
  if (!playerEntity || !matchEntity) return 'Respawn is unavailable'
  const player = PlayerState.getMutable(playerEntity)
  localRounds.length=0
  resetPressure(player.playerId)
  clearDry(player.playerId)
  carHits.clear();propDamage.clear()
  lastLocalShot=0
  localReloadUntil=0
  player.hp = 100
  player.shield = 50
  player.stamina = 100
  player.hunger = 100
  player.thirst = 100
  player.alive = true
  botHasSeenPlayer.clear()
  player.joined = choice === 'continue' || choice === 'rejoin'
  const match = MatchState.getMutable(matchEntity)
  if (choice === 'continue') {
    // Keep current mission, remaining enemies, kills and pickups exactly where they were.
    match.phase = 'active'
    match.announcement = 'Mission resumed — previous elimination progress preserved'
  } else if (choice === 'rejoin') {
    match.phase = 'active'
    match.round += 1
    match.startsAt = Date.now()
    match.endsAt = Date.now() + GAME.matchSeconds * 1000
    match.winner = ''
    const retryWave=Math.max(1,match.threatLevel)
    match.announcement = 'New solo deployment active'
    match.threatLevel = 0
    for(const entity of [...botEntities])clearEnemy(entity)
    motion.clear()
    localMissionAdvanceAt=0
    match.threatLevel=retryWave
    deployMissionHostiles(retryWave)
    for(const entity of lootEntities) engine.removeEntity(entity)
    lootEntities.length=0
    for(const entity of localBombs.keys()) engine.removeEntity(entity)
    localBombs.clear()
    for(let index=0;index<WORLD_LOOT_SPAWNS.length+supplySpawns.length;index+=1)makeLoot(index)
    for(let index=0;index<GAME.pandoraBoxesPerRound;index+=1)makePandoraBox(index+match.round)
  } else {
    match.phase = 'lobby'
    match.announcement = 'Safe at the Outpost. Deploy when ready.'
  }
  return choice
}

export function deployLocalBuild(kind: BuildKind, position: Vector3, yaw: number) {
  if (!playerEntity) return 'Build system is loading'
  const player = PlayerState.getMutable(playerEntity)
  const playerTransform=Transform.getOrNull(engine.PlayerEntity)
  if(playerTransform&&isInsideOutpost(playerTransform.position))return 'Building is disabled inside the Outpost'
  if(!player.buildStock)return 'Collect mission building supplies first'
  const sx=Math.round(position.x/2)*2, sz=Math.round(position.z/2)*2, stackKey=`${kind}:${sx}:${sz}:${Math.round(yaw/15)*15}`, level=localBuildStacks.get(stackKey)??0
  const baseY=kind==='wall'?1.335:kind==='ramp'?1.404:1.48, stepY=kind==='wall'?3.115:kind==='ramp'?3.208:.289
  if(level===0 && coversPickup({x:sx,z:sz}))return 'Move the build away from the pickup'
  const entity = engine.addEntity()
  localBuildStacks.set(stackKey,level+1)
  Transform.create(entity, { position: Vector3.create(sx,baseY+level*stepY,sz), scale: Vector3.One(), rotation: Quaternion.fromEulerDegrees(0,yaw,0) })
  GltfContainer.create(entity,{src:kind==='wall'?'assets/Models/BuildWall.glb':kind==='ramp'?'assets/Models/BuildRamp.glb':'assets/Models/BuildFloor.glb',visibleMeshesCollisionMask:ColliderLayer.CL_POINTER|ColliderLayer.CL_PHYSICS,invisibleMeshesCollisionMask:ColliderLayer.CL_POINTER|ColliderLayer.CL_PHYSICS})
  player.buildStock--
  return `${kind} deployed`
}

export function takeLocalLoot(id:string){
  const playerPosition=Transform.getOrNull(engine.PlayerEntity)?.position
  if(!playerPosition||!playerEntity)return
  const player=PlayerState.getMutable(playerEntity)
  if(!player.alive)return
  for (const entity of lootEntities) {
    const loot=LootState.getOrNull(entity)
    if(!loot||loot.lootId!==id)continue
    const transform = Transform.getOrNull(entity)
    if (!loot?.active || !transform || Math.hypot(playerPosition.x-transform.position.x, playerPosition.z-transform.position.z) > 4.5) continue
    if(!withinPickupFloor(id,playerPosition,transform.position)||(loot.kind!=='petrol'&&crossesWall(playerPosition,transform.position)))return
    if(loot.kind==='petrol'){
      if(player.petrol>=600)return
      player.petrol=Math.min(600,player.petrol+200)
    }
    else if (loot.kind === 'life-credit') player.lifeCredits += loot.amount
    else if (loot.kind === 'materials') player.materials += loot.amount
    else if (loot.kind === 'medkit') player.medkits += loot.amount
    else if (loot.kind === 'shield-cell') player.shieldCells += loot.amount
    else if (loot.kind === 'water') player.water += loot.amount
    else if (loot.kind === 'bomb') player.bombs += loot.amount
    else if(!grantGunLoot(player,loot.kind,loot.amount))return
    if(loot.kind.startsWith('gun-')){
      player.weaponsCollected++
      notify(gunStats(player).name+' equipped',2)
    }
    if(loot.kind.startsWith('ammo-'))player.ammoRoundsCollected+=loot.amount
    player.lootCollected += 1
    if(loot.kind.startsWith('ammo-')) { player.weaponsCollected += 1; notify(loot.kind.slice(5).toUpperCase()+' AMMO  +'+loot.amount,2) }
    if(player.lootCollected%25===0) player.legendaryLoot += 1
    LootState.getMutable(entity).active = false
    Transform.getMutable(entity).position.y = -20
  }
}

function escalateLocalThreat(match:ReturnType<typeof MatchState.getMutable>){
  match.threatLevel+=1
  const remaining=Math.max(0,GAME.maxEnemies-botEntities.filter((entity)=>BotState.getOrNull(entity)?.active).length)
  const waveSize=Math.min(remaining,GAME.missionWaveBase+Math.min(4,Math.floor((match.threatLevel-1)/2)))
  const wave:EnemyVariant[]=['standard-mutant','attack-drone','stalker-mutant','scout-drone','infected-mutant','support-drone']
  for(let index=0;index<waveSize;index+=1)makeBot(botEntities.length,wave[index%wave.length])
  match.announcement=`Mission complete — threat level ${match.threatLevel}. ${waveSize} new hostiles detected.`
}

function fireLocalEnemyProjectile(origin:Vector3, target:Vector3, damage:number, toxic:boolean){
  if(toxic)playMutantAcidAttackSound();else playEnemyMissileFireSound()
  const direction=Vector3.normalize(Vector3.subtract(Vector3.create(target.x,target.y+1,target.z),origin)),entity=engine.addEntity()
  Transform.create(entity,{position:Vector3.clone(origin),scale:Vector3.create(toxic?.42:.22,toxic?.42:.22,toxic?.42:.65),rotation:Quaternion.multiply(Quaternion.lookRotation(direction),Quaternion.fromEulerDegrees(0,270,0))})
  if(toxic){GltfContainer.create(entity,{src:'assets/Models/MutantBullet_v66.glb',visibleMeshesCollisionMask:0,invisibleMeshesCollisionMask:0});Transform.getMutable(entity).scale=Vector3.create(1.36,1.36,1.36)}else{GltfContainer.create(entity,{src:'assets/Models/DroneBullet_v65.glb'});Transform.getMutable(entity).scale=Vector3.create(1.36,1.36,1.36)}
  Raycast.create(entity,{originOffset:Vector3.Zero(),direction:{ $case:'globalDirection',globalDirection:direction},maxDistance:1.25,queryType:RaycastQueryType.RQT_HIT_FIRST,timestamp:Date.now()})
  localProjectiles.set(entity,{velocity:Vector3.scale(direction,toxic?8:11),damage:Math.max(1,Math.round(damage*2)),expiresAt:Date.now()+4200,toxic})
}

function damageLocalPlayer(player:ReturnType<typeof PlayerState.getMutable>,damage:number){
  const position=Transform.getOrNull(engine.PlayerEntity)?.position
  if(!player.alive||(position&&isInsideOutpost(position)))return
  const applied=pacedDamage(player.playerId,damage*(1-prestigeAuraProtection()))
  if(!applied)return
  const absorbed=Math.min(player.shield,applied)
  player.missionDamageTaken+=applied
  player.shield-=absorbed
  player.hp=Math.max(0,player.hp-applied+absorbed)
  if(!player.hp){player.alive=false;player.deaths++}
}

function spawnLocalImpact(position:Vector3,toxic:boolean,damage:number){
  if(!toxic)playEnemyBigExplosionSound()
  const now=Date.now(),count=Math.max(0,Math.min(toxic?6:10,48-localImpactFx.size))
  for(let i=0;i<count;i++){
    const a=(i/count)*Math.PI*2,rad=toxic?1.15:.9,e=engine.addEntity()
    Transform.create(e,{position:Vector3.create(position.x+Math.cos(a)*rad,position.y+(i%3)*.12,position.z+Math.sin(a)*rad),scale:toxic?Vector3.create(.72,.30,.72):Vector3.create(.52,.24,.64),rotation:Quaternion.fromEulerDegrees(i*19,i*41,i*27)})
    MeshRenderer.setBox(e)
    Material.setPbrMaterial(e,toxic?{albedoColor:Color4.fromHexString('#38ff56aa'),emissiveColor:Color4.fromHexString('#22d948ff'),emissiveIntensity:2.8,roughness:.45}:{albedoColor:Color4.fromHexString(i%2?'#49bfffff':'#ff6b18ff'),emissiveColor:Color4.fromHexString(i%2?'#39aaffff':'#ff7a18ff'),emissiveIntensity:7,roughness:.25})
    localImpactFx.set(e,{expiresAt:now+(toxic?900:520),toxic,damage:0,lastTick:0})
  }
}
function updateLocalImpactFx(player:ReturnType<typeof PlayerState.getMutable>,playerPosition:Vector3){const now=Date.now();for(const[e,fx]of localImpactFx){const t=Transform.getMutableOrNull(e);if(!t||now>=fx.expiresAt){engine.removeEntity(e);localImpactFx.delete(e);continue}}}

function updateLocalProjectiles(dt:number,player:ReturnType<typeof PlayerState.getMutable>,playerPosition:Vector3){const now=Date.now();for(const[entity,p]of localProjectiles){const t=Transform.getMutableOrNull(entity);if(!t||now>=p.expiresAt){if(t)spawnLocalImpact(t.position,p.toxic,p.damage);engine.removeEntity(entity);localProjectiles.delete(entity);continue}Raycast.getMutable(entity).timestamp=now;const hit=RaycastResult.getOrNull(entity)?.hits?.[0];if(hit&&hit.length<=1.25){spawnLocalImpact(t.position,p.toxic,p.damage);engine.removeEntity(entity);localProjectiles.delete(entity);continue}const next=Vector3.add(t.position,Vector3.scale(p.velocity,dt));if(crossesWall(t.position,next)){engine.removeEntity(entity);localProjectiles.delete(entity);continue}t.position=next;if(isInsideOutpost(t.position)){engine.removeEntity(entity);localProjectiles.delete(entity);continue}if(Vector3.distance(t.position,Vector3.create(playerPosition.x,playerPosition.y+1,playerPosition.z))<1.8){damageLocalPlayer(player,p.damage);spawnLocalImpact(t.position,p.toxic,p.damage);engine.removeEntity(entity);localProjectiles.delete(entity)}}updateLocalImpactFx(player,playerPosition)}

// v110: three-probe solid-world navigation. NPC transforms do not physically collide
// with GLB colliders in Decentraland, so Mutants must query the PHYSICS world before moving.
// Dedicated forward/left/right probes avoid the stale single-ray direction bug from v109.
const mutantWallAvoid = new Map<Entity,{side:number,until:number}>()
const probeRefresh=new Map<Entity,number>()
const mutantProbes = new Map<Entity,{f:Entity,l:Entity,r:Entity}>()
function ensureMutantProbes(owner:Entity,position:Vector3){
  let p=mutantProbes.get(owner);if(p)return p
  const make=()=>{const e=engine.addEntity();Transform.create(e,{position:Vector3.clone(position)});Raycast.create(e,{originOffset:Vector3.create(0,.62,0),direction:{$case:'globalDirection',globalDirection:Vector3.Forward()},maxDistance:2.4,queryType:RaycastQueryType.RQT_HIT_FIRST,timestamp:Date.now()});return e}
  p={f:make(),l:make(),r:make()};mutantProbes.set(owner,p);return p
}
function probeBlocked(e:Entity,max:number){const h=RaycastResult.getOrNull(e)?.hits?.[0];return !!h&&h.length<=max}
function aimProbe(e:Entity,pos:Vector3,dir:Vector3,max:number){
  const t=Transform.getMutable(e);t.position=Vector3.clone(pos)
  const r=Raycast.getMutable(e);r.originOffset=Vector3.create(0,.62,0);r.direction={$case:'globalDirection',globalDirection:dir};r.maxDistance=max;r.timestamp=Date.now()
}
const enemyLosProbes=new Map<Entity,Entity>()
function enemyHasLineOfSight(owner:Entity,from:Vector3,to:Vector3){
  let e=enemyLosProbes.get(owner)
  if(!e){e=engine.addEntity();Transform.create(e,{position:Vector3.clone(from)});Raycast.create(e,{originOffset:Vector3.create(0,1.25,0),direction:{$case:'globalDirection',globalDirection:Vector3.Forward()},maxDistance:1,queryType:RaycastQueryType.RQT_HIT_FIRST,timestamp:Date.now()});enemyLosProbes.set(owner,e)}
  const dist=Vector3.distance(from,to),result=RaycastResult.getOrNull(e)?.hits?.[0]
  const clear=!result||result.length>=Math.max(.5,dist-.75)
  const t=Transform.getMutable(e);t.position=Vector3.clone(from)
  const r=Raycast.getMutable(e);r.originOffset=Vector3.create(0,1.25,0);r.direction={$case:'globalDirection',globalDirection:Vector3.normalize(Vector3.subtract(Vector3.create(to.x,to.y+1,to.z),Vector3.create(from.x,from.y+1.25,from.z)))};r.maxDistance=dist;r.timestamp=Date.now()
  return clear
}
function kingHomeIsland(bot:{homeX:number,homeZ:number}){return MUTANT_ISLAND_GROUND.reduce((best,z)=>Math.hypot(bot.homeX-z.x,bot.homeZ-z.z)<Math.hypot(bot.homeX-best.x,bot.homeZ-best.z)?z:best,MUTANT_ISLAND_GROUND[0])}
type IslandGround = { readonly name:string; readonly x:number; readonly z:number; readonly rx:number; readonly rz:number }
function pointOnIsland(zone:IslandGround,p:{x:number,z:number},margin:number){const dx=(p.x-zone.x)/zone.rx,dz=(p.z-zone.z)/zone.rz;return dx*dx+dz*dz<=margin}
function kingGroundAllowed(bot:{homeX:number,homeZ:number},p:{x:number,z:number}){return pointOnIsland(kingHomeIsland(bot),p,.68)}
function sameKingIsland(bot:{homeX:number,homeZ:number},p:{x:number,z:number}){return pointOnIsland(kingHomeIsland(bot),p,.96)}
// Idle patrol is terrain/bridge only. During an acquired chase, normal Mutants may enter water; Kings never may.
function mutantGroundAllowed(p:{x:number,z:number}){return p.x>=1&&p.z>=1&&p.x<479&&p.z<479}

// v126: follow the real PHYSICS surface under each enemy instead of assigning a fixed Y.
// The ray result is one frame old by design; it is used only when it is a plausible floor below the feet.
// v127: IslandTerrain.glb is the authoritative enemy walking surface.
// Do not use generic downward raycasts here: they can hit roofs/upper GLB geometry and lift enemies into the air.
// The shared terrain profile matches the authored IslandTerrain/bridge root heights and only drops to water
// after a normal Mutant has actually left valid island/bridge ground during an acquired chase.
function groundedMutantY(owner:Entity,position:Vector3){
  return mutantFootY(position,BotState.getOrNull(owner)?.variant==='king-mutant')
}

function mutantSafeStep(entity:Entity,position:Vector3,direction:Vector3,step:number){
  const road=deckMotion(position,direction,step)
  if(road)return groundStep(entity,position,Vector3.create(road.x,position.y,road.z),true)
  if(nearStep(position,direction)){
    const candidate=Vector3.add(position,Vector3.scale(direction,step))
    return groundStep(entity,position,candidate,false,true)
  }
  const candidate=probeStep(entity,position,direction,step)
  return groundStep(entity,position,candidate)
}
function probeStep(entity:Entity,position:Vector3,direction:Vector3,step:number){
  const flat=Vector3.normalize(Vector3.create(direction.x,0,direction.z));if(Vector3.length(flat)<.001)return Vector3.clone(position)
  const left=Vector3.normalize(Vector3.create(-flat.z,0,flat.x)),right=Vector3.scale(left,-1),max=Math.max(2.8,step+2.25),p=ensureMutantProbes(entity,position)
  // Results belong to the rays aimed on the previous frame. Movement is only allowed when
  // that probe reports clear; then immediately queue the next three world-physics queries.
  const fb=probeBlocked(p.f,max),lb=probeBlocked(p.l,max),rb=probeBlocked(p.r,max),now=Date.now()
  if(now>=(probeRefresh.get(entity)??0)){
    aimProbe(p.f,position,flat,max)
    aimProbe(p.l,position,left,max)
    aimProbe(p.r,position,right,max)
    probeRefresh.set(entity,now+55+entity%17)
  }
  let avoid=mutantWallAvoid.get(entity)
  if(fb){
    if(!avoid||avoid.until<=now)avoid={side:lb&&!rb?-1:rb&&!lb?1:((entity%2)*2-1),until:now+1800}
    else avoid.until=now+700
    mutantWallAvoid.set(entity,avoid)
  }
  if(avoid&&avoid.until>now){
    const sideDir=avoid.side>0?left:right, sideBlocked=avoid.side>0?lb:rb
    if(sideBlocked){
      const otherBlocked=avoid.side>0?rb:lb
      if(!otherBlocked){avoid.side=-avoid.side;mutantWallAvoid.set(entity,avoid);return mutantGroundAllowed(Vector3.add(position,Vector3.scale(avoid.side>0?left:right,Math.min(step,.075))))?Vector3.add(position,Vector3.scale(avoid.side>0?left:right,Math.min(step,.075))):Vector3.clone(position)}
      return Vector3.clone(position)
    }
    // Follow the wall until the forward probe has been clear for long enough.
    if(!fb)avoid.until=Math.min(avoid.until,now+260)
    return mutantGroundAllowed(Vector3.add(position,Vector3.scale(sideDir,Math.min(step,.075))))?Vector3.add(position,Vector3.scale(sideDir,Math.min(step,.075))):Vector3.clone(position)
  }
  mutantWallAvoid.delete(entity)
  if(fb)return Vector3.clone(position)
  const candidate=Vector3.add(position,Vector3.scale(flat,step))
  return mutantGroundAllowed(candidate)?candidate:Vector3.clone(position)
}

const motion=new EnemyMotion()
const fallen=new Map<Entity,number>()
function clearEnemy(entity:Entity){
  fallen.delete(entity)
  motion.remove(entity)
  const bot=BotState.getOrNull(entity)
  if(!bot)return
  const id=bot.botId
  const probes=mutantProbes.get(entity)
  if(probes)for(const ray of [probes.f,probes.l,probes.r])engine.removeEntity(ray)
  mutantProbes.delete(entity);probeRefresh.delete(entity);mutantWallAvoid.delete(entity)
  kingChargeReadyAt.delete(id);kingChargeUntil.delete(id);kingChargeHit.delete(id)
  kingAnimationState.delete(id);kingAttackFlip.delete(id)
  for(const probes of [enemyLosProbes,playerShotProbes]){
    const ray=probes.get(entity)
    if(ray!==undefined)engine.removeEntity(ray)
    probes.delete(entity)
  }
  botParts.delete(id);kingModels.delete(id);botLastShotAt.delete(id)
  botHasSeenPlayer.delete(id);localMutantWalkStates.delete(id)
  const index=botEntities.indexOf(entity)
  if(index>=0)botEntities.splice(index,1)
  engine.removeEntityWithChildren(entity)
}
function removeFallen(now:number){
  for(const [entity,deadline] of fallen)if(now>=deadline)clearEnemy(entity)
}

function updateBots(dt: number, player: ReturnType<typeof PlayerState.getMutable>, playerPosition: Vector3) {
  beginCrowd()
  for(const [id,state,t] of inSession(BotState,Transform)){
    if(state.active&&!state.airborne)reserveGround(id,t.position)
  }
  const now = Date.now()
  const playerSafe = isInsideOutpost(playerPosition)
  updateLocalProjectiles(dt,player,playerPosition)
  for (const entity of botEntities) {
    const state=BotState.getOrNull(entity)
    if(!state?.active)continue
    const bot=BotState.getMutable(entity)
    const transform=Transform.getMutableOrNull(entity)
    if(!transform)continue
    if (isInsideOutpost(transform.position)) {
      const away=Vector3.normalize(Vector3.create(transform.position.x-OUTPOST_ZONE.centerX,0,transform.position.z-OUTPOST_ZONE.centerZ))
      const direction=Vector3.length(away)<.01?Vector3.create(1,0,0):away
      transform.position=Vector3.create(OUTPOST_ZONE.centerX+direction.x*(OUTPOST_ZONE.halfWidth+2),bot.airborne?7:mutantSurfaceY({x:transform.position.x,z:transform.position.z}),OUTPOST_ZONE.centerZ+direction.z*(OUTPOST_ZONE.halfDepth+2))
      bot.targetId='';bot.aiState='return'
    }
    const distance = Math.hypot(transform.position.x-playerPosition.x,transform.position.z-playerPosition.z), range=bot.family==='mutant'&&bot.variant!=='king-mutant'?2.15:ENEMIES[bot.variant as EnemyVariant].range
    if(bot.variant==='king-mutant'){const maxHp=ENEMIES['king-mutant'].hp;if(bot.hp>0&&bot.hp<maxHp)bot.hp=Math.min(maxHp,bot.hp+dt*.45)}
    const acquired=bot.family==='mutant'&&botHasSeenPlayer.get(bot.botId)===true
    const kingPlayerOnHome=bot.variant!=='king-mutant'||sameKingIsland(bot,playerPosition)
    const detected=!playerSafe&&kingPlayerOnHome&&(acquired||distance<=bot.detection*(bot.family==='mutant'?1.35:1)||((bot.aiState==='alert'||bot.aiState==='chase'||bot.aiState==='attack')&&distance<=bot.detection*(bot.family==='mutant'?2.25:1.8)))
    if(bot.variant==='king-mutant'&&motion.leap(entity,transform,detected&&now>=(kingChargeUntil.get(bot.botId)??0)?playerPosition:undefined,now,
      ()=>playLocalKingAnimation(bot.botId,'Jump',true),
      to=>{
        bot.aiState='attack'
        bot.attackReadyAt=now+1000
        playLocalKingAnimation(bot.botId,'Attack 2',true)
        botLastShotAt.set(bot.botId,now)
        if(slamHits(to,playerPosition))damageLocalPlayer(player,bot.damage)
        spawnLocalImpact(to,false,0)
      },
      to=>{bot.aiState='slam';bot.lastKnownX=to.x;bot.lastKnownZ=to.z}
    ))continue
    if(bot.variant==='king-mutant'){
      transform.position.y=mutantFootY(transform.position,true)
      // The long tail of Get Hit sinks almost a metre. Leave it after the flinch.
      if(kingAnimationState.get(bot.botId)==='Get Hit'&&now>=bot.stateUntil)playLocalKingAnimation(bot.botId,'Idle')
    }
    if(!detected){if(bot.variant==='king-mutant'&&!kingPlayerOnHome){botHasSeenPlayer.set(bot.botId,false);bot.targetId=''}bot.aiState='patrol';if(bot.family==='mutant'&&bot.variant!=='king-mutant'&&localMutantWalkStates.get(bot.botId)!==true){playLocalMutantEmote(entity,ZOMBIE_WALK_EMOTE);localMutantWalkStates.set(bot.botId,true)}if(bot.variant==='king-mutant')playLocalKingAnimation(bot.botId,'Walk');const phase=now/(bot.variant==='king-mutant'?1500:1450)+entity,patrolRadius=bot.variant==='king-mutant'?28:10,homeIsland=bot.variant==='king-mutant'?kingHomeIsland(bot):undefined,rawPatrol=bot.variant==='king-mutant'&&homeIsland?Vector3.create(homeIsland.x+Math.sin(phase+(Math.floor(now/6000)+entity)*1.37)*homeIsland.rx*(.28+((entity+Math.floor(now/6000))%4)*.055),transform.position.y,homeIsland.z+Math.cos(phase*.71+(Math.floor(now/6000)+entity)*.91)*homeIsland.rz*(.28+((entity+2+Math.floor(now/6000))%4)*.055)):Vector3.create(bot.homeX+Math.sin(phase)*patrolRadius,bot.airborne?7+Math.sin(phase)*2:transform.position.y,bot.homeZ+Math.cos(phase)*patrolRadius),patrolNav={x:rawPatrol.x,z:rawPatrol.z},target=Vector3.create(patrolNav.x,rawPatrol.y,patrolNav.z);const direction=Vector3.normalize(Vector3.subtract(target,transform.position));const patrolStep=bot.speed*Math.min(dt,0.05)*(bot.family==='mutant'?.58:.3);let next=bot.family==='mutant'?mutantSafeStep(entity,transform.position,direction,patrolStep):Vector3.add(transform.position,Vector3.scale(direction,patrolStep));if(!isInsideOutpost(next)&&(bot.airborne||bot.family==='mutant')){const groundAllowed=bot.variant==='king-mutant'?kingGroundAllowed(bot,next):true;if(groundAllowed){transform.position=next;if(!bot.airborne){transform.position.y=groundedMutantY(entity,transform.position)}}}continue}
    if(bot.family==='mutant'&&bot.variant!=='king-mutant'&&localMutantWalkStates.get(bot.botId)===true){playLocalMutantEmote(entity,'run');localMutantWalkStates.set(bot.botId,false)}
    bot.targetId='local-player';bot.lastKnownX=playerPosition.x;bot.lastKnownZ=playerPosition.z;bot.lastSeenAt=now
    // Mutant/King alert plays only on the moment this hostile newly sees/acquires the player.
    // audio.ts owns a single shared source, so simultaneous detections can never overlap.
    if(bot.family==='mutant' && !botHasSeenPlayer.get(bot.botId)){botHasSeenPlayer.set(bot.botId,true);playMutantAlertSound();if(bot.variant==='king-mutant')playLocalKingAnimation(bot.botId,'Roar',true)}
    const aligned=bot.variant==='king-mutant'&&alignedForCharge(transform.position,transform.rotation,playerPosition)
    if(bot.family==='mutant')faceLocalMutantToPlayer(transform,playerPosition)
    if(bot.variant==='king-mutant'&&distance<=10&&!playerSafe){
      if(now>=(kingChargeReadyAt.get(bot.botId)??0)&&distance>2.3&&aligned){
        kingChargeReadyAt.set(bot.botId,now+6200)
        kingChargeUntil.set(bot.botId,now+1300)
        kingChargeHit.delete(bot.botId)
        bot.aiState='chase';playLocalKingAnimation(bot.botId,'Walk',true)
      }
      if(now<(kingChargeUntil.get(bot.botId)??0)){
        const toward=Vector3.create(playerPosition.x-transform.position.x,0,playerPosition.z-transform.position.z)
        const before=Vector3.clone(transform.position)
        const next=mutantSafeStep(entity,transform.position,toward,bot.speed*3.2*Math.min(dt,.05))
        if(kingGroundAllowed(bot,next)&&!isInsideOutpost(next)){
          transform.position.x=next.x;transform.position.z=next.z
          transform.position.y=groundedMutantY(entity,transform.position)
        }
        faceLocalMutantToPlayer(transform,playerPosition)
        const moved=Math.hypot(transform.position.x-before.x,transform.position.z-before.z)
        const contact=Math.hypot(transform.position.x-playerPosition.x,transform.position.z-playerPosition.z)
        if(contact<=2.25&&!kingChargeHit.has(bot.botId)&&moved>.01){
          bot.aiState='attack'
          playLocalKingAnimation(bot.botId,'Attack 2',true)
          botLastShotAt.set(bot.botId,now)
          damageLocalPlayer(player,Math.max(4,Math.round(bot.damage*1.3)))
          kingChargeHit.add(bot.botId)
          kingChargeUntil.set(bot.botId,0)
        }
        continue
      }
    }
    if (distance > range) {
      bot.aiState='chase'
      if(bot.variant==='king-mutant')playLocalKingAnimation(bot.botId,'Walk')
      let target=Vector3.clone(playerPosition)
      if(bot.family==='drone'){const angle=motion.angle(entity,now),radius=3+(entity%4)*.7;target=Vector3.create(playerPosition.x+Math.cos(angle)*radius,7+(entity%5)*.8+Math.sin(now/1100+entity)*1.2,playerPosition.z+Math.sin(angle)*radius)}
      
      if(bot.family==='mutant'){if(bot.variant==='king-mutant'){const n=entity,angle=motion.angle(entity,now),radius=Math.min(7,Math.max(3.4,distance*.22));target=Vector3.create(target.x+Math.cos(angle)*radius,target.y,target.z+Math.sin(angle)*radius);target=Vector3.create(target.x,transform.position.y,target.z)}else{const flankAngle=motion.angle(entity,now),flankRadius=Math.min(distance*.18,1.4+(entity%4)*.55);target=Vector3.create(playerPosition.x+Math.cos(flankAngle)*flankRadius,transform.position.y,playerPosition.z+Math.sin(flankAngle)*flankRadius)}}
      const direction = Vector3.normalize(Vector3.subtract(target, transform.position))
      const boost=bot.family==='mutant'?(bot.variant==='berserker-mutant'?1.6:bot.variant==='king-mutant'?1.45:1.22):1
      const step=bot.speed*boost*Math.min(dt,0.05)
      const next = Vector3.add(transform.position, Vector3.scale(direction, step))
      const moveNext=bot.family==='mutant'?mutantSafeStep(entity,transform.position,direction,step):next
      if(!isInsideOutpost(moveNext)){const groundAllowed=bot.variant==='king-mutant'?kingGroundAllowed(bot,moveNext):true;if((bot.airborne||bot.family==='mutant')&&groundAllowed){transform.position.x=Math.max(2,Math.min(GAME.arenaSize-2,moveNext.x));transform.position.z=Math.max(2,Math.min(GAME.arenaSize-2,moveNext.z));if(!bot.airborne){transform.position.y=groundedMutantY(entity,transform.position)}}}
      if(bot.airborne)transform.position.y=Math.max(5,Math.min(12,next.y))
      if(bot.family==='mutant')faceLocalMutantToPlayer(transform,playerPosition)
      else transform.rotation = Quaternion.lookRotation(direction)
    } else {
      // v79: Kings keep advancing on a detected player while they fire.
      if(bot.family==='mutant'&&distance>.55){
        const flankAngle=motion.angle(entity,now),flankRadius=bot.variant==='king-mutant'?0:Math.min(distance*.45,1.1);const desired=Vector3.create(playerPosition.x+Math.cos(flankAngle)*flankRadius,playerPosition.y,playerPosition.z+Math.sin(flankAngle)*flankRadius);const nav={x:desired.x,z:desired.z}; let target=Vector3.create(nav.x,transform.position.y,nav.z)
        if(bot.variant==='king-mutant'){const n=entity,angle=motion.angle(entity,now),radius=Math.min(7,Math.max(3.4,distance*.22));target=Vector3.create(target.x+Math.cos(angle)*radius,target.y,target.z+Math.sin(angle)*radius)}
        const direction=Vector3.normalize(Vector3.subtract(target,transform.position)),step=bot.speed*(bot.variant==='king-mutant'?1.45:1.08)*Math.min(dt,0.05)
        let moveNext=mutantSafeStep(entity,transform.position,direction,step)
        if(!isInsideOutpost(moveNext)){const groundAllowed=bot.variant==='king-mutant'?kingGroundAllowed(bot,moveNext):true;if(groundAllowed){transform.position.x=moveNext.x;transform.position.z=moveNext.z;transform.position.y=groundedMutantY(entity,transform.position)}}
      }
      if(bot.family==='mutant')faceLocalMutantToPlayer(transform,playerPosition)
      if(bot.airborne){
        const angle=motion.angle(entity,now)
        const x=transform.position.x+Math.cos(angle)*dt*2.4,z=transform.position.z+Math.sin(angle)*dt*2.4
        if(!isInsideOutpost({x,y:transform.position.y,z})&&!crossesWall(transform.position,{x,z})){
          transform.position.x=x;transform.position.z=z
        }
      }
      const hasLos=distance<=3||enemyHasLineOfSight(entity,transform.position,playerPosition)
      if(!hasLos&&distance>3.0){bot.aiState='chase';continue}
      if (now - (botLastShotAt.get(bot.botId) ?? 0) > (bot.family==='drone'?droneInterval(bot.variant,entity):(bot.variant==='king-mutant'?1535:1350)/3)) {
        bot.aiState='attack'
        if(bot.variant==='king-mutant'){const flip=!(kingAttackFlip.get(bot.botId)??false);kingAttackFlip.set(bot.botId,flip);playLocalKingAnimation(bot.botId,flip?'Attack 1':'Attack 2',true)}
        botLastShotAt.set(bot.botId, now)
        if(bot.family==='mutant'&&bot.variant!=='king-mutant'){
          // Normal mutants are melee-only: chase all the way to the player, then strike at close range.
          playLocalMutantEmote(entity,MUTANT_AVATARS[bot.variant as keyof typeof MUTANT_AVATARS].attackEmote)
          if(distance<=2.25&&!crossesWall(transform.position,playerPosition)) damageLocalPlayer(player,Math.max(1,Math.round(bot.damage*.45)))
        } else if(bot.family==='drone'||bot.variant==='king-mutant'){
          transform.rotation=Quaternion.lookRotation(Vector3.normalize(Vector3.subtract(playerPosition,transform.position)))
          // King Mutant bullets hurt the player at the same level as an Attack Drone projectile.
          const projectileDamage=bot.variant==='king-mutant'?ENEMIES['attack-drone'].damage:bot.damage
          fireLocalEnemyProjectile(Vector3.create(transform.position.x,transform.position.y+.2,transform.position.z),playerPosition,projectileDamage,bot.variant==='king-mutant')
        }
      }
    }
  }
}

function localSoloSystem(dt: number) {
  removeFallen(Date.now())
  if (!matchEntity || !playerEntity) return
  const match = MatchState.getMutable(matchEntity)
  const player = PlayerState.getMutable(playerEntity)
  if (match.phase !== 'active') return
  // Story pickups pause solo simulation completely until the player closes the popup.
  if (clientState.memoryStoryOpen || clientState.dataStoryOpen) return
  const now = Date.now()
  match.heartbeat = now
  const elapsed = Math.max(0, (now - match.startsAt) / 1000)
  const progress = Math.min(1, elapsed / GAME.matchSeconds)
  match.zoneRadius = GAME.initialZoneRadius + (GAME.finalZoneRadius - GAME.initialZoneRadius) * progress
  let activeBots = 0
  for (const entity of botEntities) if (BotState.getOrNull(entity)?.active) activeBots += 1
  match.alivePlayers = activeBots + (player.alive ? 1 : 0)
  // v225: campaign/solo gameplay must not silently expire after GAME.matchSeconds (15 minutes).
  // The old timer switched the match to results while Decentraland locomotion kept working,
  // which looked like a gameplay freeze because firing/reload/build all require phase='active'.
  // Solo now ends only on elimination or normal mission/campaign completion.
  if (!player.alive) {
    match.phase = 'results'; match.winner = 'Training Drones'; match.announcement = 'You were eliminated'; return
  }
  if(activeBots===0){
    const mission=Math.max(1,match.threatLevel)
    if(!localMissionAdvanceAt){match.announcement=`MISSION ${mission} COMPLETE`;const gm=GENERATED_MISSIONS[Math.max(0,clientState.missionAcceptedIndex)];if(gm){player.materials+=gm.materials;player.bombs+=gm.bombs;player.shieldCells+=gm.shieldCells;player.lifeCredits+=gm.lifeCredits;clientState.completedGeneratedMissions.add(gm.id)}player.missionsCompleted+=1;player.soloMissions+=1;player.cleanSweeps+=1;if(gm){player.missionTypesMask|=completedMissionMask(gm);player.badgePlacesMask|=completedPlaceMask(gm)};if(mission===1)player.outpostDefenses+=1;if(mission===7)player.suppliesDelivered+=10;if(player.missionDamageTaken===0)player.noHitMissions+=1;if(missionIsFast(player.missionStartedAt,now))player.speedRuns+=1;if(isInGameNight(match.startsAt,now))player.nightMissions+=1;player.missionDamageTaken=0;player.missionStartedAt=now;localMissionAdvanceAt=now+3500;return}
    if(now<localMissionAdvanceAt)return
    localMissionAdvanceAt=0
    clientState.missionAcceptedIndex=(Math.max(0,clientState.missionAcceptedIndex)+1)%GENERATED_MISSIONS.length
    clientState.missionTerminalSelected=clientState.missionAcceptedIndex
    if(mission>=GAME.totalMissions){match.threatLevel=1;respawnLocalPlayer('rejoin');return}
    const next=mission+1,plan=deployMissionHostiles(next)
    player.missionStartedAt=now;match.threatLevel=next;match.announcement=`${plan.gm.name} — WAVE ${next} • MUTANTS ${plan.mutants} • DRONES ${plan.drones} • KINGS ${plan.kings}`
  }
  const playerTransform = Transform.getOrNull(engine.PlayerEntity)
  if (!playerTransform) return
  advanceLocalRounds(dt,player)
  updateLocalBombs(dt, player)
  updateBots(dt, player, playerTransform.position)
  if (!player.missionComplete && player.missionId in MISSIONS) {
    const mission = MISSIONS[player.missionId as keyof typeof MISSIONS]
    const target = LOCATIONS[mission.target]
    if (Vector3.distance(playerTransform.position, Vector3.create(target.x, playerTransform.position.y, target.z)) < 9) {
      player.missionComplete = true
      // Location-only objective is distinct from the active generated hostile-clear operation.
      player.materials += mission.rewardMaterials
    }
  }
  survivalTick += dt
  if (survivalTick >= 10) {
    survivalTick = 0
    player.stamina = Math.min(100, player.stamina + 8)
    // v64: hunger/thirst are retired. Health only changes from hostile attacks/contact.
  }
  worldTick += dt
  if (worldTick < 0.5) return
  const travelled = previousSurvivalPosition.x === 0 ? 0 : Vector3.distance(previousSurvivalPosition, playerTransform.position)
  player.stamina = travelled > 2 ? Math.max(0, player.stamina - 2) : Math.min(100, player.stamina + 6)
  previousSurvivalPosition = Vector3.clone(playerTransform.position)
  worldTick = 0
  const center = Vector3.create(GAME.centerX, playerTransform.position.y, GAME.centerZ)
  // v63: zone/storm is visual/gameplay pressure only; it does not reduce player health.
}

export function useSoloPetrol(meters:number){
 if(!playerEntity)return
 const p=PlayerState.getMutable(playerEntity)
 p.petrol=Math.max(0,p.petrol-meters)
}

const carHits=new Map<Entity,number>()
const propDamage=new Map<number,number>()
export function soloCrash(index:number,speed:number){
 const p=plots[index]
 if(!matchEntity||!p?.hp||isInsideOutpost(p)||wrecks.has(index))return
 const loss=(propDamage.get(index)??0)+vehicleDamage(speed)
 if(loss<p.hp){propDamage.set(index,loss);return}
 propDamage.delete(index)
 const match=MatchState.getMutable(matchEntity)
 match.destroyedCity=[match.destroyedCity,index].filter(x=>x!=='').join(',')
 for(const e of lootEntities){
  const loot=LootState.getMutableOrNull(e)
  if(loot?.lootId.startsWith('room-'+index+'-'))loot.active=false
 }
}
export function soloRunOver(id:number,speed:number,start:{x:number,z:number,yaw:number}){
 const car=plots[id],now=Date.now()
 if(!playerEntity||isInsideOutpost(car))return
 const player=PlayerState.getMutable(playerEntity)
 for(const e of botEntities){
  const b=BotState.getOrNull(e),p=Transform.getOrNull(e)?.position
  if(!b?.active||!p||isInsideOutpost(p)||(carHits.get(e)??0)>now||!crossedByCar(start,car,car.y,p))continue
  carHits.set(e,now+900)
  const a=car.yaw*Math.PI/180
  damageSoloBot(e,player,runOverDamage(Math.max(1,vehicleDamage(speed)),b),'torso',false,-now,Vector3.clone(p),Vector3.create(Math.cos(a),0,-Math.sin(a)))
 }
}
