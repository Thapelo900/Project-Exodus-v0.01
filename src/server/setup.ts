import { deploymentQuery } from '../shared/deployment'
import { Deployment } from '../shared/schemas'
import { isMissionUnlocked, firstUnfinishedMission } from '../shared/missionLocks'
import { welcomeKit, emptyInventory, gunStats, gunId, gunBase, clearDry, dryFire, grantGunLoot } from '../shared/arsenal'
import { supplySpawns, reservePacks, withinPickupFloor } from '../shared/roomLoot'
import { crossedByCar,runOverDamage } from '../shared/taxi'
import { setupTaxiServer } from './taxiServer'
import { arenaRayDistance } from '../shared/arenaShell'
import { city } from '../shared/metroLayout'
import { resetMetro,cityRay,cityAt,boxRange,demolished,distanceToBox } from '../shared/metro'
import { blueprint, inYard, storeys } from '../shared/construction'
import { bulletSpeed, detachable, hitZone, wallDistance } from '../shared/ballistics'
import { nearStep } from '../shared/groundNavigation'
import { swingTiming, inStrikeArc, droneGoal, pursuitOffset } from './enemyTactics'
import { getRealm } from '~system/Runtime'
import { openSave, queueSave, leaderboard, closeSave, Snapshot } from './cloud'
import { archiveSites } from '../shared/pickupSites'
import { clearEnemyDrop, coversPickup } from '../shared/pickupPlacement'
import { EnemyMotion, droneInterval, slamHits, mutantFootY } from '../shared/enemyMotion'
import { pacedDamage, resetPressure, RELOAD_MS } from '../shared/pacing'
import { deckMotion, alignedForCharge, BRIDGE_LOOT_SPAWNS } from '../shared/config'
import { crossesWall, beginCrowd, reserveGround, groundStep } from '../shared/groundNavigation'
import {
  BotState,
  BuildState,
  BombState,
  LootState,
  MatchState,
  PlayerState,
  protectAuthoritativeState
} from '../shared/schemas'
import {
  GAME,
  BOMB,
  DIFFICULTY,
  ENEMIES,
  ENEMY_SPAWN_ZONES,
  COMBAT_LAND_ZONES,
  isInsideCombatLand,
  mutantNavigationTarget,
  isOnMutantBridge,
  isOnMutantIslandGround,
  MUTANT_ISLAND_GROUND,
  mutantSurfaceY, mutantSpawnPoint,
  MUTANT_AVATARS,
  PANDORA_BOX_SPAWNS,
  WORLD_LOOT_SPAWNS,
  LOCATIONS,
  MISSION_ORDER,
  MISSIONS,
  OUTPOST_ZONE,
  isInsideOutpost, protectedApproach,
  isBuildKind,
  isGameMode,
  isDifficulty,
  isInventoryItem,
  isMissionId,
  isWeaponId,
  type GameMode,
  type Difficulty,
  type EnemyVariant,
  type WeaponId
} from '../shared/config'
import { room } from '../shared/messages'
import {
  ColliderLayer,
  AudioSource,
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
  PlayerIdentityData,
  Transform,
  engine,
  executeTask
} from '@dcl/sdk/ecs'
import { Color4, Quaternion, Vector3 } from '@dcl/sdk/math'
import { syncEntity } from '@dcl/sdk/network'
import { Storage } from '@dcl/sdk/server'
import { onLeaveScene } from '@dcl/sdk/src/players'
import { BADGE_GEAR, completedMissionMask, completedPlaceMask, isInGameNight, missionForIndex, missionIsFast } from '../shared/badgeTracking'
import { GENERATED_MISSIONS } from '../shared/generatedMissions'

type PersistedLoadout = {
  inventoryVersion?:number
  previousInventory?:Record<string,number|string>
  buildStock?:number
  partHistory?:Record<string,string[]>
  jetpack?:boolean
  petrol?:number
  gas?:number
  researchLevel?:number
  workshopGun?:string
  materials?:number
  deaths?:number
  missionId?:string
  missionComplete?:boolean
  aura?:number
  drone?:number
  hologram?:number
  equippedWeapon: WeaponId
  gunRifle?: string
  gunPistol?: string
  gunShotgun?: string
  ammoRifle: number
  ammoShotgun: number
  ammoPistol: number
  magazineRifle?: number
  magazineShotgun?: number
  magazinePistol?: number
  medkits: number
  shieldCells: number
  water: number
  bombs: number
  lifeCredits: number
  lifetimeKills: number
  missionsCompleted: number
  mutantKills?: number
  droneKills?: number
  lootCollected?: number
  explosivesUsed?: number
  healingDone?: number
  medkitsUsed?: number
  watersUsed?: number
  tradesCompleted?: number
  soloMissions?: number
  coopMissions?: number
  suppliesDelivered?: number
  outpostDefenses?: number
  cleanSweeps?: number
  locationsDiscovered?: number
  missionTypesMask?: number
  noHitMissions?: number
  headshots?: number
  legendaryLoot?: number
  weaponsCollected?: number
  ammoRoundsCollected?: number
  gearTypesMask?: number
  badgeGearUsedMask?: number
  badgePlacesMask?: number
  explosiveKills?: number
  speedRuns?: number
  nightMissions?: number
  missionDamageTaken?: number
  missionStartedAt?: number
  completedGeneratedMissions?: number[]
  collectedMemoryIds?: number[]
  collectedDataRamIds?: number[]
  deploymentWave?: number
  missionAcceptedIndex?: number
  missionMemoryFound?: number
  missionDataRamFound?: number
}

type ClientProgress = {
  completedGeneratedMissions:number[]
  collectedMemoryIds:number[]
  collectedDataRamIds:number[]
  deploymentWave:number
  missionAcceptedIndex:number
  missionMemoryFound:number
  missionDataRamFound:number
}

const clientProgress = new Map<string, ClientProgress>()
function sanitizeIds(value:any,max:number){return Array.isArray(value)?Array.from(new Set(value.map(Number).filter((n:number)=>Number.isInteger(n)&&n>=1&&n<=max))).slice(0,max):[]}
function sanitizeProgress(value:any):ClientProgress{return {
  completedGeneratedMissions:sanitizeIds(value?.completedGeneratedMissions,100),
  collectedMemoryIds:sanitizeIds(value?.collectedMemoryIds,10),
  collectedDataRamIds:sanitizeIds(value?.collectedDataRamIds,14),
  // Older saves only carry the campaign index. Do not accept wave changes from saveProgress.
  deploymentWave:Number.isInteger(value?.deploymentWave)&&value.deploymentWave>=1&&value.deploymentWave<=GAME.totalMissions
    ?value.deploymentWave:1+(Number.isInteger(value?.missionAcceptedIndex)&&value.missionAcceptedIndex>=0?value.missionAcceptedIndex%GAME.totalMissions:0),
  missionAcceptedIndex:Math.max(-1,Math.min(99,Number.isInteger(Number(value?.missionAcceptedIndex))?Number(value.missionAcceptedIndex):-1)),
  missionMemoryFound:Math.max(0,Math.min(100,Math.floor(Number(value?.missionMemoryFound)||0))),
  missionDataRamFound:Math.max(0,Math.min(100,Math.floor(Number(value?.missionDataRamFound)||0)))
}}
function progressFromPersisted(p:PersistedLoadout):ClientProgress{
  const campaign=sanitizeProgress(p)
  if(!isMissionUnlocked(campaign.missionAcceptedIndex,campaign.completedGeneratedMissions)){
    campaign.missionAcceptedIndex=firstUnfinishedMission(campaign.completedGeneratedMissions)
    campaign.missionMemoryFound=campaign.missionDataRamFound=0
  }
  campaign.deploymentWave=campaign.missionAcceptedIndex%GAME.totalMissions+1
  return campaign
}
// The live squad brief may be ahead of a guest's personal campaign. Do not persist
// that temporary brief as their next solo or hosted deployment.
function syncJoinedMission(address:string){
  const restored=clientProgress.get(address)!
  const running=MatchState.get(matchEntity)
  let index=restored.missionAcceptedIndex
  if(running.mode!=='pvp'&&(running.phase==='active'||running.phase==='countdown')){
    const teammate=[...players].find(([other,e])=>other!==address&&PlayerState.getOrNull(e)?.joined)
    if(teammate)index=activeGeneratedMissionByPlayer.get(teammate[0])??index
  }
  activeGeneratedMissionByPlayer.set(address,index)
}
function sendProgress(address:string,p:ClientProgress){
  const missionAcceptedIndex=activeGeneratedMissionByPlayer.get(address)??p.missionAcceptedIndex
  void room.send('progressLoaded',{payload:JSON.stringify({...p,missionAcceptedIndex,owner:address})},{to:[address]})
}

const partsByPlayer=new Map<string,Record<string,string[]>>()
const boostReady=new Map<string,number>()
function missionKey(address:string){
 const index=activeGeneratedMissionByPlayer.get(address)??-1
 return String(index>=0?index:Math.max(0,MatchState.get(matchEntity).threatLevel-1))
}
function syncParts(address:string){
 const e=players.get(address)
 if(!e)return
 const p=PlayerState.getMutable(e),ids=partsByPlayer.get(address)?.[missionKey(address)]??[]
 p.missionParts=ids.length
 p.claimedParts=ids.join(',')
}
function faceGroundEnemyToPlayer(transform:ReturnType<typeof Transform.getMutable>,target:Vector3){
  const toward=Vector3.create(target.x-transform.position.x,0,target.z-transform.position.z)
  if(Vector3.length(toward)>.01)transform.rotation=Quaternion.lookRotation(Vector3.normalize(toward))
}

function playKingAnimation(entity:Entity, botId:string, clip:string, force=false){
  if(!force&&kingAnimationState.get(botId)===clip)return
  kingAnimationState.set(botId,clip); Animator.playSingleAnimation(entity,clip)
}

const ZOMBIE_WALK_EMOTE = 'urn:decentraland:matic:collections-v2:0xee3d536845a4750906b3dbc66629f6aed3023f27:5'
const lastShotAt = new Map<string, number>()



let nextBuildId = 1
let nextEnemyId = 1
let nextBombId = 1
const activeGeneratedMissionByPlayer=new Map<string,number>()

const defaultLoadout: PersistedLoadout = {
  equippedWeapon: 'pulse-rifle',
  ...welcomeKit,
  inventoryVersion:2,
  lifeCredits: 0,
  lifetimeKills: 0,
  missionsCompleted: 0, mutantKills:0, droneKills:0, lootCollected:0, explosivesUsed:0, healingDone:0, medkitsUsed:0, watersUsed:0, tradesCompleted:0, soloMissions:0, coopMissions:0, suppliesDelivered:0, outpostDefenses:0, cleanSweeps:0, locationsDiscovered:0, missionTypesMask:0, noHitMissions:0, headshots:0, legendaryLoot:0, weaponsCollected:0, ammoRoundsCollected:0, gearTypesMask:0, badgeGearUsedMask:0, badgePlacesMask:0, explosiveKills:0, speedRuns:0, nightMissions:0, missionDamageTaken:0, missionStartedAt:Date.now()
}

function freshBattle(){
  const players = new Map<string, Entity>()
  const bots = new Map<string, Entity>()
  const enemyParts = new Map<string, Entity[]>()
  const enemyEyes = new Map<string, Entity>()
  const projectiles = new Map<Entity, { targetId: string; velocity: Vector3; damage: number; expiresAt: number; shooter:string; origin:Vector3; toxic:boolean }>()
  const impactFx = new Map<Entity,{expiresAt:number;toxic:boolean;damage:number;lastTick:number}>()
  const playerNoise = new Map<string, { x: number; z: number; radius: number; until: number }>()
  const backupCalls = new Map<string, number>()
  const kingAnimationState = new Map<string,string>()
  const kingAttackFlip = new Map<string,boolean>()
  const kingChargeReadyAt = new Map<string,number>()
  const rushes=new Map<Entity,{aim:Vector3,start:number,target:string}>()
  const followThrough=new Map<Entity,number>()
  const swings=new Map<Entity,{aim:Vector3,at:number,target:string}>()
  const mutantWalkStates = new Map<string, boolean>()
  const enemyEmoteCounters = new Map<string, number>()
  const builds = new Map<string, Entity>()
  const loot = new Map<string, Entity>()
  const thrownBombs = new Map<string, Entity>()
  const botLastShotAt = new Map<string, number>()
  const lastSurvivalPositions = new Map<string, Vector3>()
  const lastEyeStyle=new Map<Entity,string>()
  const damaged=new Map<number,number>()
  const rounds=new Map<number,{owner:string,position:Vector3,direction:Vector3,weapon:WeaponId,profile:ReturnType<typeof gunStats>,range:number,travel:number,damage:number}>()
  const mutantWallAvoid = new Map<Entity,{side:number,until:number}>()
  const probeRefresh=new Map<Entity,number>()
  const mutantProbes = new Map<Entity,{f:Entity,l:Entity,r:Entity}>()
  const motion=new EnemyMotion()
  const fallen=new Map<Entity,number>()
  const nextDroneVolley=new Map<string,number>()
  const matchEntity=0 as Entity
  let botTick = 0
  let worldTick = 0
  let heartbeatTick = 0
  let survivalTick = 0
  let reinforcementsSpawned = 0
  let missionAdvanceAt = 0
  return {ruins:new Set<number>(),players, bots, enemyParts, enemyEyes, projectiles, impactFx, playerNoise, backupCalls, kingAnimationState, kingAttackFlip, kingChargeReadyAt, rushes, followThrough, swings, mutantWalkStates, enemyEmoteCounters, builds, loot, thrownBombs, botLastShotAt, lastSurvivalPositions, lastEyeStyle, damaged, rounds, mutantWallAvoid, probeRefresh, mutantProbes, motion, fallen, nextDroneVolley, matchEntity, botTick, worldTick, heartbeatTick, survivalTick, reinforcementsSpawned, missionAdvanceAt}
}
const primary=freshBattle()
let {players, bots, enemyParts, enemyEyes, projectiles, impactFx, playerNoise, backupCalls, kingAnimationState, kingAttackFlip, kingChargeReadyAt, rushes, followThrough, swings, mutantWalkStates, enemyEmoteCounters, builds, loot, thrownBombs, botLastShotAt, lastSurvivalPositions, lastEyeStyle, damaged, rounds, mutantWallAvoid, probeRefresh, mutantProbes, motion, fallen, nextDroneVolley, matchEntity, botTick, worldTick, heartbeatTick, survivalTick, reinforcementsSpawned, missionAdvanceAt}=primary

// Combat systems run synchronously. Switch all their mutable state together
// before processing a command or ticking a deployment. Account state and the
// physical vehicle fleet remain scene-wide, independent of mission lifetime.
type Battle=ReturnType<typeof freshBattle>
const battles=new Map<string,Battle>()
const membership=new Map<string,string>()
const waiting=new Set<string>()
const allPlayers=new Map<string,Entity>()
let current='main', serial=0
const inBattle=deploymentQuery(()=>current)
function selectBattle(id:string){
  if(id===current)return
  const next=battles.get(id)
  if(!next)throw Error('Unknown deployment')
  const old=battles.get(current)!
  Object.assign(old,{matchEntity, botTick, worldTick, heartbeatTick, survivalTick, reinforcementsSpawned, missionAdvanceAt})
  old.ruins=new Set(demolished)
  current=id
  ;({players, bots, enemyParts, enemyEyes, projectiles, impactFx, playerNoise, backupCalls, kingAnimationState, kingAttackFlip, kingChargeReadyAt, rushes, followThrough, swings, mutantWalkStates, enemyEmoteCounters, builds, loot, thrownBombs, botLastShotAt, lastSurvivalPositions, lastEyeStyle, damaged, rounds, mutantWallAvoid, probeRefresh, mutantProbes, motion, fallen, nextDroneVolley, matchEntity, botTick, worldTick, heartbeatTick, survivalTick, reinforcementsSpawned, missionAdvanceAt}=next)
  demolished.clear()
  for(const i of next.ruins)demolished.add(i)
}
function createBattle(){
  const id='run-'+(++serial)
  battles.set(id,freshBattle())
  selectBattle(id)
  createMatchState()
  battles.get(id)!.matchEntity=matchEntity
}
function selectPlayer(address:string){selectBattle(membership.get(address)??'main')}
function audience(){
  return [...players].filter(([,e])=>PlayerState.getOrNull(e)?.joined).map(([address])=>address)
}
function syncBattle(entity:Entity,components:number[],key?:number){
  Deployment.create(entity,{id:current})
  syncEntity(entity,[...components,Deployment.componentId],key)
}
function listed(){
  const rooms:{id:string,host:string,index:number,players:number}[]=[]
  for(const [id,b] of battles){
    const match=MatchState.get(b.matchEntity)
    if(match.mode!=='coop-bots'||!['active','countdown'].includes(match.phase))continue
    const runners=[...b.players].filter(([,e])=>PlayerState.getOrNull(e)?.joined)
    if(!runners.length)continue
    const [host,e]=runners[0]
    rooms.push({id,host:PlayerState.get(e).displayName,index:activeGeneratedMissionByPlayer.get(host)??0,players:runners.length})
  }
  return rooms
}
function directory(address:string,confirmed=false,error='',rooms=listed()){
  const payload=JSON.stringify({current:membership.get(address)??'main',rooms,choosing:waiting.has(address),confirmed,error})
  void room.send('sessionDirectory',{payload},{to:[address]})
}
function refreshSessions(){
  const rooms=listed()
  for(const [a,e] of allPlayers)if(PlayerState.getOrNull(e)?.joined)directory(a,false,'',rooms)
}
function transfer(address:string,entity:Entity){
  const previous=membership.get(address)
  if(previous&&previous!==current){
    const old=battles.get(previous)
    old?.players.delete(address)
    old?.playerNoise.delete(address)
    old?.lastSurvivalPositions.delete(address)
  }
  membership.set(address,current)
  allPlayers.set(address,entity)
  players.set(address,entity)
  Deployment.createOrReplace(entity,{id:current})
}
function assignArrival(address:string,mode:GameMode){
  // A late arrival waits in an empty staging area. This prevents automatic
  // participation, mission rewards, and resets before they choose a squad.
  waiting.delete(address)
  if(mode==='coop-bots'&&listed().length)waiting.add(address)
  if(mode==='pvp'){
    for(const [id,b] of battles){
      const m=MatchState.get(b.matchEntity)
      if(m.mode==='pvp'&&m.phase!=='lobby'){selectBattle(id);return}
    }
  }
  selectBattle('main')
  if(joinedPlayerCount()||MatchState.get(matchEntity).phase!=='lobby')createBattle()
  if(waiting.has(address))MatchState.getMutable(matchEntity).mode='coop-bots'
}
function chooseSession(address:string,data:{id:string,index:number,action:string}){
  const entity=players.get(address),campaign=clientProgress.get(address)
  const fail=(msg:string)=>directory(address,false,msg)
  if(!entity||!campaign||loading.has(address))return fail('Connect to Exodus first.')
  const player=PlayerState.getMutable(entity),pos=getPlayerPosition(address)
  if(!player.joined||!player.alive||!pos||!isInsideOutpost(pos))return fail('Use the Outpost teleport.')
  const difficulty=MatchState.get(matchEntity).difficulty
  if(data.action==='start'){
    if(!isMissionUnlocked(data.index,campaign.completedGeneratedMissions))return fail('Complete the previous mission first.')
    if(!waiting.has(address))createBattle()
    transfer(address,entity)
    if(campaign.missionAcceptedIndex!==data.index)campaign.missionDataRamFound=campaign.missionMemoryFound=0
    campaign.missionAcceptedIndex=data.index
    campaign.deploymentWave=data.index%GAME.totalMissions+1
    activeGeneratedMissionByPlayer.set(address,data.index)
    startCountdown('coop-bots',isDifficulty(difficulty)?difficulty:'normal',campaign.deploymentWave)
  }else if(data.action==='join'){
    const listing=listed().find(r=>r.id===data.id)
    if(!listing)return fail('That mission has ended. Choose a different session.')
    if(data.id!==current){
      if(listing.players>=GAME.maxPlayers)return fail('This squad is full.')
      selectBattle(data.id)
      transfer(address,entity)
      syncJoinedMission(address)
      player.missionStartedAt=Date.now()
      player.missionDamageTaken=0
    }
  }else return fail('Unknown mission request.')
  waiting.delete(address)
  syncParts(address)
  sendProgress(address,campaign)
  void savePlayer(address)
  directory(address,true)
  refreshSessions()
}
let directoryTimer=0
function tickBattles(dt:number){
  for(const [id,b] of battles){
    selectBattle(id)
    serverSystem(dt)
    if(id!=='main'&&!joinedPlayerCount()&&![...b.players.keys()].some(a=>loading.has(a))){
      removeDynamicEntities()
      for(const e of impactFx.keys())engine.removeEntity(e)
      for(const a of players.keys())membership.delete(a)
      engine.removeEntity(matchEntity)
      selectBattle('main')
      battles.delete(id)
    }
  }
  selectBattle('main')
  directoryTimer+=dt
  if(directoryTimer>3){directoryTimer=0;refreshSessions()}
}

function normalizeAddress(value: string) {
  return value.toLowerCase()
}

function createMatchState() {
  matchEntity = engine.addEntity()
  MatchState.create(matchEntity, {
    destroyedCity:'',
    phase: 'lobby',
    mode: 'solo-bots',
    round: 1,
    startsAt: 0,
    endsAt: 0,
    alivePlayers: 0,
    zoneRadius: GAME.initialZoneRadius,
    heartbeat: Date.now(),
    winner: '',
    announcement: 'Choose a mode to enter the arena',
    difficulty: 'normal',
    threatLevel: 0
  })
  syncBattle(matchEntity, [MatchState.componentId], current==='main'?100:undefined)
}

function getAvatar(address: string): Entity | undefined {
  for (const [entity, identity] of engine.getEntitiesWith(PlayerIdentityData)) {
    if (normalizeAddress(identity.address) === address) return entity
  }
  return undefined
}

function getPlayerPosition(address: string) {
  const avatar = getAvatar(address)
  return avatar ? Transform.getOrNull(avatar)?.position : undefined
}

function safeDirection(x: number, y: number, z: number) {
  const length = Math.sqrt(x * x + y * y + z * z)
  if (!Number.isFinite(length) || length < 0.5 || length > 1.5) return undefined
  return Vector3.create(x / length, y / length, z / length)
}

function pointToRayDistance(origin: Vector3, direction: Vector3, point: Vector3) {
  const relative = Vector3.subtract(point, origin)
  const distanceAlongRay = Vector3.dot(relative, direction)
  if (distanceAlongRay < 0) return { distanceAlongRay, miss: Number.POSITIVE_INFINITY }
  const closestPoint = Vector3.add(origin, Vector3.scale(direction, distanceAlongRay))
  return { distanceAlongRay, miss: Vector3.distance(point, closestPoint) }
}

const cosmetics=new Map<string,{drone:number,hologram:number}>()
function syncGear(address:string){
 void room.send('prestigeSync',{payload:JSON.stringify({playerId:address,...cosmetics.get(address),aura:serverAuraTier.get(address)??-1})},{to:[address]})
}
const loading=new Set<string>()
const cancelled=new Set<string>()
const guests=new Set<string>()
// Only the server runtime can select preview storage. Never downgrade a failed live read.
const previewSaves=new Map<string,Snapshot>()
// Keep a non-recursive copy of pre-scavenging equipment without regranting it on reconnect.
const legacyInventory=new Map<string,Record<string,number|string>>()
let previewRoom:boolean|undefined
async function inPreview(){
  if(previewRoom===undefined){
    const {realmInfo}=await getRealm({})
    if(!realmInfo)throw Error('Realm unavailable')
    previewRoom=realmInfo.isPreview===true
  }
  return previewRoom
}
const boardAt=new Map<string,number>()
function blankOps():OpsRecord{return {rp:0,periods:{},kingKills:0,squadCompleted:0}}
function initial():Snapshot{return {schema:1,loadout:{...defaultLoadout,materials:0,deaths:0,...sanitizeProgress({})},ops:blankOps()}}
async function legacy(address:string):Promise<Snapshot>{
 const [old,ops]=await Promise.all([
  Storage.player.get<PersistedLoadout>(address,'project-exodus-loadout',{fresh:true}),
  Storage.player.get<OpsRecord>(address,'project-exodus-operations-v1',{fresh:true})])
 if(old!==null&&(!old||!isWeaponId(old.equippedWeapon)||!Number.isInteger(old.lifetimeKills)))throw Error('Malformed legacy loadout')
 if(ops!==null&&(!ops||!Number.isInteger(ops.rp)||!ops.periods))throw Error('Malformed legacy operations')
 const fresh=initial()
 return {schema:1,loadout:{...fresh.loadout,...old,inventoryVersion:old?old.inventoryVersion:fresh.loadout.inventoryVersion,...sanitizeProgress(old)},ops:{...fresh.ops,...ops}}
}
async function loadPlayer(address:string,displayName:string,mode:GameMode='solo-bots'){
  const avatar=getAvatar(address)
  const id=avatar!==undefined?PlayerIdentityData.getOrNull(avatar):undefined
  if(!id||normalizeAddress(id.address)!==address)throw Error('Missing server identity')
  if(id.isGuest===false&&/^0x[0-9a-f]{40}$/.test(address))guests.delete(address)
  else guests.add(address)
  const snapshot=await inPreview() ? (previewSaves.get(address)??initial())
    : guests.has(address)?initial():(await openSave(address,()=>legacy(address))??initial())
  if(cancelled.has(address)||getAvatar(address)!==avatar)throw Error('Player left')
  const saved:PersistedLoadout=snapshot.loadout
  const persisted={...saved}
  if((saved.inventoryVersion??0)<2){
    const backup:Record<string,number|string>={}
    for(const field of Object.keys(emptyInventory) as (keyof typeof emptyInventory)[]){
      const value=saved[field]
      if(value!==undefined)backup[field]=value
    }
    legacyInventory.set(address,backup)
    Object.assign(persisted,emptyInventory)
  }else if(saved.previousInventory)legacyInventory.set(address,saved.previousInventory)
  else legacyInventory.delete(address)
  const history:Record<string,string[]>={}
  for(const [key,list] of Object.entries(persisted.partHistory??{})){
    if(/^\d{1,2}$/.test(key)&&Array.isArray(list))history[key]=list.filter(x=>/^\d+$/.test(x)).slice(0,6)
  }
  partsByPlayer.set(address,history)
  clientProgress.set(address,progressFromPersisted(persisted))
  opsRecords.set(address,snapshot.ops)
  cosmetics.set(address,{drone:persisted.drone??-1,hologram:persisted.hologram??-1})
  serverAuraTier.set(address,persisted.aura??-1)
  const existing=allPlayers.get(address)
  if(existing&&PlayerState.getOrNull(existing)?.joined)selectPlayer(address)
  else assignArrival(address,mode)
  const entity=existing??engine.addEntity()
  clearDry(address)
  PlayerState.createOrReplace(entity,{
    playerId: address,
    displayName: displayName || `Runner ${address.slice(2, 6)}`,
    hp: 100,
    shield: 50,
    kills: persisted.lifetimeKills ?? 0,
    deathCause:'',deathSource:'',deathFocus:Vector3.Zero(),
    deaths: persisted.deaths??0,
    buildStock:Math.max(0,Math.floor(persisted.buildStock??0)),missionParts:0,claimedParts:'',
    petrol:Math.min(600,Math.max(0,persisted.petrol??360)),boostId:0,jetpack:persisted.jetpack===true,gas:Math.max(0,Math.min(100,Math.floor(persisted.gas??0))),
    researchLevel:persisted.researchLevel===1?1:0,workshopGun:isWeaponId(persisted.workshopGun??'')?persisted.workshopGun!:'',
    materials: persisted.materials??0,
    equippedWeapon: isWeaponId(persisted.equippedWeapon) ? persisted.equippedWeapon : 'pulse-rifle',
    gunRifle:gunId(persisted,'pulse-rifle'),
    ammoRifle: gunId(persisted,'pulse-rifle')==='empty'?0:Math.max(0, persisted.ammoRifle ?? defaultLoadout.ammoRifle),
    gunShotgun:gunId(persisted,'scattergun'),
    ammoShotgun: gunId(persisted,'scattergun')==='empty'?0:Math.max(0, persisted.ammoShotgun ?? defaultLoadout.ammoShotgun),
    gunPistol:gunId(persisted,'rail-pistol'),
    ammoPistol: gunId(persisted,'rail-pistol')==='empty'?0:Math.max(0, persisted.ammoPistol ?? defaultLoadout.ammoPistol),
    magazineRifle: Math.max(0,Math.min(gunStats(persisted,'pulse-rifle').magazine,persisted.magazineRifle??gunStats(persisted,'pulse-rifle').magazine)),
    magazineShotgun: Math.max(0,Math.min(gunStats(persisted,'scattergun').magazine,persisted.magazineShotgun??gunStats(persisted,'scattergun').magazine)),
    magazinePistol: Math.max(0,Math.min(gunStats(persisted,'rail-pistol').magazine,persisted.magazinePistol??gunStats(persisted,'rail-pistol').magazine)),
    medkits: Math.max(0, persisted.medkits ?? defaultLoadout.medkits),
    shieldCells: Math.max(0, persisted.shieldCells ?? defaultLoadout.shieldCells),
    water: Math.max(0, persisted.water ?? defaultLoadout.water),
    bombs: Math.max(0, persisted.bombs ?? defaultLoadout.bombs),
    lifeCredits: Math.max(0, persisted.lifeCredits ?? defaultLoadout.lifeCredits),
    stamina: 100,
    hunger: 100,
    thirst: 100,
    missionId: persisted.missionId&&isMissionId(persisted.missionId)?persisted.missionId:'reach-city',
    missionComplete: persisted.missionComplete??false,
    missionsCompleted: Math.max(0, persisted.missionsCompleted ?? 0),
    mutantKills: Math.max(0,persisted.mutantKills??0), droneKills: Math.max(0,persisted.droneKills??0), lootCollected: Math.max(0,persisted.lootCollected??0), explosivesUsed: Math.max(0,persisted.explosivesUsed??0), healingDone: Math.max(0,persisted.healingDone??0), medkitsUsed: Math.max(0,persisted.medkitsUsed??0), watersUsed: Math.max(0,persisted.watersUsed??0), tradesCompleted: Math.max(0,persisted.tradesCompleted??0), soloMissions: Math.max(0,persisted.soloMissions??0), coopMissions: Math.max(0,persisted.coopMissions??0),
    suppliesDelivered:Math.max(0,persisted.suppliesDelivered??0), outpostDefenses:Math.max(0,persisted.outpostDefenses??0), cleanSweeps:Math.max(0,persisted.cleanSweeps??0), locationsDiscovered:Math.max(0,persisted.locationsDiscovered??0), missionTypesMask:Math.max(0,persisted.missionTypesMask??0), noHitMissions:Math.max(0,persisted.noHitMissions??0), headshots:Math.max(0,persisted.headshots??0), legendaryLoot:Math.max(0,persisted.legendaryLoot??0), weaponsCollected:Math.max(0,persisted.weaponsCollected??0), ammoRoundsCollected:Math.max(0,persisted.ammoRoundsCollected??0), gearTypesMask:Math.max(0,persisted.gearTypesMask??0), badgeGearUsedMask:Math.max(0,persisted.badgeGearUsedMask??0), badgePlacesMask:Math.max(0,persisted.badgePlacesMask??0), explosiveKills:Math.max(0,persisted.explosiveKills??0), speedRuns:Math.max(0,persisted.speedRuns??0), nightMissions:Math.max(0,persisted.nightMissions??0), missionDamageTaken:0, missionStartedAt:Date.now(),
    joined: true,
    alive: true
  })
  if(!existing)syncEntity(entity, [PlayerState.componentId, Deployment.componentId])
  transfer(address,entity)
  return entity
}

async function savePlayer(address: string) {
  const entity = allPlayers.get(address)??players.get(address)
  const state = entity ? PlayerState.getOrNull(entity) : undefined
  if (!state) return
  const ops=opsRecords.get(address), progress=clientProgress.get(address)
  if(!ops||!progress||guests.has(address))return
  const loadout:PersistedLoadout={
      inventoryVersion:2,previousInventory:legacyInventory.get(address),
      buildStock:state.buildStock,jetpack:state.jetpack,gas:state.gas,petrol:state.petrol,
      partHistory:{...partsByPlayer.get(address)},
      ...cosmetics.get(address),researchLevel:state.researchLevel,workshopGun:state.workshopGun,materials:state.materials,deaths:state.deaths,missionId:state.missionId,missionComplete:state.missionComplete,aura:serverAuraTier.get(address)??-1,
      equippedWeapon: isWeaponId(state.equippedWeapon) ? state.equippedWeapon : 'pulse-rifle',
      gunRifle: state.gunRifle,
      ammoRifle: state.ammoRifle,
      gunShotgun: state.gunShotgun,
      ammoShotgun: state.ammoShotgun,
      gunPistol: state.gunPistol,
      ammoPistol: state.ammoPistol,
      magazineRifle: state.magazineRifle,
      magazineShotgun: state.magazineShotgun,
      magazinePistol: state.magazinePistol,
      medkits: state.medkits,
      shieldCells: state.shieldCells,
      water: state.water,
      bombs: state.bombs,
      lifeCredits: state.lifeCredits,
      lifetimeKills: state.kills,
      missionsCompleted: state.missionsCompleted, mutantKills:state.mutantKills, droneKills:state.droneKills, lootCollected:state.lootCollected, explosivesUsed:state.explosivesUsed, healingDone:state.healingDone, medkitsUsed:state.medkitsUsed, watersUsed:state.watersUsed, tradesCompleted:state.tradesCompleted, soloMissions:state.soloMissions, coopMissions:state.coopMissions, suppliesDelivered:state.suppliesDelivered, outpostDefenses:state.outpostDefenses, cleanSweeps:state.cleanSweeps, locationsDiscovered:state.locationsDiscovered, missionTypesMask:state.missionTypesMask, noHitMissions:state.noHitMissions, headshots:state.headshots, legendaryLoot:state.legendaryLoot, weaponsCollected:state.weaponsCollected, ammoRoundsCollected:state.ammoRoundsCollected, gearTypesMask:state.gearTypesMask, badgeGearUsedMask:state.badgeGearUsedMask, badgePlacesMask:state.badgePlacesMask, explosiveKills:state.explosiveKills, speedRuns:state.speedRuns, nightMissions:state.nightMissions,
      ...progress
  }
  if(previewRoom){
    previewSaves.set(address,JSON.parse(JSON.stringify({schema:1,loadout,ops})))
    return
  }
  await queueSave(address,{schema:1,loadout,ops},()=>{
    const stale=PlayerState.getMutableOrNull(entity!)
    if(stale)stale.joined=false
    sendResult(address,'join',false,'Save changed in another session. Rejoin to restore it.')
  })
}

function sendResult(address: string, action: string, ok: boolean, detail: string) {
  void room.send('actionResult', { action, ok, detail }, { to: [address] })
}

function announce(kind: string, text: string, to?: string) {
  void room.send('serverEvent', { kind, text }, { to: to?[to]:audience() })
}

function isNear(address: string, x: number, z: number, radius = 6) {
  const position = getPlayerPosition(address)
  return !!position && Vector3.distance(position, Vector3.create(x, position.y, z)) <= radius
}

const reloadUntil=new Map<string,number>()
function reloadPlayerWeapon(address: string, weaponId: string) {
  if(Date.now()<(reloadUntil.get(address)??0))return sendResult(address,'reload',false,'Reloading')
  const entity = players.get(address)
  const player = entity ? PlayerState.getMutableOrNull(entity) : undefined
  if (!player || !isWeaponId(weaponId)) return sendResult(address, 'reload', false, 'Weapon is unavailable')
  const weapon = gunStats(player,weaponId)
  if(weapon.gunId==='empty')return sendResult(address,'reload',false,'Find a gun first')
  const missing = weapon.magazine - player[weapon.magazineField]
  const moved = Math.min(missing, player[weapon.ammoField])
  if (moved <= 0) return sendResult(address, 'reload', false, missing <= 0 ? 'Magazine already full' : 'No reserve ammunition')
  player[weapon.ammoField] -= moved
  player[weapon.magazineField] += moved
  reloadUntil.set(address,Date.now()+RELOAD_MS)
  sendResult(address, 'reload', true, `${weapon.name} reloaded`)
}

function joinedPlayerCount() {
  let count = 0
  for (const [, state] of inBattle(PlayerState)) if (state.joined) count += 1
  return count
}

function aliveCombatantCount() {
  let count = 0
  for (const [, state] of inBattle(PlayerState)) if (state.joined && state.alive) count += 1
  for (const [, state] of inBattle(BotState)) if (state.active && state.hp > 0) count += 1
  return count
}

function alivePlayerCount() {
  let count = 0
  for (const [, state] of inBattle(PlayerState)) if (state.joined && state.alive) count += 1
  return count
}

function activeEnemyCount() {
  let count = 0
  for (const [, state] of inBattle(BotState)) if (state.active && state.hp > 0) count += 1
  return count
}

function resetPlayersForRound() {
  for (const [, state] of inBattle(PlayerState)) {
    if (!state.joined) continue
    const mutable = PlayerState.getMutable(players.get(normalizeAddress(state.playerId))!)
    clearDry(mutable.playerId)
    mutable.missionStartedAt=Date.now()
    mutable.missionDamageTaken=0
    mutable.hp = 100
    mutable.shield = 50
    // Materials belong to the persistent inventory.
    mutable.stamina = 100
    mutable.hunger = 100
    mutable.thirst = 100
    mutable.alive = true
  }
}

function resetPlayerForRespawn(player: ReturnType<typeof PlayerState.getMutable>, joined: boolean) {
  resetPressure(player.playerId)
  clearDry(player.playerId)
  reloadUntil.delete(player.playerId)
  player.hp = 100
  player.shield = 50
  player.stamina = 100
  player.hunger = 100
  player.thirst = 100
  player.alive = true
  player.joined = joined
}

function removeDynamicEntities() {
  rounds.clear()
  for (const entity of [...bots.values()])clearEnemy(entity)
  motion.clear();fallen.clear()
  for (const parts of enemyParts.values()) for (const entity of parts) engine.removeEntity(entity)
  for (const entity of projectiles.keys()) engine.removeEntity(entity)
  for (const entity of builds.values()) engine.removeEntity(entity)
  for (const entity of loot.values()) engine.removeEntity(entity)
  for (const entity of thrownBombs.values()) engine.removeEntity(entity)
  bots.clear()
  enemyParts.clear()
  enemyEyes.clear()
  projectiles.clear()
  backupCalls.clear()
  kingChargeReadyAt.clear();rushes.clear();swings.clear();followThrough.clear();nextDroneVolley.clear()
  enemyEmoteCounters.clear()
   mutantWalkStates.clear()
  reinforcementsSpawned = 0
  builds.clear()
  loot.clear()
  thrownBombs.clear()

}

function enemyPart(botId: string, parent: Entity, position: Vector3, scale: Vector3, color: string, mesh: 'box' | 'cylinder' | 'sphere' = 'box', emissive = false, rotation = Quaternion.Identity()) {
  const entity = engine.addEntity()
  Transform.create(entity, { position, scale, rotation, parent })
  if (mesh === 'cylinder') MeshRenderer.setCylinder(entity, 0.5, 0.5)
  else if (mesh === 'sphere') MeshRenderer.setSphere(entity)
  else MeshRenderer.setBox(entity)
  Material.setPbrMaterial(entity, {
    albedoColor: Color4.fromHexString(color), emissiveColor: emissive ? Color4.fromHexString(color) : undefined,
    emissiveIntensity: emissive ? 2.4 : 0, metallic: color === '#62665aff' ? 0.05 : 0.68, roughness: 0.48
  })
  syncBattle(entity, [Transform.componentId, MeshRenderer.componentId, Material.componentId])
  const parts = enemyParts.get(botId) ?? []; parts.push(entity); enemyParts.set(botId, parts)
  return entity
}

function buildMutantModel(botId: string, root: Entity, variant: EnemyVariant) {
  const berserker = variant === 'berserker-mutant', stalker = variant === 'stalker-mutant', infected = variant === 'infected-mutant'
  const s = berserker ? 1.35 : stalker ? 0.82 : 1
  const skin = infected ? '#78813cff' : stalker ? '#383b35ff' : '#62665aff'
  enemyPart(botId, root, Vector3.create(0,1.25*s,0), Vector3.create(1.1*s,1.65*s,.7*s), skin, 'cylinder')
  enemyPart(botId, root, Vector3.create(0,2.45*s,-.08), Vector3.create(.72*s,.72*s,.68*s), skin, 'sphere')
  enemyPart(botId, root, Vector3.create(-.85*s,1.35*s,0), Vector3.create(.38*s,1.75*s,.4*s), skin, 'box', false, Quaternion.fromEulerDegrees(0,0,-18))
  enemyPart(botId, root, Vector3.create(.85*s,1.35*s,0), Vector3.create(.38*s,1.75*s,.4*s), skin, 'box', false, Quaternion.fromEulerDegrees(0,0,18))
  enemyPart(botId, root, Vector3.create(-.92*s,.35*s,0), Vector3.create(.42*s,.68*s,.48*s), '#202226ff')
  enemyPart(botId, root, Vector3.create(.92*s,.35*s,0), Vector3.create(.42*s,.68*s,.48*s), '#202226ff')
  enemyPart(botId, root, Vector3.create(-.2*s,2.55*s,-.5*s), Vector3.create(.15*s,.12*s,.08*s), '#ff1919ff', 'box', true)
  const eye = enemyPart(botId, root, Vector3.create(.2*s,2.55*s,-.5*s), Vector3.create(.15*s,.12*s,.08*s), '#ff1919ff', 'box', true)
  enemyEyes.set(botId, eye)
  enemyPart(botId, root, Vector3.create(0,2.25*s,-.54*s), Vector3.create(.55*s,.18*s,.08*s), '#d9c7a1ff')
  enemyPart(botId, root, Vector3.create(0,.65*s,0), Vector3.create(1*s,.9*s,.72*s), '#26272aff')
  if (infected) for (let i=0;i<3;i++) enemyPart(botId, root, Vector3.create((i-1)*.45,1.7+i*.2,.32), Vector3.create(.36,.36,.36), '#b4c929ff', 'sphere', true)
}

function buildDroneModel(botId: string, root: Entity, variant: EnemyVariant) {
  const support = variant === 'support-drone', scout = variant === 'scout-drone'
  enemyPart(botId, root, Vector3.Zero(), Vector3.create(support?1.7:1.4,.6,1.25), '#252a30ff')
  enemyPart(botId, root, Vector3.create(0,-.4,-.25), Vector3.create(.45,.45,.5), '#15191eff')
  const eye=enemyPart(botId, root, Vector3.create(0,.02,-.68), Vector3.create(.38,.27,.12), '#ff1616ff', 'box', true);enemyEyes.set(botId,eye)
  for(let i=0;i<4;i++){const a=Math.PI/4+i*Math.PI/2,x=Math.sin(a)*1.35,z=Math.cos(a)*1.35;enemyPart(botId,root,Vector3.create(x,0,z),Vector3.create(.18,.16,1.7),'#30363dff','box',false,Quaternion.fromEulerDegrees(0,-45-i*90,0));enemyPart(botId,root,Vector3.create(x*1.5,.08,z*1.5),Vector3.create(1.15,.1,1.15),scout?'#4b5055ff':'#20252aff','cylinder')}
  enemyPart(botId,root,Vector3.create(0,-.58,-.3),Vector3.create(.22,.55,.22),support?'#f0a62fff':'#343a40ff','cylinder')
  for(const x of[-.55,.55])enemyPart(botId,root,Vector3.create(x,-.52,.25),Vector3.create(.12,.55,.12),'#171a1eff','cylinder')
}

function buildMutantAvatar(botId: string, root: Entity, variant: EnemyVariant) {
  if (variant === 'king-mutant') {
    GltfContainer.create(root,{src:'assets/Models/KingMutantAnimated.glb',visibleMeshesCollisionMask:0,invisibleMeshesCollisionMask:0})
    Animator.create(root,{states:[{clip:'Idle',playing:true,loop:true},{clip:'Walk',playing:false,loop:true},{clip:'Jump',playing:false,loop:false},{clip:'Roar',playing:false,loop:false},{clip:'Attack 1',playing:false,loop:false},{clip:'Attack 2',playing:false,loop:false},{clip:'Get Hit',playing:false,loop:false},{clip:'Death',playing:false,loop:false}]})
    kingAnimationState.set(botId,'Idle'); return
  }
  if (!(variant in MUTANT_AVATARS)) return
  const appearance = MUTANT_AVATARS[variant as keyof typeof MUTANT_AVATARS]
  AvatarShape.create(root, {
    id: `project-exodus-${botId}`,
    name: '',
    bodyShape: 'urn:decentraland:off-chain:base-avatars:BaseMale',
    wearables: [...appearance.wearables],
    skinColor: appearance.skin,
    eyeColor: appearance.eye,
    hairColor: appearance.hair,
    expressionTriggerId: '',
    expressionTriggerTimestamp: 0,
    emotes: [],
    talking: false,
    showOnlyWearables: false
  })
}

function playMutantEmote(entity: Entity, botId: string, emote: string) {
  const avatar = AvatarShape.getMutableOrNull(entity)
  if (!avatar) return
  const next = (enemyEmoteCounters.get(botId) ?? 0) + 1
  enemyEmoteCounters.set(botId, next)
  avatar.expressionTriggerId = emote
  avatar.expressionTriggerTimestamp = next
}

function spawnBot(index: number, forcedVariant?: EnemyVariant, missionNumber = 1) {
  const match=MatchState.get(matchEntity), difficulty=isDifficulty(match.difficulty)?match.difficulty:'normal'
  const eligibleZones = forcedVariant ? ENEMY_SPAWN_ZONES.filter((candidate) => candidate.family === ENEMIES[forcedVariant].family) : [...ENEMY_SPAWN_ZONES]
  const zone=eligibleZones[index%eligibleZones.length]
  const mutantVariants:EnemyVariant[]=['standard-mutant','standard-mutant','berserker-mutant','stalker-mutant','infected-mutant']
  const droneVariants:EnemyVariant[]=['scout-drone','attack-drone','attack-drone','support-drone']
  const variant=forcedVariant??(zone.family==='mutant'?mutantVariants[index%mutantVariants.length]:droneVariants[index%droneVariants.length])
  const def=ENEMIES[variant], botId=`enemy-${match.round}-${nextEnemyId++}`
  // v57: 15x15 unique grid per island/building cluster. At Mission 10 this provides
  // 1,575 unique positions per family, so no two same-family enemies share a spawn point.
  const slot = Math.floor(index / Math.max(1, eligibleZones.length))
  const seedBase = index + slot * 131 + (def.family === 'drone' ? 7919 : 3571)
  let position: Vector3
  if (def.family === 'drone') {
    // v63: exactly 3 drones per non-Outpost island per mission level. The remaining
    // 2 drones per mission roam the bridge/river airspace. Every slot gets a distinct
    // orbit offset/altitude so drones do not fly shoulder-to-shoulder.
    const islandZones = COMBAT_LAND_ZONES.slice(1, 7) // Arena, Ruins, Plant, Docks, Camp, Beach
    const perIsland = Math.max(3, missionNumber * 3)
    const islandSlots = islandZones.length * perIsland
    const ordinal = index
    if (ordinal < islandSlots) {
      const islandIndex = Math.floor(ordinal / perIsland) % islandZones.length
      const local = ordinal % perIsland, land = islandZones[islandIndex]
      const ring = Math.floor(local / 6), angle = (local % 6) * (Math.PI * 2 / 6) + ring * .41 + islandIndex * .27
      const radius = 7 + ring * 4.2 + (local % 3) * 1.1
      position=Vector3.create(land.x+Math.cos(angle)*radius,6.5+((local+islandIndex)%6)*.8,land.z+Math.sin(angle)*radius)
    } else {
      const roam=ordinal-islandSlots, t=(roam+1)/(Math.max(1, missionNumber*2)+1)
      const routes=[[124,292,226,222],[254,218,373,282],[252,226,267,370],[254,204,371,112],[284,384,346,384],[240,94,240,202]]
      const r=routes[roam%routes.length], lane=Math.floor(roam/routes.length), side=((lane%2)*2-1)*(5+Math.floor(lane/2)*3)
      const dx=r[2]-r[0],dz=r[3]-r[1],len=Math.max(1,Math.hypot(dx,dz))
      position=Vector3.create(r[0]+dx*t+(-dz/len)*side,7.5+(roam%5)*.9,r[1]+dz*t+(dx/len)*side)
    }
  } else {
    // Mutants stay on island/building ground and are scattered throughout each zone.
    const seedX=((seedBase*73+19)%1009)/1008, seedZ=((seedBase*151+47)%1013)/1012
    position=mutantSpawnPoint(zone.zoneIndex,seedX*2-1,seedZ*2-1)
    for(let n=1;cityAt(position.x,position.z)&&n<16;n++)
      position=mutantSpawnPoint(zone.zoneIndex,((seedX+n*.38)%1)*2-1,((seedZ+n*.61)%1)*2-1)
  }
  if(def.family==='mutant')position=Vector3.create(position.x,mutantFootY(position,variant==='king-mutant'),position.z)
  const entity=engine.addEntity();Transform.create(entity,{position,scale:variant==='king-mutant'?Vector3.create(10.0,10.0,10.0):Vector3.One()});MeshCollider.setBox(entity,ColliderLayer.CL_POINTER)
  BotState.create(entity,{botId,displayName:def.name,hp:def.hp,active:true,targetId:'',family:def.family,variant,aiState:'patrol',maxHp:def.hp,damage:Math.round(def.damage*DIFFICULTY[difficulty].damage),speed:def.speed*DIFFICULTY[difficulty].speed*1.35,detection:def.detection*DIFFICULTY[difficulty].detection,homeX:position.x,homeZ:position.z,lastKnownX:position.x,lastKnownZ:position.z,lastSeenAt:0,stateUntil:0,attackReadyAt:0,reinforcementLevel:0,airborne:def.family==='drone'})
  if(def.family==='mutant'){
    buildMutantAvatar(botId,entity,variant)
    Raycast.create(entity,{originOffset:Vector3.create(0,.7,0),direction:{ $case:'globalDirection',globalDirection:Vector3.Forward()},maxDistance:1.4,queryType:RaycastQueryType.RQT_HIT_FIRST,timestamp:Date.now()})
    syncBattle(entity,variant==='king-mutant'?[Transform.componentId,MeshCollider.componentId,BotState.componentId,GltfContainer.componentId,Animator.componentId]:[Transform.componentId,MeshCollider.componentId,BotState.componentId,AvatarShape.componentId])
  }else{
    // Publish fix: synchronize the drone root before synchronizing its child meshes.
    // In the live realm the visual parts reference this entity as their Transform parent;
    // publishing the children first can leave the parent unresolved and make the drone
    // invisible even though its authoritative AI/projectiles continue to run.
    syncBattle(entity,[Transform.componentId,MeshCollider.componentId,BotState.componentId])
    // Drone geometry is built client-side from synchronized BotState in published matches.
    // This avoids relying on networked child Transform/MeshRenderer/Material entities.
  }
  motion.register(entity,variant==='king-mutant')
  bots.set(botId, entity)
}

function spawnLoot(index: number) {
  const cache = index < WORLD_LOOT_SPAWNS.length ? undefined : supplySpawns[index - WORLD_LOOT_SPAWNS.length]
  if(cache && demolished.has(cache.building))return
  const lootId = cache ? `room-${cache.building}-${cache.floor}` : `loot-${MatchState.get(matchEntity).round}-${index}`
  const spawn = cache ?? WORLD_LOOT_SPAWNS[index]
  const kinds = ['ammo-rifle','ammo-shotgun','ammo-pistol','bomb','materials','medkit','ammo-rifle','shield-cell','ammo-pistol','water'] as const
  const mission=MatchState.get(matchEntity).mode!=='pvp'
  const kind = cache?.kind ?? (spawn===BRIDGE_LOOT_SPAWNS[0]?'gun-rail-pistol':spawn===BRIDGE_LOOT_SPAWNS[1]?'ammo-pistol':spawn===BRIDGE_LOOT_SPAWNS[2]?'ammo-rifle':
    mission&&(index%10===4||spawn===BRIDGE_LOOT_SPAWNS[3])?'build-kit':
    index%40===6?'jetpack':index%20===8?'gas':kinds[index % kinds.length])
  const insideOutpost = Math.abs(spawn.x - OUTPOST_ZONE.centerX) <= OUTPOST_ZONE.halfWidth && Math.abs(spawn.z - OUTPOST_ZONE.centerZ) <= OUTPOST_ZONE.halfDepth
  if (insideOutpost) return
  const amount = reservePacks[kind] || (kind === 'ammo-rifle' ? 30 : kind === 'ammo-shotgun' ? 8 : kind === 'ammo-pistol' ? 18 : kind === 'gas'?40:kind === 'materials' ? 5 : 1)
  const entity = engine.addEntity()
  Transform.create(entity, { position: Vector3.create(spawn.x, spawn.y ?? 1.05, spawn.z), scale: Vector3.create(0.85, 0.85, 0.85) })
  LootState.create(entity, { lootId, kind, amount, active: true })
  syncBattle(entity, [Transform.componentId, LootState.componentId])
  loot.set(lootId, entity)
}

function spawnPandoraBox(index: number) {
  const round = MatchState.get(matchEntity).round
  const spawn = PANDORA_BOX_SPAWNS[(round + index * 2) % PANDORA_BOX_SPAWNS.length]
  const lootId = `pandora-${round}-${index}`
  const entity = engine.addEntity()
  Transform.create(entity, {
    position: Vector3.create(spawn.x, 1.92, spawn.z),
    scale: Vector3.create(1.15, 0.9, 0.95),
    rotation: Quaternion.fromEulerDegrees(0, 45, 0)
  })
  MeshRenderer.setBox(entity)
  MeshCollider.setBox(entity, ColliderLayer.CL_POINTER)
  Material.setPbrMaterial(entity, {
    albedoColor: Color4.fromHexString('#222633ff'),
    emissiveColor: Color4.fromHexString('#b838ffff'),
    emissiveIntensity: 3.2,
    metallic: 0.72,
    roughness: 0.28
  })
  LootState.create(entity, { lootId, kind: 'life-credit', amount: 1, active: true })
  syncBattle(entity, [Transform.componentId, MeshRenderer.componentId, MeshCollider.componentId, Material.componentId, LootState.componentId])
  loot.set(lootId, entity)
}

function beginRound(mode: GameMode, wave=1) {
  resetMetro()
  damaged.clear()
  MatchState.getMutable(matchEntity).destroyedCity=''
  missionAdvanceAt=0
  botTick=worldTick=survivalTick=0
  removeDynamicEntities()
  resetPlayersForRound()
  const state = MatchState.getMutable(matchEntity)
  state.phase = 'active'
  state.mode = mode
  state.startsAt = Date.now()
  state.endsAt = Date.now() + GAME.matchSeconds * 1000
  state.zoneRadius = GAME.initialZoneRadius
  state.winner = ''
  state.threatLevel = 0
  state.announcement = `Round ${state.round} live`
  state.threatLevel = mode === 'pvp' ? 0 : wave
  for(const address of players.keys())syncParts(address)
  if (mode !== 'pvp') spawnMissionEnemies(wave)
  for (let index = 0; index < WORLD_LOOT_SPAWNS.length + supplySpawns.length; index += 1) spawnLoot(index)
  for (let index = 0; index < GAME.pandoraBoxesPerRound; index += 1) spawnPandoraBox(index)
  state.alivePlayers = aliveCombatantCount()
  announce('round-start', `Round ${state.round} has begun. Survive the collapse.`)
}


function activeEnemyFamilyCount(family: 'mutant' | 'drone') {
  let count = 0
  for (const [, bot] of inBattle(BotState)) if (bot.active && bot.hp > 0 && bot.family === family) count += 1
  return count
}

function spawnMissionEnemies(mission: number) {
  const first=[...players].find(([,entity])=>PlayerState.getOrNull(entity)?.joined)
  const brief=first?missionForIndex(activeGeneratedMissionByPlayer.get(first[0])??-1):undefined
  const set=brief?.enemySet
  const mixed=!set||set==='Mixed hostiles'||set==='Outpost perimeter hostiles'
  const perFamily = GAME.missionBasePerFamily + (mission - 1) * GAME.missionIncreasePerFamily
  const mutants: EnemyVariant[] = ['standard-mutant','berserker-mutant','stalker-mutant','infected-mutant']
  const drones: EnemyVariant[] = ['scout-drone','attack-drone','support-drone']
  const kingCount=mixed||set==='King Mutant escort'?12*mission:0
  const mutantCount=set==='Drones'?0:perFamily
  const droneCount=set==='Mutants'||set==='King Mutant escort'?0:perFamily
  for (let i=0;i<mutantCount;i++) spawnBot(i, mutants[i % mutants.length], mission)
  for (let i=0;i<kingCount;i++) spawnBot(perFamily+i, 'king-mutant', mission)
  for (let i=0;i<droneCount;i++) spawnBot(i, drones[i % drones.length], mission)
  const state = MatchState.getMutable(matchEntity)
  state.announcement = `MISSION ${mission} START — MUTANTS ${mutantCount} • DRONES ${droneCount} • KINGS ${kingCount}`
  announce('mission-start', state.announcement)
}

function startCountdown(mode: GameMode, difficulty: Difficulty, wave=1) {
  const state = MatchState.getMutable(matchEntity)
  if (state.phase !== 'lobby') return
  state.threatLevel = mode==='pvp'?0:wave
  state.phase = 'countdown'
  state.mode = mode
  state.difficulty = difficulty
  state.startsAt = Date.now() + GAME.countdownSeconds * 1000
  state.endsAt = 0
  state.announcement = `Deployment in ${GAME.countdownSeconds} seconds`
  announce('countdown', state.announcement)
}

function finishRound() {
  const state = MatchState.getMutable(matchEntity)
  let winner = 'No survivor'
  if (state.mode === 'coop-bots') winner = alivePlayerCount() > 0 && activeEnemyCount() === 0 ? 'SURVIVOR TEAM' : activeEnemyCount() > 0 ? 'HOSTILE FORCES' : 'No survivor'
  else {
    for (const [, player] of inBattle(PlayerState)) if (player.joined && player.alive) winner = player.displayName
    for (const [, bot] of inBattle(BotState)) if (bot.active && bot.hp > 0) winner = bot.displayName
  }
  state.phase = 'results'
  state.endsAt = Date.now() + GAME.resultsSeconds * 1000
  state.winner = winner
  state.announcement = `${winner} survived round ${state.round}`
  announce('round-end', state.announcement)
  for (const address of players.keys()) executeTask(() => savePlayer(address))
}

// Server-authoritative Aura equip state. No visual preview or client HP value is trusted.
const serverAuraTier = new Map<string, number>()
const AURA_RP_REQUIREMENTS = [6000, 22000, 80000, 150000]
function applyDamageToPlayer(targetAddress: string, damage: number, attackerAddress: string,cause='',origin?:Vector3) {
  damage = Math.max(1, Math.round(damage * 0.8))
  const equippedAura = serverAuraTier.get(normalizeAddress(targetAddress)) ?? -1
  const earnedRp = opsRecords.get(normalizeAddress(targetAddress))?.rp ?? 0
  if (equippedAura >= 0 && equippedAura < AURA_RP_REQUIREMENTS.length && earnedRp >= AURA_RP_REQUIREMENTS[equippedAura]) {
    damage = Math.max(1, Math.ceil(damage * 0.5))
  }
  const targetEntity = players.get(targetAddress)
  const state = targetEntity ? PlayerState.getMutableOrNull(targetEntity) : undefined
  const position = getPlayerPosition(targetAddress)
  if (!state || !state.alive || (position && isInsideOutpost(position))) return false
  damage=pacedDamage(state.playerId,damage)
  if(!damage)return false
  const shieldDamage = Math.min(state.shield, damage)
  state.shield -= shieldDamage
  state.hp -= damage - shieldDamage
  if (MatchState.get(matchEntity).phase === 'active') state.missionDamageTaken += damage
  if (state.hp <= 0) {
    state.hp = 0
    state.alive = false
    state.deaths += 1
    const enemy=bots.get(attackerAddress)
    const bot=enemy?BotState.getOrNull(enemy):undefined
    const source=enemy?Transform.getOrNull(enemy)?.position:players.has(attackerAddress)?getPlayerPosition(attackerAddress):undefined
    state.deathCause=cause||(bot?'melee':attackerAddress==='storm'?'storm':'pvp')
    state.deathSource=bot?.displayName||({acid:'King Mutant',drone:'Drone',blast:'Explosion',storm:'Storm'} as Record<string,string>)[state.deathCause]||'Enemy player'
    const focus=origin??source??position??Vector3.Zero()
    state.deathFocus=Vector3.create(focus.x,focus.y+(origin?0:1.25),focus.z)
    const attackerEntity = players.get(attackerAddress)
    const attacker = attackerEntity ? PlayerState.getMutableOrNull(attackerEntity) : undefined
    if (attacker && attackerAddress !== targetAddress) attacker.kills += 1
    executeTask(()=>savePlayer(targetAddress))
    if(attacker)executeTask(()=>savePlayer(attackerAddress))
    announce('eliminated', 'You were eliminated. Your loadout remains saved.', targetAddress)
  }
  return true
}

function setEnemyEye(botId: string, state: string, damaged = false) {
  const eye = enemyEyes.get(botId)
  if (!eye) return
  const color = state === 'alert' || state === 'attack' || state === 'chase' ? '#ff1717ff' : state === 'suspicious' || state === 'investigate' ? '#ff6338ff' : '#7c0909ff'
  const style=color+(damaged?'hit':state==='patrol'?'idle':'active')
  if(lastEyeStyle.get(eye)===style)return
  lastEyeStyle.set(eye,style)
  Material.setPbrMaterial(eye, {
    albedoColor: Color4.fromHexString(color), emissiveColor: Color4.fromHexString(color),
    emissiveIntensity: damaged ? 4.2 : state === 'patrol' ? 1.15 : 3.2, metallic: 0.4, roughness: 0.3
  })
}

function spawnEnemyLoot(bot: ReturnType<typeof BotState.get>, position: Vector3) {
  const drop=clearEnemyDrop(position)
  if(!drop)return
  const lootId = `enemy-drop-${bot.botId}`
  const droneAmmo=bot.variant==='support-drone'?{kind:'ammo-shotgun',amount:8}:bot.variant==='scout-drone'?{kind:'ammo-pistol',amount:18}:{kind:'ammo-rifle',amount:30}
  const kind = bot.family === 'drone' ? droneAmmo.kind : 'contaminated-material'
  const amount = bot.family === 'drone' ? droneAmmo.amount : bot.variant === 'berserker-mutant' ? 5 : 3
  const entity = engine.addEntity()
  Transform.create(entity, { position: drop, scale: bot.family==='drone'?Vector3.create(.9,.5,.68):Vector3.create(0.55, 0.55, 0.55) })
  MeshCollider.setBox(entity,ColliderLayer.CL_POINTER)
  LootState.create(entity, { lootId, kind, amount, active: true })
  syncBattle(entity, [Transform.componentId, MeshCollider.componentId, LootState.componentId])
  loot.set(lootId, entity)
}

function applyDamageToBot(entity: Entity, damage: number, attackerAddress: string) {
  const bot = BotState.getMutableOrNull(entity)
  if (!bot || !bot.active) return false
  const transform = Transform.getMutableOrNull(entity)
  const before=bot.hp
  bot.hp = Math.max(0, bot.hp - damage)
  if(attackerAddress)void room.send('enemyHealth',{botId:bot.botId,hp:bot.hp,loss:Math.round(before-bot.hp),metal:bot.family==='drone'},{to:[attackerAddress]})
  if(bot.aiState!=='slam')bot.aiState = 'alert'
  bot.targetId = attackerAddress
  bot.stateUntil = Date.now() + 700
  setEnemyEye(bot.botId, 'alert', bot.family === 'drone' && bot.hp < bot.maxHp * 0.3)
  if(bot.hp>0&&!swings.has(entity)&&!followThrough.has(entity)) {
  if(bot.variant==='king-mutant'){if(bot.aiState!=='slam')playKingAnimation(entity,bot.botId,'Get Hit',true)}else if (bot.family === 'mutant') {playMutantEmote(entity, bot.botId, 'getHit');mutantWalkStates.delete(bot.botId)}
  }
  if (bot.hp <= 0) {
    bot.hp = 0
    bot.active = false
    bot.aiState = 'dead'
    if(bot.variant==='king-mutant')playKingAnimation(entity,bot.botId,'Death',true);else if (bot.family === 'mutant') playMutantEmote(entity, bot.botId, 'knockOut')
    if (transform) {
      spawnEnemyLoot(bot, transform.position)
      // Keep the native knockout pose upright at its root while the animated body falls.
      swings.delete(entity);followThrough.delete(entity);rushes.delete(entity)
      fallen.set(entity,Date.now()+(bot.variant==='king-mutant'?3800:3000))
    }
    setEnemyEye(bot.botId, 'dead')
    const attackerEntity = players.get(attackerAddress)
    const attacker = attackerEntity ? PlayerState.getMutableOrNull(attackerEntity) : undefined
    if (attacker) {
      attacker.kills += 1
      if(bot.variant==='king-mutant'){const rec=opsRecords.get(attackerAddress);if(rec)rec.kingKills++}
      if(bot.family==='mutant') attacker.mutantKills += 1; else if(bot.family==='drone') attacker.droneKills += 1
      if (explosiveDamageSource===attackerAddress) attacker.explosiveKills += 1
      attacker.materials += 2
    }
    const squadEntry = [...squads].find(([, squad]) => squad.members.includes(attackerAddress) && !!squad.operation)
    if (squadEntry) {
      const [id, squad] = squadEntry
      squad.progress = Math.min(10, squad.progress + 1)
      if (squad.progress === 10) {
        squad.operation = ''
        for (const member of squad.members) {
          const memberEntity = players.get(member)
          const memberState = memberEntity ? PlayerState.getMutableOrNull(memberEntity) : undefined
          if (memberState?.joined) { memberState.materials += 20; const rec=opsRecords.get(member);if(rec){rec.squadCompleted++;operationChanged(member);executeTask(()=>saveOperations(member))} sendResult(member, 'squad', true, 'Squad operation complete: +20 materials'); executeTask(() => savePlayer(member)) }
        }
      }
      broadcastSquad(id)
    }
    operationChanged(attackerAddress)
    executeTask(()=>saveOperations(attackerAddress))
    announce('enemy-down', `${bot.displayName} neutralized${bot.family === 'drone' ? ' — ammunition crate dropped' : ' — contaminated material dropped'}`, attackerAddress)
  }
  return true
}

function createEnemyProjectile(origin: Vector3, targetId: string, damage: number, toxic: boolean,shooter='enemy-projectile') {
  const target = players.has(targetId) ? getPlayerPosition(targetId) : undefined
  if (!target) return
  const direction = Vector3.normalize(Vector3.subtract(Vector3.create(target.x, target.y + 0.8, target.z), origin))
  const entity = engine.addEntity()
  Transform.create(entity, { position: Vector3.clone(origin), scale: Vector3.create(toxic ? 0.42 : 0.22, toxic ? 0.42 : 0.22, toxic ? 0.42 : 0.7), rotation: Quaternion.multiply(Quaternion.lookRotation(direction), Quaternion.fromEulerDegrees(0,270,0)) })
  if (toxic) { GltfContainer.create(entity,{src:'assets/Models/MutantBullet_v66.glb',visibleMeshesCollisionMask:0,invisibleMeshesCollisionMask:0}); Transform.getMutable(entity).scale=Vector3.create(1.36,1.36,1.36); AudioSource.create(entity,{audioClipUrl:'assets/Audio/User/mutant-acid-attack.mp3',playing:true,loop:false,volume:.45}); syncBattle(entity,[Transform.componentId,GltfContainer.componentId,AudioSource.componentId]) }
  else { GltfContainer.create(entity,{src:'assets/Models/DroneBullet_v65.glb'}); Transform.getMutable(entity).scale=Vector3.create(1.36,1.36,1.36); AudioSource.create(entity,{audioClipUrl:'assets/Audio/User/enemy-missile-fire.mp3',playing:true,loop:false,volume:.45}); syncBattle(entity,[Transform.componentId,GltfContainer.componentId,AudioSource.componentId]) }
  Raycast.create(entity,{originOffset:Vector3.Zero(),direction:{ $case:'globalDirection',globalDirection:direction},maxDistance:1.25,queryType:RaycastQueryType.RQT_HIT_FIRST,timestamp:Date.now()})
  projectiles.set(entity, { targetId,shooter,origin:Vector3.clone(origin), velocity: Vector3.scale(direction, toxic ? 8 : 11), damage: Math.max(1,Math.round(damage*2)), expiresAt: Date.now() + 4200, toxic })
}

function spawnImpactFx(position:Vector3,toxic:boolean,damage=0){
  const now=Date.now(),count=toxic?7:9
  for(let i=0;i<count;i++){
    const a=(i/count)*Math.PI*2,rad=toxic?.55:.38,e=engine.addEntity()
    Transform.create(e,{position:Vector3.create(position.x+Math.cos(a)*rad,position.y+(i%3)*.12,position.z+Math.sin(a)*rad),scale:toxic?Vector3.create(.42,.18,.42):Vector3.create(.24,.12,.34),rotation:Quaternion.fromEulerDegrees(i*19,i*41,i*27)})
    MeshRenderer.setBox(e)
    Material.setPbrMaterial(e,toxic?{albedoColor:Color4.fromHexString('#38ff56aa'),emissiveColor:Color4.fromHexString('#22d948ff'),emissiveIntensity:2.8,roughness:.45}:{albedoColor:Color4.fromHexString(i%2?'#49bfffff':'#ff6b18ff'),emissiveColor:Color4.fromHexString(i%2?'#39aaffff':'#ff7a18ff'),emissiveIntensity:8,roughness:.2})
    if(!toxic&&i===0)AudioSource.create(e,{audioClipUrl:'assets/Audio/User/enemy-big-explosion.mp3',playing:true,loop:false,volume:1})
    syncBattle(e,!toxic&&i===0?[Transform.componentId,MeshRenderer.componentId,Material.componentId,AudioSource.componentId]:[Transform.componentId,MeshRenderer.componentId,Material.componentId]);impactFx.set(e,{expiresAt:now+(toxic?900:900),toxic,damage:0,lastTick:0})
  }
}
function updateImpactFx(){const now=Date.now();for(const[e,fx]of impactFx){const t=Transform.getMutableOrNull(e);if(!t||now>=fx.expiresAt){engine.removeEntity(e);impactFx.delete(e);continue}}}

function updateProjectiles(dt: number) {
  updateImpactFx()
  const now = Date.now()
  for (const [entity, projectile] of projectiles) {
    const transform = Transform.getMutableOrNull(entity)
    if (!transform || now >= projectile.expiresAt) {
      engine.removeEntity(entity); projectiles.delete(entity); continue
    }
    Raycast.getMutable(entity).timestamp=now;const physicsHit=RaycastResult.getOrNull(entity)?.hits?.[0]
    if(physicsHit&&physicsHit.length<=1.25){spawnImpactFx(transform.position,projectile.toxic,projectile.damage);engine.removeEntity(entity);projectiles.delete(entity);continue}
    const next=Vector3.add(transform.position,Vector3.scale(projectile.velocity,dt))
    if(crossesWall(transform.position,next)){engine.removeEntity(entity);projectiles.delete(entity);continue}
    transform.position=next
    if (isInsideOutpost(transform.position)||protectedApproach(transform.position)) {
      engine.removeEntity(entity); projectiles.delete(entity); continue
    }
    if (players.has(projectile.targetId)&&PlayerState.getOrNull(players.get(projectile.targetId)!)?.joined) {
      const target = getPlayerPosition(projectile.targetId)
      if (target && Vector3.distance(transform.position, Vector3.create(target.x, target.y + 0.8, target.z)) < .95) {
        applyDamageToPlayer(projectile.targetId, projectile.damage,projectile.shooter,projectile.toxic?'acid':'drone',projectile.origin)
        spawnImpactFx(transform.position,projectile.toxic,projectile.damage)
        engine.removeEntity(entity); projectiles.delete(entity)
      }
    } else {
      // Old faction-targeted projectiles must not damage any enemy.
      engine.removeEntity(entity); projectiles.delete(entity)
    }
  }
}

function handleFire(address: string, directionX: number, directionY: number, directionZ: number, sequence=-1) {
  const match = MatchState.get(matchEntity)
  const playerEntity = players.get(address)
  const state = playerEntity ? PlayerState.getMutableOrNull(playerEntity) : undefined
  if (match.phase !== 'active' || !state?.joined || !state.alive) return sendResult(address, 'fire', false, 'Not active in this round')
  const direction = safeDirection(directionX, directionY, directionZ)
  if (!direction) return sendResult(address, 'fire', false, 'Invalid aim vector')
  const weapon = gunStats(state)
  const now = Date.now()
  if(now<(reloadUntil.get(address)??0))return sendResult(address,'fire',false,'Reloading')
  if (now - (lastShotAt.get(address) ?? 0) < weapon.fireDelayMs) return
  const playerPosition = getPlayerPosition(address)
  if (!playerPosition) return sendResult(address, 'fire', false, 'Player position unavailable')
  if (isInsideOutpost(playerPosition)) return sendResult(address, 'fire', false, 'Weapons are secured inside the Outpost')
  if(state[weapon.magazineField]<=0){
    // A stale positive prediction must never count as a deliberate dry trigger.
    if(sequence!==0)return sendResult(address,'fire',false,'Magazine empty - reload')
    const message=dryFire(state,now)
    if(weapon.gunId!=='empty' && gunId(state)==='empty')executeTask(()=>savePlayer(address))
    return sendResult(address,'fire',false,message)
  }
  if(sequence===0)return
  clearDry(address)
  const base=gunBase(weapon.gunId)
  state[weapon.magazineField] -= 1
  lastShotAt.set(address, now)
  playerNoise.set(address, { x: playerPosition.x, z: playerPosition.z, radius: 120, until: now + 2200 })
  const origin = Vector3.create(playerPosition.x, playerPosition.y + 1.35, playerPosition.z)
  const earned=opsRecords.get(address)?.rp??0
  const channels=earned>=110000?4:earned>=36000?2:0
  state.badgeGearUsedMask |= base==='pulse-rifle'?BADGE_GEAR.rifle:base==='rail-pistol'?BADGE_GEAR.pistol:BADGE_GEAR.shotgun
  const id=++shotSequence
  rounds.set(id,{owner:address,position:origin,direction,weapon:base,profile:weapon,range:Math.max(90,weapon.range),travel:0,damage:(weapon.damage+(state.workshopGun===weapon.id?5:0))*(1+channels)})
  void room.send('weaponFired',{sequence,id,playerId:address,weapon:base,gun:weapon.gunId,origin,direction},{to:audience()})
  sendResult(address,'fire',true,'Shot fired')
}

function damageMetro(index:number,amount:number){
 const p=city[index]
 if(!p?.hp||demolished.has(index)||isInsideOutpost(p))return
 const hp=(damaged.get(index)??p.hp)-amount
 if(hp>0){damaged.set(index,hp);return}
 damaged.delete(index)
 demolished.add(index)
 for(const [id,entity] of loot){
   if(!id.startsWith(`room-${index}-`))continue
   loot.delete(id)
   engine.removeEntity(entity)
 }
 MatchState.getMutable(matchEntity).destroyedCity=Array.from(demolished).join(',')
}
function buildBounds(e:Entity){
 const t=Transform.get(e),kind=BuildState.get(e).kind,side=Math.abs(t.rotation.y*t.rotation.w)>.4
 const wall=kind==='wall',floor=kind==='platform',ramp=kind==='ramp'
 const w=wall||floor||ramp?4:kind==='bench'?2.65:kind==='bed'?1.65:1
 const d=wall?.25:floor||ramp?4:kind==='bed'?2.65:1
 return {...t.position,y:t.position.y-(floor?.1:0),w:side?d:w,d:side?w:d,h:wall||ramp?3.2:floor?.2:kind==='bed'?.9:1.65}
}
function damageBuild(e:Entity,amount:number){
 const b=BuildState.getMutable(e)
 if(isInsideOutpost(Transform.get(e).position))return
 b.hp-=Math.ceil(amount)
 if(b.hp<=0){builds.delete(b.buildId);engine.removeEntity(e)}
}
let shotSequence=0
function advanceRounds(dt:number){
  const match=MatchState.get(matchEntity)
  if(match.phase!=='active'){rounds.clear();return}
  for(const [id,r] of rounds){
    const shooter=players.get(r.owner)
    const player=shooter===undefined?undefined:PlayerState.getMutableOrNull(shooter)
    if(!player?.joined){rounds.delete(id);continue}
    const step=Math.min(r.range-r.travel,bulletSpeed(r.weapon)*dt)
    const scenery=cityRay(r.position,r.direction,step)
    let wall=Math.min(wallDistance(r.position,r.direction,step),scenery.distance)
    let built:Entity|undefined
    for(const e of builds.values()){
      const d=boxRange(buildBounds(e),r.position,r.direction,step)
      if(d<wall){wall=d;built=e}
    }
    let distance=Math.min(step,wall),part='',victim='',enemy:Entity|undefined,critical=false
    for(const [entity,bot,t] of inBattle(BotState,Transform)){
      if(!bot.active||isInsideOutpost(t.position))continue
      const test=hitZone(r.position,r.direction,distance,t,bot.variant)
      if(!test||test.distance>=wall)continue
      distance=test.distance;part=test.zone.part;critical=test.zone.critical;enemy=entity
    }
    const weapon=r.profile
    if(match.mode!=='coop-bots')for(const [address,e] of players){
      if(address===r.owner)continue
      const target=PlayerState.getOrNull(e),p=getPlayerPosition(address)
      if(!target?.joined||!target.alive||!p||isInsideOutpost(p))continue
      const center=Vector3.create(p.x,p.y+1,p.z)
      const test=pointToRayDistance(r.position,r.direction,center)
      if(test.miss>1)continue
      const d=Math.max(0,test.distanceAlongRay-Math.sqrt(1-test.miss*test.miss))
      if(d>=distance||d+r.travel>weapon.range)continue
      distance=d;enemy=undefined;victim=address;part='player';critical=false
    }
    r.position=Vector3.add(r.position,Vector3.scale(r.direction,distance))
    r.travel+=distance
    if(enemy===undefined&&!victim&&wall===Infinity&&r.travel<r.range-.0001)continue
    rounds.delete(id)
    let variant='',sever=false,body=r.position,yaw=0
    if(enemy!==undefined){
      const bot=BotState.get(enemy),t=Transform.getMutable(enemy)
      variant=bot.variant
      body=Vector3.clone(t.position)
      yaw=2*Math.atan2(t.rotation.y,t.rotation.w)*180/Math.PI
      const damage=r.damage*(critical?2:1)
      sever=bot.family==='mutant'&&detachable(part)&&damage>=bot.hp
      applyDamageToBot(enemy,damage,r.owner)
      if(sever)t.scale=Vector3.create(.001,.001,.001)
      if(part==='head')player.headshots++
      if(critical)announce('critical',(part==='head'?'HEADSHOT':'CORE HIT')+'  x2  •  '+damage+' DMG',r.owner)
    }else if(victim)applyDamageToPlayer(victim,weapon.damage,r.owner)
    else if(wall!==Infinity){
      part='wall'
      if(built!==undefined)damageBuild(built,r.damage)
      else if(scenery.distance===wall)damageMetro(scenery.index,r.damage)
    }
    void room.send('roundImpact',{id,position:r.position,direction:r.direction,variant,part,critical,sever,body,yaw},{to:audience()})
  }
}
let explosiveDamageSource = ''
function explodeBomb(entity: Entity, bomb: ReturnType<typeof BombState.getMutable>) {
  const transform = Transform.getMutableOrNull(entity)
  if (!transform || bomb.phase !== 'thrown') return
  bomb.phase = 'blast'
  const force=(d:number)=>260*Math.max(0,1-d/BOMB.blastRadius)
  city.forEach((p,i)=>{
    if(!p.hp||demolished.has(i))return
    const damage=force(distanceToBox(p,transform.position))
    if(damage>0)damageMetro(i,damage)
  })
  for(const e of builds.values()){
    const damage=force(distanceToBox(buildBounds(e),transform.position))
    if(damage>0)damageBuild(e,damage)
  }
  bomb.expiresAt = Date.now() + 520
  transform.scale = Vector3.create(0.4, 0.4, 0.4)
  MeshRenderer.setSphere(entity)
  Material.setPbrMaterial(entity, {
    albedoColor: Color4.fromHexString('#fff0a0e8'), emissiveColor: Color4.fromHexString('#ff7a18ff'),
    emissiveIntensity: 12, metallic: 0, roughness: 0.22
  })
  for (const [address, playerEntity] of players) {
    const player = PlayerState.getOrNull(playerEntity), position = getPlayerPosition(address)
    if (!player?.alive || !position || isInsideOutpost(position)) continue
    const distance = Vector3.distance(transform.position, position)
    if (distance <= BOMB.blastRadius) applyDamageToPlayer(address, Math.max(12, Math.round(BOMB.maxDamage * (1 - distance / BOMB.blastRadius))), bomb.ownerId,'blast',transform.position)
  }
  for (const [botEntity, bot, botTransform] of inBattle(BotState, Transform)) {
    if (!bot.active) continue
    const distance = Vector3.distance(transform.position, botTransform.position)
    if (distance <= BOMB.blastRadius) {
      explosiveDamageSource=bomb.ownerId
      try { applyDamageToBot(botEntity, Math.max(12, Math.round(BOMB.maxDamage * (1 - distance / BOMB.blastRadius))), bomb.ownerId) } finally { explosiveDamageSource='' }
    }
  }
  playerNoise.set(bomb.ownerId, { x: transform.position.x, z: transform.position.z, radius: 150, until: Date.now() + 3000 })
  announce('explosion', 'BOMB DETONATED')
}

function handleThrowBomb(address: string, directionX: number, directionY: number, directionZ: number) {
  const match = MatchState.get(matchEntity), playerEntity = players.get(address)
  const player = playerEntity ? PlayerState.getMutableOrNull(playerEntity) : undefined
  if (match.phase !== 'active' || !player?.alive) return sendResult(address, 'bomb', false, 'Bombs are unavailable')
  if (player.bombs <= 0) return sendResult(address, 'bomb', false, 'No bombs - find a purple bomb pickup')
  const direction = safeDirection(directionX, directionY, directionZ), position = getPlayerPosition(address)
  if (!direction || !position) return sendResult(address, 'bomb', false, 'Invalid throw')
  if (isInsideOutpost(position)) return sendResult(address, 'bomb', false, 'Explosives are secured inside the Outpost')
  player.bombs -= 1
  player.explosivesUsed += 1
  player.badgeGearUsedMask |= BADGE_GEAR.bomb
  const bombId = `bomb-${MatchState.get(matchEntity).round}-${nextBombId++}`, entity = engine.addEntity()
  Transform.create(entity, { position: Vector3.create(position.x + direction.x, position.y + 1.45, position.z + direction.z), scale: Vector3.create(.34,.34,.34) })
  MeshRenderer.setSphere(entity)
  MeshCollider.setSphere(entity, ColliderLayer.CL_POINTER)
  Material.setPbrMaterial(entity, { albedoColor: Color4.fromHexString('#25291fff'), emissiveColor: Color4.fromHexString('#9b25ffff'), emissiveIntensity: 1.7, metallic: .58, roughness: .44 })
  const velocity = Vector3.add(Vector3.scale(direction, BOMB.throwSpeed), Vector3.create(0, 5.6, 0))
  BombState.create(entity, { bombId, ownerId: address, phase: 'thrown', explodeAt: Date.now() + BOMB.fuseMs, expiresAt: 0, velocityX: velocity.x, velocityY: velocity.y, velocityZ: velocity.z })
  syncBattle(entity, [Transform.componentId, MeshRenderer.componentId, MeshCollider.componentId, Material.componentId, BombState.componentId])
  thrownBombs.set(bombId, entity)
  sendResult(address, 'bomb', true, `Bomb thrown - ${player.bombs} remaining`)
}

function updateBombs(dt: number) {
  const now = Date.now()
  for (const [bombId, entity] of thrownBombs) {
    const bomb = BombState.getMutableOrNull(entity), transform = Transform.getMutableOrNull(entity)
    if (!bomb || !transform) { thrownBombs.delete(bombId); continue }
    if (bomb.phase === 'thrown') {
      if (now >= bomb.explodeAt) { explodeBomb(entity, bomb); continue }
      bomb.velocityY -= 9.8 * dt
      const velocity = Vector3.create(bomb.velocityX, bomb.velocityY, bomb.velocityZ)
      const next = Vector3.add(transform.position, Vector3.scale(velocity, dt))
      const surface=Math.max(.12,mutantSurfaceY(next)+.16)
      if(arenaRayDistance(transform.position,velocity,dt)<Infinity || (cityAt(next.x,next.z)&&cityRay(transform.position,Vector3.normalize(velocity),Vector3.length(velocity)*dt).index>=0)){
        next.x=transform.position.x;next.z=transform.position.z
        bomb.velocityX*=-.28;bomb.velocityZ*=-.28
      }
      if (next.y <= surface) { next.y = surface; bomb.velocityY = Math.abs(bomb.velocityY) * .28; bomb.velocityX *= .72; bomb.velocityZ *= .72 }
      transform.position = next
      transform.rotation = Quaternion.fromEulerDegrees(now * .22, now * .31, now * .17)
    } else if (bomb.phase === 'blast') {
      const remaining = Math.max(0, bomb.expiresAt - now), life = 1 - remaining / 520
      const size = Math.max(.001,.4*(1-life))
      transform.scale = Vector3.create(size, size, size)
      if (now >= bomb.expiresAt) { engine.removeEntity(entity); thrownBombs.delete(bombId) }
    }
  }
}

function jetBoost(address:string,request:number){
 const entity=players.get(address),p=entity?PlayerState.getMutableOrNull(entity):undefined
 const pos=getPlayerPosition(address),now=Date.now()
 if(!p?.joined||!p.alive||!p.jetpack||p.gas<10||!pos||isInsideOutpost(pos)||pos.y>45||
    MatchState.get(matchEntity).phase!=='active'||now<(boostReady.get(address)??0))return
 boostReady.set(address,now+700)
 p.gas-=10
 p.boostId=request
 executeTask(()=>savePlayer(address))
}
function handleBuild(address: string, kindValue: string, x: number, y: number, z: number, yaw: number,style=0) {
  const match = MatchState.get(matchEntity)
  const playerEntity = players.get(address)
  const player = playerEntity ? PlayerState.getMutableOrNull(playerEntity) : undefined
  const playerPosition = getPlayerPosition(address)
  if (match.phase !== 'active' || !player?.alive || !playerPosition) return sendResult(address, 'build', false, 'Building is unavailable')
  if (isInsideOutpost(playerPosition)) return sendResult(address, 'build', false, 'Building is disabled inside the Outpost')
  if(![x,y,z,yaw].every(Number.isFinite))return
  const reject=(message:string)=>sendResult(address,'build',false,message)
  function atDesk(){
    for(const e of builds.values()){
      const b=BuildState.get(e),p=Transform.get(e).position
      if(b.ownerId===address&&b.kind==='bench'&&Math.abs(p.y-playerPosition!.y)<2.4&&Vector3.distance(p,playerPosition!)<=4)return true
    }
    return false
  }
  if(kindValue==='forge'){
    if(!player.researchLevel||!atDesk())return reject('Stand within 4 m of your workshop desk')
    if(!isWeaponId(player.equippedWeapon)||player.materials<10)return reject('Requires 10 materials')
    const weapon=gunStats(player)
    if(weapon.gunId==='empty')return reject('Find a gun first')
    player.materials-=10
    player.workshopGun=weapon.id
    player[weapon.magazineField]=weapon.magazine
    executeTask(()=>savePlayer(address))
    return sendResult(address,'build',true,'MK II '+weapon.name+' fabricated • +5 damage vs enemies • full magazine')
  }
  if(kindValue==='undo'){
    for(const [id,e] of Array.from(builds.entries()).reverse()){
      if(BuildState.get(e).ownerId!==address)continue
      if(Vector3.distance(playerPosition,Transform.get(e).position)>32)return reject('Move closer to your last piece')
      const refund=BuildState.get(e).kind
      builds.delete(id);engine.removeEntity(e)
      player.buildStock++
      if(refund==='bed'||refund==='chair')player.materials+=refund==='bed'?4:2
      executeTask(()=>savePlayer(address))
      return sendResult(address,'build',true,'Last piece removed')
    }
    return reject('Nothing to undo')
  }
  if(!isBuildKind(kindValue)||!Number.isInteger(y)||y<0||y>=storeys)return reject('Invalid blueprint')
  if(!player.buildStock)return reject('Collect build kits during missions')
  if(![0,1,2].includes(style))return reject('Unknown design')
  const plan=blueprint(kindValue,x,z,yaw,y),snapped=plan.position
  if(plan.furniture&&(!plan.yard||!player.researchLevel))return reject('Place a first floor on Base Island to unlock Research I')
  const cost=kindValue==='chair'?2:kindValue==='bed'?4:0
  if(cost&&(!atDesk()||player.materials<cost))return reject('Stand at your workshop with '+cost+' materials')
  yaw=plan.yaw
  if(plan.ground<0||isInsideOutpost(snapped)||protectedApproach(snapped)||Vector3.distance(playerPosition,snapped)>10)return reject('Choose nearby buildable ground')
  if(y>0&&!plan.yard)return reject('Upper floors require the construction island')
  if(y===0&&coversPickup(snapped))return reject('Keep pickups accessible')
  let supported=y===0&&!plan.furniture,count=0
  for(const e of builds.values()){
    const t=Transform.get(e),b=BuildState.get(e),p=t.position
    if(b.ownerId===address&&inYard(p.x,p.z)===plan.yard)count++
    const distance=Math.hypot(p.x-snapped.x,p.z-snapped.z),rise=plan.deck-p.y
    if(distance<.1&&Math.abs(rise)<.3&&b.kind===kindValue)return reject('Already occupied')
    if(plan.furniture){
      if(distance<.1&&Math.abs(rise)<.3){
        if(b.kind!=='platform')return reject('Floor space occupied')
        if(b.ownerId===address)supported=true
      }
      continue
    }
    if(kindValue==='ramp'&&distance<.1&&Math.abs(rise)<.3&&b.kind!=='platform')return reject('Floor space occupied')
    if(b.ownerId===address&&((rise>3&&rise<3.4&&distance<=4.1&&(b.kind==='ramp'||b.kind==='wall'))||
       (Math.abs(rise)<.3&&distance<=4.1&&b.kind==='platform')))supported=true
  }
  if(!supported)return reject('Place a supporting wall, ramp or adjacent floor first')
  if(count>=(plan.yard?96:GAME.maxBuildsPerPlayer)||builds.size>=384)return reject('Build limit reached')
  const entity = engine.addEntity()
  Transform.create(entity, { position: snapped, scale: Vector3.One(), rotation: Quaternion.fromEulerDegrees(0, yaw, 0) })
  const walls=['assets/Models/YardWall.glb','assets/Models/ConcreteWall.glb','assets/Models/RuinedWall.glb']
  const floors=['assets/Models/YardFloor.glb','assets/Models/ConcreteFloor.glb','assets/Models/RuinedFloor.glb']
  GltfContainer.create(entity,{src:kindValue==='bench'?'assets/Models/YardBench.glb':kindValue==='chair'?'assets/Models/YardChair.glb':kindValue==='bed'?'assets/Models/YardBed.glb':kindValue==='wall'?walls[style]:kindValue==='ramp'?'assets/Models/YardRamp.glb':floors[style],visibleMeshesCollisionMask:ColliderLayer.CL_POINTER|ColliderLayer.CL_PHYSICS,invisibleMeshesCollisionMask:ColliderLayer.CL_POINTER|ColliderLayer.CL_PHYSICS})
  const buildId = `build-${MatchState.get(matchEntity).round}-${nextBuildId++}`
  BuildState.create(entity, { buildId, ownerId: address, kind: kindValue, hp: 150 })
  syncBattle(entity, [Transform.componentId, GltfContainer.componentId, BuildState.componentId])
  builds.set(buildId, entity)
  player.buildStock--
  player.materials-=cost
  const unlock=!player.researchLevel&&plan.yard&&kindValue==='platform'&&y===0
  if(unlock)player.researchLevel=1
  executeTask(()=>savePlayer(address))
  if(unlock){
    return sendResult(address,'build',true,'RESEARCH I • Workshop desk, MK II weapons and furniture unlocked')
  }
  sendResult(address, 'build', true, `${kindValue} deployed`)
}

function collectNearbyLoot(requester:string,id:string) {
  for (const [lootId, lootEntity] of loot) {
    if(lootId!==id)continue
    const lootState = LootState.getMutableOrNull(lootEntity)
    const lootTransform = Transform.getOrNull(lootEntity)
    if (!lootState?.active || !lootTransform) continue
    for (const [address, playerEntity] of players) {
      const player = PlayerState.getMutableOrNull(playerEntity)
      const position = getPlayerPosition(address)
      if (requester!==address||!player?.joined || !player.alive || !position || !withinPickupFloor(lootId,position,lootTransform.position)||(lootState.kind!=='petrol'&&crossesWall(position,lootTransform.position))|| Math.hypot(position.x-lootTransform.position.x, position.z-lootTransform.position.z) > 4.5) continue
      if(lootState.kind==='build-kit'){
        const match=MatchState.get(matchEntity)
        if(match.mode==='pvp'||match.phase!=='active'||missionAdvanceAt)return
        const key=missionKey(address),slot=lootId.split('-').pop()!
        const history=partsByPlayer.get(address)??{},claimed=history[key]??[]
        if(claimed.length>=6||claimed.includes(slot))return
        history[key]=[...claimed,slot]
        partsByPlayer.set(address,history)
        player.buildStock++
        player.lootCollected++
        syncParts(address)
        sendResult(address,'build',true,'Build material +1  •  '+player.missionParts+'/6  •  Stored '+player.buildStock)
        executeTask(()=>savePlayer(address))
        return // Other squad members can collect the same crate.
      }
      if(lootState.kind==='petrol'){
        if(player.petrol>=600)return
        player.petrol=Math.min(600,player.petrol+200)
      }else if(lootState.kind==='jetpack'){
        if(player.jetpack)return
        player.jetpack=true
        player.gas=Math.min(100,player.gas+60)
      }else if(lootState.kind==='gas'){
        if(player.gas>=100)return
        player.gas=Math.min(100,player.gas+lootState.amount)
      }else if (lootState.kind === 'life-credit') player.lifeCredits += lootState.amount
      else if (lootState.kind === 'materials' || lootState.kind === 'contaminated-material' || lootState.kind === 'electronic-component') player.materials += lootState.amount
      else if (lootState.kind === 'medkit') player.medkits += lootState.amount
      else if (lootState.kind === 'shield-cell') player.shieldCells += lootState.amount
      else if (lootState.kind === 'water') player.water += lootState.amount
      else if (lootState.kind === 'bomb') player.bombs += lootState.amount
      else if(!grantGunLoot(player,lootState.kind,lootState.amount))return
      if(lootState.kind.startsWith('gun-'))player.weaponsCollected++
      player.lootCollected += 1
      operationChanged(address)
      if(lootState.kind.startsWith('ammo-')) { player.weaponsCollected += 1; player.ammoRoundsCollected += Math.max(0, lootState.amount) }
      const gearKinds=['ammo-rifle','ammo-pistol','ammo-shotgun','medkit','shield-cell','water','bomb','materials']
      const gearIndex=gearKinds.indexOf(lootState.kind)
      if(gearIndex>=0) player.gearTypesMask = (player.gearTypesMask | (1<<gearIndex))
      if((player.lootCollected % 25)===0){player.legendaryLoot += 1; announce('legendary-loot',`LEGENDARY LOOT FOUND ${player.legendaryLoot}/5`,address)}
      lootState.active = false
      Transform.getMutable(lootEntity).position.y = -20
      const label = lootState.kind.startsWith('ammo-') ? lootState.kind.slice(5).toUpperCase()+' AMMO' : lootState.kind.replace('-', ' ')
      announce('loot', `Collected ${lootState.amount} ${label}`, address)
      loot.delete(lootId)
      if(lootState.kind==='gas'||lootState.kind==='jetpack')engine.removeEntity(lootEntity)
      executeTask(()=>savePlayer(address))
      break
    }
  }
}

// v109: persistent wall-following state. A blocked Mutant/King never takes a blind
// sideways step through a collider. It stops, turns, probes the chosen side on the next
// frame, and keeps following that wall until the direct route is clear again.
function ensureMutantProbes(owner:Entity,position:Vector3){
  let p=mutantProbes.get(owner);if(p)return p
  const make=()=>{const e=engine.addEntity();Transform.create(e,{position:Vector3.clone(position)});Raycast.create(e,{originOffset:Vector3.create(0,1.05,0),direction:{$case:'globalDirection',globalDirection:Vector3.Forward()},maxDistance:2.4,queryType:RaycastQueryType.RQT_HIT_FIRST,timestamp:Date.now()});return e}
  p={f:make(),l:make(),r:make()};mutantProbes.set(owner,p);return p
}
function probeBlocked(e:Entity,max:number){const h=RaycastResult.getOrNull(e)?.hits?.[0];return !!h&&h.length<=max}
// v127: IslandTerrain.glb is the authoritative enemy walking surface.
// Do not use generic downward raycasts here: they can hit roofs/upper GLB geometry and lift enemies into the air.
// The shared terrain profile matches the authored IslandTerrain/bridge root heights and only drops to water
// after a normal Mutant has actually left valid island/bridge ground during an acquired chase.
function groundedMutantY(owner:Entity,position:Vector3){
  return mutantFootY(position,BotState.getOrNull(owner)?.variant==='king-mutant')
}
function mutantPhysicsStep(entity:Entity,position:Vector3,direction:Vector3,step:number){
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
  const left=Vector3.normalize(Vector3.create(-flat.z,0,flat.x)),right=Vector3.scale(left,-1),max=Math.max(2.2,step+1.8),p=ensureMutantProbes(entity,position)
  const fb=probeBlocked(p.f,max),lb=probeBlocked(p.l,max),rb=probeBlocked(p.r,max),now=Date.now()
  const aim=(e:Entity,d:Vector3)=>{Transform.getMutable(e).position=Vector3.clone(position);const r=Raycast.getMutable(e);r.originOffset=Vector3.create(0,1.05,0);r.direction={$case:'globalDirection',globalDirection:d};r.maxDistance=max;r.timestamp=now}
  if(now>=(probeRefresh.get(entity)??0)){aim(p.f,flat);aim(p.l,left);aim(p.r,right);probeRefresh.set(entity,now+55+entity%17)}
  let avoid=mutantWallAvoid.get(entity)
  if(fb){if(!avoid||avoid.until<=now)avoid={side:lb&&!rb?-1:rb&&!lb?1:((entity%2)*2-1),until:now+1800};else avoid.until=now+700;mutantWallAvoid.set(entity,avoid)}
  if(avoid&&avoid.until>now){
    const sideDir=avoid.side>0?left:right,sideBlocked=avoid.side>0?lb:rb
    if(sideBlocked){const other=avoid.side>0?rb:lb;if(!other){avoid.side=-avoid.side;mutantWallAvoid.set(entity,avoid);return Vector3.add(position,Vector3.scale(avoid.side>0?left:right,Math.min(step,.10)))}return Vector3.clone(position)}
    if(!fb)avoid.until=Math.min(avoid.until,now+260)
    return Vector3.add(position,Vector3.scale(sideDir,Math.min(step,.10)))
  }
  mutantWallAvoid.delete(entity);if(fb)return Vector3.clone(position)
  return Vector3.add(position,Vector3.scale(flat,step))
}

function moveEnemy(entity:Entity, transform: ReturnType<typeof Transform.getMutable>, target: Vector3, speed: number, dt: number, airborne: boolean, offsetX = 0, offsetZ = 0, pursueOffLand = false) {
  const rawTarget={x:target.x+offsetX,z:target.z+offsetZ}
  const state=BotState.get(entity)
  // v107: normal Mutants use the same direct live-target pursuit principle as Drones.
  // Do not funnel them through scripted bridge endpoints: that caused groups to stack/freeze.
  // King Mutant keeps its territorial navigation because it must remain on its island.
  const nav=!airborne&&state.variant==='king-mutant'?mutantNavigationTarget(transform.position,rawTarget):rawTarget
  const desired = Vector3.create(nav.x, airborne ? target.y : transform.position.y, nav.z)
  const direction = Vector3.normalize(Vector3.subtract(desired, transform.position))
  const distance=Vector3.distance(desired,transform.position)
  if(distance<.01)return
  const step=Math.min(distance,speed*Math.min(dt,.1),.9)
  let next = Vector3.add(transform.position, Vector3.scale(direction, step))
  if(!airborne) {
    next=mutantPhysicsStep(entity,transform.position,direction,step)
  }
  if (!airborne && state.variant==='king-mutant') {
    // King Mutant is a territorial island guard: it may patrol/chase/shoot, but never leaves its spawn island.
    const home=MUTANT_ISLAND_GROUND.reduce((best,z)=>Math.hypot(state.homeX-z.x,state.homeZ-z.z)<Math.hypot(state.homeX-best.x,state.homeZ-best.z)?z:best,MUTANT_ISLAND_GROUND[0])
    const dx=(next.x-home.x)/home.rx,dz=(next.z-home.z)/home.rz
    // Use the expanded playable shoreline, keeping bosses off the bridges.
    const limit=1.55
    if(dx*dx+dz*dz>limit||isOnMutantBridge(next)||(!isOnMutantIslandGround(next)&&isOnMutantIslandGround(transform.position))){
      const homeDirection=Vector3.normalize(Vector3.create(state.homeX-transform.position.x,0,state.homeZ-transform.position.z))
      transform.rotation=Quaternion.lookRotation(Vector3.length(homeDirection)<.01?Vector3.Forward():homeDirection)
      return
    }
  }
  // Slide along the safe-zone edge without snapping to a projected point.
  if(protectedApproach(next))return
  if(isInsideOutpost(next)){
    const side=entity%2?1:-1
    const tangent=Vector3.create(-direction.z*side,0,direction.x*side)
    next=airborne?Vector3.add(transform.position,Vector3.scale(tangent,step)):mutantPhysicsStep(entity,transform.position,tangent,step)
    if(isInsideOutpost(next)||protectedApproach(next))return
  }
  if(airborne&&crossesWall(transform.position,next))return
  transform.position.x = Math.max(2, Math.min(GAME.arenaSize - 2, next.x))
  transform.position.z = Math.max(2, Math.min(GAME.arenaSize - 2, next.z))
  if (airborne) transform.position.y = Math.max(5, Math.min(13, next.y || 7))
  else transform.position.y = groundedMutantY(entity,transform.position)
  transform.rotation = Quaternion.lookRotation(Vector3.create(direction.x, 0, direction.z))
}

function scheduleBackup(bot: ReturnType<typeof BotState.getMutable>, now: number) {
  if ((bot.variant !== 'scout-drone' && bot.variant !== 'support-drone') || backupCalls.has(bot.botId)) return
  const difficulty = isDifficulty(MatchState.get(matchEntity).difficulty) ? MatchState.get(matchEntity).difficulty as Difficulty : 'normal'
  backupCalls.set(bot.botId, now + DIFFICULTY[difficulty].reinforcementDelay)
  bot.reinforcementLevel = Math.min(3, bot.reinforcementLevel + 1)
  announce('drone-alert', 'DRONE ALERT — CALLING REINFORCEMENTS...')
}

function processBackupCalls(now: number) {
  const difficulty = isDifficulty(MatchState.get(matchEntity).difficulty) ? MatchState.get(matchEntity).difficulty as Difficulty : 'normal'
  for (const [botId, due] of backupCalls) {
    if (now < due) continue
    backupCalls.delete(botId)
    const callerEntity = bots.get(botId), caller = callerEntity ? BotState.getOrNull(callerEntity) : undefined
    if (!caller?.active || reinforcementsSpawned >= DIFFICULTY[difficulty].reinforcementCap) continue
    spawnBot(nextEnemyId + 7, reinforcementsSpawned >= 2 ? 'support-drone' : 'attack-drone')
    reinforcementsSpawned += 1
    announce('drone-alert', `REINFORCEMENTS ARRIVED — escalation ${reinforcementsSpawned}`)
  }
}

function clearEnemy(entity:Entity){
  fallen.delete(entity)
  motion.remove(entity)
  const bot=BotState.getOrNull(entity)
  if(!bot)return
  const id=bot.botId
  const probes=mutantProbes.get(entity)
  if(probes)for(const ray of [probes.f,probes.l,probes.r])engine.removeEntity(ray)
  mutantProbes.delete(entity);probeRefresh.delete(entity);mutantWallAvoid.delete(entity)
  kingChargeReadyAt.delete(id);rushes.delete(entity);swings.delete(entity);followThrough.delete(entity)
  kingAnimationState.delete(id);kingAttackFlip.delete(id)
  const eye=enemyEyes.get(id)
  if(eye!==undefined)lastEyeStyle.delete(eye)
  enemyParts.delete(id);enemyEyes.delete(id);mutantWalkStates.delete(id);enemyEmoteCounters.delete(id)
  bots.delete(id)
  engine.removeEntityWithChildren(entity)
}
function removeFallen(now:number){
  for(const [entity,deadline] of fallen){
    if(now>=deadline){clearEnemy(entity);continue}
    const left=deadline-now
    const dead=BotState.getOrNull(entity)
    if(dead?.family==='mutant'&&left>=500){
      const pose=Transform.getMutableOrNull(entity)
      const age=(dead.variant==='king-mutant'?3800:3000)-left
      if(pose&&pose.scale.x>.002&&age<850){
        // Absorb the hit, twist off balance, then settle into the knockout clip.
        const phase=Math.min(1,age/790),side=entity%2?1:-1
        const yaw=2*Math.atan2(pose.rotation.y,pose.rotation.w)*180/Math.PI
        const kick=Math.sin(phase*Math.PI)*(1-phase)
        pose.rotation=Quaternion.fromEulerDegrees(-18*kick,yaw,side*14*kick)
        if(pose.position.y>groundedMutantY(entity,pose.position)+.02)
          pose.position.y=Math.max(groundedMutantY(entity,pose.position),pose.position.y-.25)
      }
    }
    if(left<500){
      const pose=Transform.getMutableOrNull(entity)
      if(pose&&pose.scale.x>.002){
        const base=BotState.getOrNull(entity)?.variant==='king-mutant'?10:1
        const u=left/500,s=base*u*u*(3-2*u)
        // Sink into the floor at the end of the knockout instead of popping out.
        pose.position.y=mutantSurfaceY(pose.position)-.75*(1-u)*(1-u)
        pose.scale=Vector3.create(s,s,s)
      }
    }
  }
}

function updateBots(dt: number) {
  beginCrowd()
  for(const [id,state,t] of inBattle(BotState,Transform)){
    if(state.active&&!state.airborne)reserveGround(id,t.position)
  }
  const now = Date.now()
  updateProjectiles(dt)
  processBackupCalls(now)
  // Resolve avatar transforms once per AI tick, then reuse them across bots.
  const attackers=new Map<string,number>()
  const targets = new Map<string, Vector3>()
  for (const [avatar, identity] of engine.getEntitiesWith(PlayerIdentityData)) {
    const address = normalizeAddress(identity.address)
    if (!players.has(address)) continue
    const position = Transform.getOrNull(avatar)?.position
    if (position && !isInsideOutpost(position)&&!protectedApproach(position)) targets.set(address, position)
  }
  for (const [entity, readonlyBot, readonlyTransform] of inBattle(BotState, Transform)) {
    if (!readonlyBot.active) continue
    const bot = BotState.getMutable(entity), transform = Transform.getMutable(entity)
    let targetId = '', targetPosition: Vector3 | undefined, targetDistance = Number.POSITIVE_INFINITY

    for (const [address, position] of targets) {
      const player = PlayerState.getOrNull(players.get(address)!)
      if (!player?.joined || !player.alive) continue
      const distance = Math.hypot(transform.position.x-position.x,transform.position.z-position.z)
      const noise = playerNoise.get(address)
      const heard = !!noise && noise.until > now && Vector3.distance(transform.position, Vector3.create(noise.x, transform.position.y, noise.z)) <= noise.radius
      const seen = distance <= bot.detection * (bot.family === 'mutant' ? 1.35 : 1)
      if ((seen || heard) && distance < targetDistance) { targetId = address; targetPosition = position; targetDistance = distance }
    }
    if(bot.variant==='king-mutant'&&motion.leap(entity,transform,!rushes.has(entity)&&now>=bot.attackReadyAt?targetPosition:undefined,now,
      ()=>playKingAnimation(entity,bot.botId,'Jump',true),
      to=>{
        bot.aiState='attack'
        bot.attackReadyAt=now+1000
        playKingAnimation(entity,bot.botId,'Attack 2',true)
        followThrough.set(entity,now+540)
        for(const [address,pos] of targets){
          const victim=PlayerState.getOrNull(players.get(address)!)
          if(victim?.joined&&victim.alive&&slamHits(to,pos))applyDamageToPlayer(address,bot.damage,bot.botId,'slam')
        }
        spawnImpactFx(to,false)
      },
      to=>{bot.aiState='slam';bot.lastKnownX=to.x;bot.lastKnownZ=to.z}
    ))continue
    if(bot.variant==='king-mutant'){
      transform.position.y=mutantFootY(transform.position,true)
      // The long tail of Get Hit sinks almost a metre. Leave it after the flinch.
      if(kingAnimationState.get(bot.botId)==='Get Hit'&&now>=bot.stateUntil)playKingAnimation(entity,bot.botId,'Idle')
    }
    // Hostiles never acquire another hostile as a target; only live players are valid targets.

    let formation=0
    if(targetPosition&&bot.family==='mutant'&&bot.variant!=='king-mutant'){
      formation=attackers.get(targetId)??0
      attackers.set(targetId,formation+1)
    }
    if (targetPosition) {
      if(bot.family==='mutant' && bot.variant!=='king-mutant' && mutantWalkStates.get(bot.botId)!==false){playMutantEmote(entity,bot.botId,'run');mutantWalkStates.set(bot.botId,false)}
      bot.targetId = targetId; bot.lastKnownX = targetPosition.x; bot.lastKnownZ = targetPosition.z; bot.lastSeenAt = now
      if (bot.aiState === 'patrol' || bot.aiState === 'return' || bot.aiState === 'search') { bot.aiState = 'alert'; bot.stateUntil = now + (bot.family === 'mutant' ? 120 : 260+entity%240); setEnemyEye(bot.botId, 'alert'); if (bot.family === 'drone' && players.has(targetId)) scheduleBackup(bot, now) }
    } else if (bot.targetId && now - bot.lastSeenAt < 9000) {
      if(bot.family==='mutant' && bot.variant!=='king-mutant' && mutantWalkStates.get(bot.botId)!==false){playMutantEmote(entity,bot.botId,'run');mutantWalkStates.set(bot.botId,false)}
      targetPosition = Vector3.create(bot.lastKnownX, transform.position.y, bot.lastKnownZ); targetDistance = Math.hypot(transform.position.x-targetPosition.x,transform.position.z-targetPosition.z); bot.aiState = 'search'
    } else {
      swings.delete(entity);rushes.delete(entity)
      bot.targetId = ''
      const phase=motion.angle(entity,now*.38)
      const patrolRadius=bot.variant==='king-mutant'?12:bot.airborne?10:16
      const patrolTarget = Vector3.create(bot.homeX + Math.sin(phase) * patrolRadius, bot.airborne ? 7 + Math.sin(phase * 1.7) * 2 : transform.position.y, bot.homeZ + Math.cos(phase) * patrolRadius)
      bot.aiState = Vector3.distance(transform.position, patrolTarget) < 2 ? 'idle' : 'patrol'; if(bot.family==='mutant' && bot.variant!=='king-mutant' && mutantWalkStates.get(bot.botId)!==true){playMutantEmote(entity,bot.botId,ZOMBIE_WALK_EMOTE);mutantWalkStates.set(bot.botId,true)} if(bot.variant==='king-mutant')playKingAnimation(entity,bot.botId,bot.aiState==='idle'?'Idle':'Walk'); setEnemyEye(bot.botId, bot.aiState)
      moveEnemy(entity, transform, patrolTarget, bot.speed * (bot.family === 'mutant' ? 0.58 : 0.35), dt, bot.airborne)
      continue
    }

    const recovery=followThrough.get(entity)
    if(recovery!==undefined){
      if(now<recovery){
        if(bot.variant!=='king-mutant'){
          const u=Math.max(0,Math.min(1,(recovery-now)/300))
          const yaw=Math.atan2(targetPosition.x-transform.position.x,targetPosition.z-transform.position.z)*180/Math.PI
          const swing=Math.sin(Math.PI*u)
          transform.rotation=Quaternion.fromEulerDegrees(12*swing,yaw+(entity%2?-1:1)*22*swing,0)
        }
        continue
      }
      followThrough.delete(entity)
      if(bot.variant==='king-mutant')playKingAnimation(entity,bot.botId,'Walk')
      else playMutantEmote(entity,bot.botId,'run')
    }
    const king=bot.variant==='king-mutant'
    const melee=!king&&!bot.airborne
    if(!targetId){
      // Investigating a last known position never authorizes a strike.
      swings.delete(entity)
      rushes.delete(entity)
      if(targetDistance>1)moveEnemy(entity,transform,targetPosition,bot.speed*.7,dt,bot.airborne)
      else bot.lastSeenAt=0
      continue
    }
    const timing=swingTiming(bot.variant)
    const range=king?12:melee?timing.reach:ENEMIES[bot.variant as EnemyVariant].range
    const clear=targetDistance<=range&&!crossesWall(transform.position,targetPosition)
    const swing=swings.get(entity)
    if(swing){
      if(now<swing.at){
        // Pull the striking shoulder back, then commit to the locked direction.
        const progress=1-(swing.at-now)/timing.windup
        const side=entity%2?1:-1
        const yaw=Math.atan2(swing.aim.x-transform.position.x,swing.aim.z-transform.position.z)*180/Math.PI
        const turn=(bot.variant==='berserker-mutant'?23:13)*Math.sin(Math.PI*progress)
        if(progress>.55&&targetDistance>1.55)moveEnemy(entity,transform,swing.aim,bot.variant==='stalker-mutant'?4.2:2.8,dt,false)
        transform.rotation=Quaternion.fromEulerDegrees(7*Math.sin(progress*Math.PI),yaw+side*turn,-side*turn*.22)
        continue
      }
      swings.delete(entity)
      if(swing.target===targetId&&now-swing.at<250&&clear&&inStrikeArc(transform.position,swing.aim,targetPosition,range))
        applyDamageToPlayer(targetId,Math.max(1,Math.round(bot.damage*.45)),bot.botId)
      followThrough.set(entity,now+Math.min(320,timing.recovery*.45))
      continue
    }
    if(bot.aiState==='alert'&&bot.stateUntil>now)continue
    const aligned=king&&alignedForCharge(transform.position,transform.rotation,targetPosition)
    if(king){
      const rush=rushes.get(entity)
      if(rush){
        faceGroundEnemyToPlayer(transform,rush.aim)
        if(now<rush.start)continue
        const left=Math.hypot(transform.position.x-rush.aim.x,transform.position.z-rush.aim.z)
        if(left>.45&&now<rush.start+850&&rush.target===targetId){
          playKingAnimation(entity,bot.botId,'Walk')
          moveEnemy(entity,transform,rush.aim,17,dt,false)
          if(!inStrikeArc(transform.position,rush.aim,targetPosition,2.25)||crossesWall(transform.position,targetPosition))continue
          applyDamageToPlayer(targetId,Math.round(bot.damage*1.3),bot.botId,'charge')
          playKingAnimation(entity,bot.botId,'Attack 2',true)
        }
        rushes.delete(entity)
        bot.attackReadyAt=now+750
        continue
      }
      if(clear&&targetDistance>3&&targetDistance<=10&&aligned&&now>=bot.attackReadyAt&&now>=(kingChargeReadyAt.get(bot.botId)??0)){
        rushes.set(entity,{aim:Vector3.clone(targetPosition),start:now+550,target:targetId})
        kingChargeReadyAt.set(bot.botId,now+6200)
        bot.aiState='alert'
        playKingAnimation(entity,bot.botId,'Roar',true)
        continue
      }
    }
    if(clear&&(!melee||Math.abs(targetPosition.y-transform.position.y)<2.4)){
      bot.aiState='attack'
      setEnemyEye(bot.botId,'attack',bot.hp<bot.maxHp*.3)
      if(melee){
        faceGroundEnemyToPlayer(transform,targetPosition)
        if(now>=bot.attackReadyAt){
          swings.set(entity,{target:targetId,aim:Vector3.clone(targetPosition),at:now+timing.windup})
          bot.attackReadyAt=now+timing.windup+timing.recovery
          playMutantEmote(entity,bot.botId,MUTANT_AVATARS[bot.variant as keyof typeof MUTANT_AVATARS].attackEmote)
        }else if(targetDistance>1.4){
          moveEnemy(entity,transform,targetPosition,bot.speed*.48,dt,false)
        }
        continue
      }
      if(king){
        if(targetDistance>2.5)moveEnemy(entity,transform,targetPosition,bot.speed*.75,dt,false)
      }else{
        const goal=droneGoal(entity,bot.variant,transform.position,targetPosition,range,now)
        moveEnemy(entity,transform,goal,bot.speed*.52,dt,true)
      }
      faceGroundEnemyToPlayer(transform,targetPosition)
      if(now>=bot.attackReadyAt&&!crossesWall(transform.position,targetPosition)){
        if(king){
          const flip=!kingAttackFlip.get(bot.botId)
          kingAttackFlip.set(bot.botId,flip)
          playKingAnimation(entity,bot.botId,flip?'Attack 1':'Attack 2',true)
          followThrough.set(entity,now+620)
        }
        if(!king){
          if(now<(nextDroneVolley.get(targetId)??0))continue
          nextDroneVolley.set(targetId,now+300)
        }
        bot.attackReadyAt=now+(king?1350:droneInterval(bot.variant,entity))
        const origin=Vector3.create(transform.position.x,transform.position.y+(king?1.5:-.2),transform.position.z)
        createEnemyProjectile(origin,targetId,king?ENEMIES['attack-drone'].damage:bot.damage,king,bot.botId)
      }
    }else{
      bot.aiState='chase'
      setEnemyEye(bot.botId,'chase')
      if(king)playKingAnimation(entity,bot.botId,'Walk')
      const offset=melee&&!isOnMutantBridge(transform.position)
        ?pursuitOffset(entity,bot.variant,transform.position,targetPosition,motion.angle(entity,now),formation):{x:0,z:0}
      const goal=bot.airborne?Vector3.create(targetPosition.x,7+entity%4,targetPosition.z):targetPosition
      const sprint=bot.variant==='berserker-mutant'&&targetDistance<9?1.45:1
      moveEnemy(entity,transform,goal,bot.speed*sprint,dt,bot.airborne,offset.x,offset.z)
      faceGroundEnemyToPlayer(transform,targetPosition)
    }
  }
  for (const [address, noise] of playerNoise) if (noise.until <= now) playerNoise.delete(address)
}

function escalateMissionThreat(triggerAddress: string) {
  const match = MatchState.getMutable(matchEntity)
  match.threatLevel += 1
  const enemyMode = match.mode === 'solo-bots' || match.mode === 'coop-bots' || match.mode === 'pvp-bots'
  if (!enemyMode || match.phase !== 'active') return announce('threat-rise', `THREAT LEVEL ${match.threatLevel} — hostile activity increased`)
  const remaining = Math.max(0, GAME.maxEnemies - activeEnemyCount())
  const waveSize = Math.min(remaining, GAME.missionWaveBase + Math.min(4, Math.floor((match.threatLevel - 1) / 2)))
  const wave: EnemyVariant[] = ['standard-mutant', 'attack-drone', 'stalker-mutant', 'scout-drone', 'infected-mutant', 'support-drone']
  for (let index=0; index<waveSize; index+=1) spawnBot(nextEnemyId + index + match.threatLevel * 5, wave[index % wave.length])
  announce('threat-rise', `MISSION COMPLETE — THREAT LEVEL ${match.threatLevel}. ${waveSize} new hostiles entered the island.`)
  sendResult(triggerAddress, 'threat', true, `Threat level increased to ${match.threatLevel}`)
}

function applyStormDamage() {
  const match = MatchState.get(matchEntity)
  const center = Vector3.create(GAME.centerX, 0, GAME.centerZ)
  for (const [address, playerEntity] of players) {
    const player = PlayerState.getOrNull(playerEntity)
    const position = getPlayerPosition(address)
    if (player?.joined && player.alive && position && !isInsideOutpost(position) && Vector3.distance(position, center) > match.zoneRadius) {
      applyDamageToPlayer(address, 5, 'storm')
    }
  }
  for (const [entity, bot, transform] of inBattle(BotState, Transform)) {
    if (bot.active && Vector3.distance(transform.position, center) > match.zoneRadius) applyDamageToBot(entity, 5, 'storm')
  }
}

const sceneSessions=new Map<string,string>()
function handleSceneSession(address:string,session:string){
  const previous=sceneSessions.get(address)
  sceneSessions.set(address,session)
  const state=MatchState.getMutable(matchEntity)
  if(!previous||previous===session||state.phase!=='active'||state.mode==='pvp'||joinedPlayerCount()!==1)return
  // Reloading the client is different from a heartbeat retry in the same scene.
  state.round++
  beginRound(state.mode==='coop-bots'?'coop-bots':'solo-bots',clientProgress.get(address)?.deploymentWave??1)
}
function deployBrief(address:string,index:number){
  const campaign=clientProgress.get(address),state=MatchState.getMutable(matchEntity)
  if(!campaign||!isMissionUnlocked(index,campaign.completedGeneratedMissions)||state.mode==='pvp'||state.phase!=='active'||missionAdvanceAt)return false
  if(joinedPlayerCount()>1)return false
  if(campaign.missionAcceptedIndex!==index){
    campaign.missionMemoryFound=campaign.missionDataRamFound=0
  }
  campaign.missionAcceptedIndex=index
  campaign.deploymentWave=index%GAME.totalMissions+1
  activeGeneratedMissionByPlayer.set(address,index)
  state.round++
  beginRound(state.mode==='coop-bots'?'coop-bots':'solo-bots',campaign.deploymentWave)
  sendProgress(address,campaign)
  return true
}
function restartDeployment(address:string, choice:string){
  const entity=players.get(address)
  const player=entity===undefined?undefined:PlayerState.getMutableOrNull(entity)
  if(!player?.joined||player.alive||!['continue','rejoin','outpost'].includes(choice))
    return sendResult(address,'respawn',false,'Respawn is unavailable')
  const state=MatchState.getMutable(matchEntity)
  const fresh=choice==='rejoin'&&state.mode!=='pvp'
  if(fresh&&alivePlayerCount()>0)
    return sendResult(address,'respawn',false,'Teammates are still fighting. Choose Continue Mission to rejoin them.')
  resetPlayerForRespawn(player,choice!=='outpost')
  if(choice!=='outpost'&&state.mode!=='pvp'&&(fresh||state.phase!=='active')){
    state.round++
    beginRound(state.mode==='coop-bots'?'coop-bots':'solo-bots',Math.max(1,state.threatLevel))
  }
  sendResult(address,'respawn',true,choice)
}

function serverSystem(dt: number) {
  removeFallen(Date.now())
  const now = Date.now()
  // Keep the heartbeat running even when every player is awaiting respawn.
  heartbeatTick += dt
  if (heartbeatTick >= 2) {
    heartbeatTick = 0
    MatchState.getMutable(matchEntity).heartbeat = now
    const locs=Object.values(LOCATIONS)
    for(const [address,entity] of players){const ps=PlayerState.getMutableOrNull(entity),pos=getPlayerPosition(address);if(!ps||!pos)continue;for(let i=0;i<locs.length;i++){const l=locs[i];if(Math.hypot(pos.x-l.x,pos.z-l.z)<=14)ps.locationsDiscovered|=(1<<i)}}
  }

  const state = MatchState.getMutable(matchEntity)
  if(state.mode!=='pvp'&&state.phase!=='lobby'){
    if(!joinedPlayerCount()){
      removeDynamicEntities()
      missionAdvanceAt=0
      state.phase='lobby'
      state.round++
      state.startsAt=state.endsAt=state.alivePlayers=0
      state.announcement='Ready for deployment'
      return
    }
    // Keep survivors, drops and enemies intact until someone chooses a respawn.
    if(state.phase==='active'&&!alivePlayerCount())return
  }
  advanceRounds(dt)
  updateBombs(dt)
  if (state.phase === 'countdown' && now >= state.startsAt) beginRound(isGameMode(state.mode) ? state.mode : 'solo-bots',Math.max(1,state.threatLevel))
  if (state.phase === 'active') {
    const elapsed = Math.max(0, (now - state.startsAt) / 1000)
    const progress = Math.min(1, elapsed / GAME.matchSeconds)
    state.zoneRadius = GAME.initialZoneRadius + (GAME.finalZoneRadius - GAME.initialZoneRadius) * progress
    state.alivePlayers = aliveCombatantCount()
    if (state.mode !== 'pvp' && activeEnemyCount() === 0) {
      const mission = Math.max(1, state.threatLevel)
      if (!missionAdvanceAt) {
        state.announcement = `MISSION ${mission} COMPLETE`
        announce('mission-complete', state.announcement)
        for (const [address, playerEntity] of players) {
          const player=PlayerState.getMutableOrNull(playerEntity)
          if(!player?.joined) continue
          player.missionsCompleted+=1
          if(state.mode==='solo-bots') player.soloMissions+=1
          if(state.mode==='coop-bots') player.coopMissions+=1
          player.cleanSweeps+=1
          const accepted=activeGeneratedMissionByPlayer.get(address)??-1
          const index=accepted>=0?accepted:mission-1
          const missionDef=missionForIndex(index)
          const campaign=clientProgress.get(address)
          if(campaign&&missionDef){
            const next=(index+1)%GENERATED_MISSIONS.length
            if(isMissionUnlocked(index,campaign.completedGeneratedMissions)){
              if(!campaign.completedGeneratedMissions.includes(missionDef.id))campaign.completedGeneratedMissions.push(missionDef.id)
              campaign.missionAcceptedIndex=next
              campaign.deploymentWave=next%GAME.totalMissions+1
              campaign.missionMemoryFound=campaign.missionDataRamFound=0
            }
            activeGeneratedMissionByPlayer.set(address,next)
            sendProgress(address,campaign)
          }
          if(missionDef){player.missionTypesMask |= completedMissionMask(missionDef); player.badgePlacesMask |= completedPlaceMask(missionDef)}
          if(mission===1) player.outpostDefenses+=1
          if(mission===7) player.suppliesDelivered+=10
          if(player.missionDamageTaken===0) player.noHitMissions+=1
          if(missionIsFast(player.missionStartedAt,now)) player.speedRuns+=1
          if(isInGameNight(state.startsAt,now)) player.nightMissions+=1
          player.missionDamageTaken=0; player.missionStartedAt=now
          operationChanged(address)
          void savePlayer(address)
        }
        missionAdvanceAt = now + 4500
      } else if (now >= missionAdvanceAt) {
        missionAdvanceAt = 0
        if (mission >= GAME.totalMissions) { finishRound(); return }
        state.threatLevel = mission + 1
        for(const [,entity] of players){const pl=PlayerState.getMutableOrNull(entity);if(pl?.joined)pl.missionStartedAt=now}
        for(const address of players.keys())syncParts(address)
        // Replenish spent fuel and packs for late squad arrivals on the next wave.
        for(let index=0;index<WORLD_LOOT_SPAWNS.length;index++){
          if(index%40!==6&&index%20!==8)continue
          const spawn=WORLD_LOOT_SPAWNS[index]
          if(BRIDGE_LOOT_SPAWNS.slice(0,4).includes(spawn))continue
          if(!loot.has('loot-'+state.round+'-'+index))spawnLoot(index)
        }
        spawnMissionEnemies(state.threatLevel)
      }
    }
    const competitiveFinished = state.mode === 'pvp' && elapsed > 20 && state.alivePlayers <= 1
    if ((state.mode === 'pvp' && now >= state.endsAt) || competitiveFinished) finishRound()
  } else if (state.phase === 'results' && now >= state.endsAt) {
    removeDynamicEntities()
    state.phase = 'lobby'
    state.round += 1
    state.startsAt = 0
    state.endsAt = 0
    state.zoneRadius = GAME.initialZoneRadius
    state.alivePlayers = joinedPlayerCount()
    state.winner = ''
    state.threatLevel = 0
    state.announcement = 'Choose a mode for the next deployment'
    if(state.mode!=='pvp'&&joinedPlayerCount()){
      startCountdown(state.mode==='coop-bots'?'coop-bots':'solo-bots',isDifficulty(state.difficulty)?state.difficulty:'normal')
    }
  }

  if(state.phase==='active'){
    botTick+=dt
    if(botTick>=1/30){
      updateBots(Math.min(botTick,.1))
      botTick=0
    }
  }else botTick=0
  worldTick += dt
  if (state.phase === 'active' && worldTick >= 1) {
    // v63: storm no longer damages the player; only hostile attacks/contact reduce health.
    // applyStormDamage()
    for (const [address, entity] of players) {
      const player = PlayerState.getMutableOrNull(entity)
      const position = getPlayerPosition(address)
      if (!player?.joined || !position) continue
      const previous = lastSurvivalPositions.get(address)
      const travelled = previous ? Vector3.distance(previous, position) : 0
      player.stamina = travelled > 4 ? Math.max(0, player.stamina - 4) : Math.min(100, player.stamina + 11)
      if (travelled > 1.8) playerNoise.set(address, { x: position.x, z: position.z, radius: travelled > 4 ? 34 : 14, until: now + 1200 })
      lastSurvivalPositions.set(address, Vector3.clone(position))
    }
    worldTick = 0
  }
  survivalTick += dt
  if (state.phase === 'active' && survivalTick >= 20) {
    survivalTick = 0
    for (const [address, entity] of players) {
      const player = PlayerState.getMutableOrNull(entity)
      if (!player?.joined || !player.alive) continue
      player.stamina = Math.min(100, player.stamina + 8)
      // v63: hunger/thirst remain informational; health only falls from direct hostile contact/projectiles.
    }
  }
}

type Squad = { leader: string; members: string[]; capacity: number; operation: string; progress: number }
const squads = new Map<string, Squad>()
const invitations = new Map<string, { leader: string; expires: number }>()
function playerName(address: string) {
  const entity = players.get(address)
  return (entity && PlayerState.getOrNull(entity)?.displayName) || `Runner ${address.slice(2, 6)}`
}
function squadSummary(id: string, squad: Squad) {
  return { id, name: `${playerName(squad.leader)}'s Squad`, leader: squad.leader,
    leaderName: playerName(squad.leader), members: squad.members,
    memberNames: squad.members.map(playerName), capacity: squad.capacity, operation: squad.operation, progress: squad.progress }
}
function broadcastSquad(id: string) {
  const squad = squads.get(id)
  if (squad) void room.send('squadStatus', {payload: JSON.stringify(squadSummary(id, squad))}, {to: squad.members})
}
function refreshSquadDirectory() {
  const available = [...squads].filter(([,s]) => s.members.length < s.capacity).map(([id,s]) => ({id, name: `${playerName(s.leader)}'s Squad`, count:s.members.length,capacity:s.capacity}))
  const playersAvailable = [...players.keys()].filter(a => PlayerState.getOrNull(players.get(a)!)?.joined).map(a=>({id:a,name:playerName(a)}))
  void room.send('squadDirectory', {payload:JSON.stringify({squads:available,players:playersAvailable})})
}

// v90: authoritative operation progress and claim-once rank rewards.
const OP_DEFS = [
 {id:'d-mutant',type:'daily',name:'MUTANT EXTERMINATION',metric:'mutantKills',goal:10,rp:20},
 {id:'d-drone',type:'daily',name:'DRONE HUNTER',metric:'droneKills',goal:5,rp:15},
 {id:'d-supply',type:'daily',name:'SUPPLY RECOVERY',metric:'lootCollected',goal:3,rp:25},
 {id:'w-king',type:'weekly',name:'KING MUTANT HUNT',metric:'kingKills',goal:3,rp:100},
 {id:'w-combat',type:'weekly',name:'COMBAT VETERAN',metric:'kills',goal:100,rp:80},
 {id:'w-squad',type:'weekly',name:'SQUAD ASSAULT',metric:'squadCompleted',goal:5,rp:60},
 {id:'w-supply',type:'weekly',name:'SUPPLY RECOVERY',metric:'lootCollected',goal:15,rp:75},
 {id:'w-survivor',type:'weekly',name:'SURVIVOR',metric:'missionsCompleted',goal:10,rp:50}
] as const
const RANKS=[['RECRUIT',0],['PRIVATE',2700],['CORPORAL',6000],['SERGEANT',12000],['LIEUTENANT',22000],['CAPTAIN',36000],['MAJOR',55000],['COLONEL',80000],['GENERAL',110000],['EXODUS COMMANDER',150000]] as const
type OpsRecord={rp:number,periods:Record<string,{baseline:Record<string,number>,claimed:string[]}>,kingKills:number,squadCompleted:number}
const opsRecords=new Map<string,OpsRecord>()
function periodKey(type:string,now=Date.now()) {const d=new Date(now);if(type==='daily')return 'd-'+d.toISOString().slice(0,10);const day=(d.getUTCDay()+6)%7;return 'w-'+new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth(),d.getUTCDate()-day)).toISOString().slice(0,10)}
function metrics(address:string):Record<string,number>{const e=players.get(address),p=e?PlayerState.getOrNull(e):undefined,r=opsRecords.get(address);return {mutantKills:p?.mutantKills??0,droneKills:p?.droneKills??0,lootCollected:p?.lootCollected??0,kills:p?.kills??0,missionsCompleted:p?.missionsCompleted??0,kingKills:r?.kingKills??0,squadCompleted:r?.squadCompleted??0}}
function getPeriod(address:string,type:string){const rec=opsRecords.get(address)!;const key=periodKey(type);if(!rec.periods[key])rec.periods[key]={baseline:metrics(address),claimed:[]};for(const old of Object.keys(rec.periods))if(old!==periodKey('daily')&&old!==periodKey('weekly'))delete rec.periods[old];return rec.periods[key]}
function rankIndex(rp:number){let i=0;for(let n=0;n<RANKS.length;n++)if(rp>=RANKS[n][1])i=n;return i}
function operationProgress(address:string,def:typeof OP_DEFS[number]){const period=getPeriod(address,def.type),current=metrics(address);return Math.min(def.goal,Math.max(0,(current[def.metric]??0)-(period.baseline[def.metric]??0)))}
function sendOperations(address:string){const rec=opsRecords.get(address);if(!rec)return;const d=getPeriod(address,'daily'),w=getPeriod(address,'weekly');const ops=OP_DEFS.map(o=>({...o,progress:operationProgress(address,o),claimed:getPeriod(address,o.type).claimed.includes(o.id)}));const bonus=[{id:'d-bonus',type:'daily',name:'DAILY COMPLETION BONUS',goal:3,rp:50,progress:OP_DEFS.filter(o=>o.type==='daily'&&getPeriod(address,'daily').claimed.includes(o.id)).length,claimed:d.claimed.includes('d-bonus')},{id:'w-bonus',type:'weekly',name:'WEEKLY COMPLETION BONUS',goal:5,rp:200,progress:OP_DEFS.filter(o=>o.type==='weekly'&&getPeriod(address,'weekly').claimed.includes(o.id)).length,claimed:w.claimed.includes('w-bonus')}];const p=players.get(address);const st=p?PlayerState.getOrNull(p):undefined;void room.send('operationsState',{payload:JSON.stringify({rp:rec.rp,rank:rankIndex(rec.rp),ranks:RANKS,ops:[...ops,...bonus],dailyKey:periodKey('daily'),weeklyKey:periodKey('weekly'),stats:{kills:st?.kills??0,missions:st?.missionsCompleted??0,mutants:st?.mutantKills??0,drones:st?.droneKills??0}})},{to:[address]})}
async function saveOperations(address:string){await savePlayer(address)}
function operationChanged(address:string){if(!opsRecords.has(address))return;sendOperations(address)}
export function setupServer() {
  const carHits=new Map<Entity,number>()
  setupTaxiServer(address=>executeTask(()=>savePlayer(address)),(id,damage,address,start)=>{
   selectPlayer(address)
   const car=city[id],now=Date.now()
   if(isInsideOutpost(car))return
   for(const [enemy,bot,t] of inBattle(BotState,Transform)){
    if(!bot.active||isInsideOutpost(t.position)||!crossedByCar(start,car,car.y,t.position)||(carHits.get(enemy)??0)>now)continue
    carHits.set(enemy,now+900)
    applyDamageToBot(enemy,runOverDamage(damage,bot),address)
   }
  },(index,damage,address)=>{selectPlayer(address);damageMetro(index,damage)})
  console.log('[SERVER] Project Exodus server booting')
  protectAuthoritativeState()
  battles.set('main',primary)
  createMatchState()
  primary.matchEntity=matchEntity
  const onDeployment:typeof room.onMessage=(event,handler)=>room.onMessage(event,(data,ctx)=>{
    if(!ctx?.from)return
    selectPlayer(normalizeAddress(ctx.from))
    handler(data,ctx)
  })
  onDeployment('sessionRequest',(data,ctx)=>{if(ctx)chooseSession(normalizeAddress(ctx.from),data)})

  onDeployment('prestigeEquip', (data, context) => {
    if (!context?.from) return
    const address = normalizeAddress(context.from)
    const gear=cosmetics.get(address)
    if(!gear)return
    if(data.slot==='drone'||data.slot==='hologram'){
      const limits=data.slot==='drone'?[12000,36000,110000,150000]:[2700,55000,150000]
      if(data.tier< -1||data.tier>=limits.length||(data.tier>=0&&(opsRecords.get(address)?.rp??0)<limits[data.tier]))return
      gear[data.slot]=data.tier
      executeTask(()=>savePlayer(address))
      return
    }
    if(data.slot!=='aura')return
    const tier = Number(data?.tier)
    if (!Number.isInteger(tier) || tier < -1 || tier >= AURA_RP_REQUIREMENTS.length) return
    const earned = opsRecords.get(address)?.rp ?? 0
    if (tier >= 0 && earned < AURA_RP_REQUIREMENTS[tier]) return
    serverAuraTier.set(address, tier)
    executeTask(()=>savePlayer(address))
  })
  onDeployment('joinMatch', (data, context) => {
    if (!context) return
    const address = normalizeAddress(context.from)
    if (!isGameMode(data.mode)) return sendResult(address, 'join', false, 'Invalid match mode')
    if (!isDifficulty(data.difficulty)) return sendResult(address, 'join', false, 'Invalid solo difficulty')
    const mode = data.mode
    const difficulty = data.difficulty
    if (!players.has(address) && joinedPlayerCount() >= GAME.maxPlayers) return sendResult(address, 'join', false, 'Arena is full')
    executeTask(async () => {
      if(loading.has(address))return
      selectPlayer(address)
      const previous=allPlayers.get(address)
      if(previous&&PlayerState.getOrNull(previous)?.joined){
        sendProgress(address,clientProgress.get(address)!)
        sendOperations(address)
        syncGear(address)
        const returning=PlayerState.getMutable(previous)
        if(!returning.alive&&MatchState.get(matchEntity).mode!=='pvp')resetPlayerForRespawn(returning,true)
        syncParts(address)
      handleSceneSession(address,data.sceneSession)
        if(!waiting.has(address))startCountdown(mode,difficulty,clientProgress.get(address)?.deploymentWave)
      directory(address)
        return sendResult(address,'join',true,'Already connected')
      }
      loading.add(address)
      cancelled.delete(address)
      try{
       if(previous)await savePlayer(address)
       await loadPlayer(address,data.displayName.slice(0,32),mode)
       selectPlayer(address)
      }catch(error){
       if(cancelled.has(address))return
       if(error instanceof Error && error.message==='Missing server identity')return // Client retries as the avatar syncs.
       const reason=error instanceof Error?error.message:''
       const detail=reason==='Missing room credential'?'Server save key missing. Contact the scene owner.':
         reason==='Realm unavailable'?'Waiting for world information. Press Enter Exodus to retry.':
         previewRoom?'Preview could not start. Press Enter Exodus to retry.':
         'Cloud save unavailable. Progress protected. Press Enter Exodus to retry.'
       sendResult(address,'join',false,detail)
       return
      }finally{loading.delete(address)}
      sendOperations(address)
      syncGear(address)
      syncJoinedMission(address)
      handleSceneSession(address,data.sceneSession)
      void savePlayer(address)
      sendProgress(address, clientProgress.get(address) ?? sanitizeProgress({}))
      sendResult(address,'join',true,previewRoom?'Local preview. Progress is temporary.':guests.has(address)?'Guest session. Progress is temporary.':'Cloud progress restored.')
      announce('joined', `${data.displayName || 'A runner'} entered the lobby`)
      if(!waiting.has(address))startCountdown(mode,difficulty,clientProgress.get(address)?.deploymentWave)
      directory(address)
    })
  })

  onDeployment('saveProgress', (data, context) => {
    if (!context) return
    const address = normalizeAddress(context.from)
    try {
      if(data.payload.length>4096)return
      const parsed=JSON.parse(data.payload)
      const current=clientProgress.get(address),entity=players.get(address)
      if(!current||!entity||!PlayerState.getOrNull(entity)?.joined||parsed.owner!==address)return
      const requested=sanitizeProgress(parsed)
      // Only requestMission can change the deployment. Ignore stale client snapshots.
      const brief=missionForIndex(activeGeneratedMissionByPlayer.get(address)??current.missionAcceptedIndex)
      const [mx,mz,rx,rz]=archiveSites[brief?.place??'outpost']
      const pos=getPlayerPosition(address)
      const near=(x:number,z:number)=>PlayerState.get(entity).alive&&!!pos&&Math.abs(pos.y-1.25)<4&&Math.hypot(pos.x-x,pos.z-z)<=3.5
      const memory=Array.from({length:10},(_,i)=>i+1).find(n=>!current.collectedMemoryIds.includes(n)&&current.completedGeneratedMissions.length>=(n-1)*5)
      const ram=Array.from({length:14},(_,i)=>i+1).find(n=>!current.collectedDataRamIds.includes(n))
      if(memory&&requested.collectedMemoryIds.includes(memory)&&!current.missionMemoryFound&&near(mx,mz)){
        current.collectedMemoryIds.push(memory);current.missionMemoryFound=1
      }
      if(ram&&requested.collectedDataRamIds.includes(ram)&&!current.missionDataRamFound&&near(rx,rz)){
        current.collectedDataRamIds.push(ram);current.missionDataRamFound=1
      }
      sendProgress(address,current)
      executeTask(() => savePlayer(address))
    } catch {
      console.error(`[SERVER] Invalid progress payload from ${address}`)
    }
  })

  onDeployment('leaveMatch', (_data, context) => {
    if (!context) return
    const address = normalizeAddress(context.from)
    const entity = players.get(address)
    const state = entity ? PlayerState.getMutableOrNull(entity) : undefined
    if (state) state.joined = false
    executeTask(() => savePlayer(address))
  })

  onDeployment('fireWeapon', (data, context) => {
    if (!context) return
    handleFire(normalizeAddress(context.from), data.directionX, data.directionY, data.directionZ,data.sequence)
  })

  onDeployment('throwBomb', (data, context) => {
    if (!context) return
    handleThrowBomb(normalizeAddress(context.from), data.directionX, data.directionY, data.directionZ)
  })

  onDeployment('boost',(data,context)=>{if(context)jetBoost(normalizeAddress(context.from),data.request)})
  onDeployment('buildStructure', (data, context) => {
    if (!context) return
    handleBuild(normalizeAddress(context.from), data.kind, data.x, data.y, data.z, data.yaw,data.style)
  })

  onDeployment('selectWeapon', (data, context) => {
    if (!context) return
    const address = normalizeAddress(context.from)
    const entity = players.get(address)
    const player = entity ? PlayerState.getMutableOrNull(entity) : undefined
    if (!player || !isWeaponId(data.weapon)) return sendResult(address, 'weapon', false, 'Weapon is unavailable')
    if(player.equippedWeapon!==data.weapon)clearDry(address)
    player.equippedWeapon = data.weapon
    sendResult(address, 'weapon', true, gunStats(player).name)
  })

  onDeployment('reloadWeapon', (data, context) => {
    if (!context) return
    const address = normalizeAddress(context.from)
    reloadPlayerWeapon(address, data.weapon)
  })

  onDeployment('collectLoot', (_data, context) => {
    if (context) collectNearbyLoot(normalizeAddress(context.from),_data.lootId)
  })

  onDeployment('useItem', (data, context) => {
    if (!context) return
    const address = normalizeAddress(context.from)
    const entity = players.get(address)
    const player = entity ? PlayerState.getMutableOrNull(entity) : undefined
    if (!player?.alive || !isInventoryItem(data.item)) return sendResult(address, 'item', false, 'Item is unavailable')
    if (data.item === 'life-credit') {
      if (player.lifeCredits <= 0) return sendResult(address, 'item', false, 'No Life Credits')
      if (player.hp >= 100) return sendResult(address, 'item', false, 'Health is already full')
      player.lifeCredits -= 1
      player.hp = 100
      executeTask(() => savePlayer(address))
      return sendResult(address, 'item', true, 'Life Credit restored full health')
    }
    if (data.item === 'medkit') {
      if (player.medkits <= 0) return sendResult(address, 'item', false, 'No medkits')
      if (player.hp >= 100) return sendResult(address, 'item', false, 'Health is already full')
      player.medkits -= 1
      const beforeHp=player.hp; player.hp = Math.min(100, player.hp + 40); player.healingDone += player.hp-beforeHp; player.medkitsUsed += 1; player.badgeGearUsedMask |= BADGE_GEAR.medkit
      return sendResult(address, 'item', true, 'Medkit restored 40 health')
    }
    if (data.item === 'water') {
      if (player.water <= 0) return sendResult(address, 'item', false, 'No water')
      if (player.stamina >= 100) return sendResult(address, 'item', false, 'Stamina is already full')
      player.water -= 1
      player.stamina = Math.min(100, player.stamina + 45); player.watersUsed += 1; player.badgeGearUsedMask |= BADGE_GEAR.water
      return sendResult(address, 'item', true, 'Water restored stamina for faster running')
    }
    if (player.shieldCells <= 0) return sendResult(address, 'item', false, 'No shield cells')
    if (player.shield >= 100) return sendResult(address, 'item', false, 'Shield is already full')
    player.shieldCells -= 1
    player.shield = Math.min(100, player.shield + 30)
    sendResult(address, 'item', true, 'Shield cell restored 30 shield')
  })

  // v84: Server-owned squads; independent from existing mission and badge progression.
  onDeployment('operationsRequest',(data,context)=>{
    if(!context)return;const address=normalizeAddress(context.from);const rec=opsRecords.get(address);if(!rec)return;
    const playerEntity=players.get(address)
    if(!playerEntity||!PlayerState.getOrNull(playerEntity)?.joined)return
    if(data.action==='board'){
      if(Date.now()-(boardAt.get(address)??0)<1500)return
      boardAt.set(address,Date.now())
      executeTask(async()=>{
        let board:any=null
        if(!previewRoom)try{await savePlayer(address);board=await leaderboard(address)}catch{}
        void room.send('globalBoard',{payload:JSON.stringify({owner:address,board})},{to:[address]})
      })
      return
    }
    if(data.action==='refresh'){sendOperations(address);return}
    if(data.action==='claimAll'){
      let total=0;const oldRank=rankIndex(rec.rp);
      // Validate each objective on the authoritative server. Claim bonuses only after
      // their corresponding objectives have been claimed, including this transaction.
      for(const def of OP_DEFS){
        const period=getPeriod(address,def.type);
        if(period.claimed.includes(def.id)||operationProgress(address,def)<def.goal)continue;
        period.claimed.push(def.id);rec.rp+=def.rp;total+=def.rp;
      }
      for(const type of ['daily','weekly']){
        const period=getPeriod(address,type),defs=OP_DEFS.filter(o=>o.type===type);
        const bonusId=type==='daily'?'d-bonus':'w-bonus',bonusRP=type==='daily'?50:200;
        if(!period.claimed.includes(bonusId)&&defs.every(o=>period.claimed.includes(o.id))){
          period.claimed.push(bonusId);rec.rp+=bonusRP;total+=bonusRP;
        }
      }
      if(!total){sendOperations(address);return sendResult(address,'operations',false,'No RP rewards ready to claim')}
      sendResult(address,'operations',true,`+${total} RP claimed${rankIndex(rec.rp)>oldRank?' — PROMOTED TO '+RANKS[rankIndex(rec.rp)][0]:''}`);
      sendOperations(address);executeTask(()=>saveOperations(address));return;
    }
    if(data.action!=='claim')return;
    const def=OP_DEFS.find(o=>o.id===data.id);
    const bonus=data.id==='d-bonus'?{id:'d-bonus',type:'daily',goal:3,rp:50}:data.id==='w-bonus'?{id:'w-bonus',type:'weekly',goal:5,rp:200}:undefined;
    const target=def||bonus;if(!target)return;
    const period=getPeriod(address,target.type);if(period.claimed.includes(target.id))return sendResult(address,'operations',false,'Reward already claimed');
    const progress=def?operationProgress(address,def):OP_DEFS.filter(o=>o.type===target.type&&period.claimed.includes(o.id)).length;
    if(progress<target.goal)return sendResult(address,'operations',false,'Operation not completed');
    const before=rankIndex(rec.rp);period.claimed.push(target.id);rec.rp+=target.rp;
    sendResult(address,'operations',true,`+${target.rp} RP claimed${rankIndex(rec.rp)>before?' — PROMOTED TO '+RANKS[rankIndex(rec.rp)][0]:''}`);
    sendOperations(address);executeTask(()=>saveOperations(address));
  })
  onDeployment('squadAction', (data, context) => {
    if (!context) return
    const address = normalizeAddress(context.from)
    if (!players.has(address)) return sendResult(address, 'squad', false, 'Join online CO-OP first; squads are unavailable in offline solo mode')
    const action = data.action
    const squad = [...squads.values()].find(s => s.members.includes(address))
    if (action === 'create') {
      if (squad) return sendResult(address, 'squad', false, 'Leave your current squad first')
      const capacity = Number(data.capacity)
      if (![2,3,4].includes(capacity)) return sendResult(address,'squad',false,'Choose 2, 3 or 4 players')
      squads.set(address, {leader:address,members:[address],capacity,operation:'',progress:0})
      broadcastSquad(address)
      refreshSquadDirectory()
      sendResult(address,'squad',true,`Squad created: ${playerName(address)}'s Squad`)
    } else if (action === 'join') {
      if (squad) return sendResult(address,'squad',false,'Already in a squad')
      const id = String(data.target || '').trim().toLowerCase()
      const target = squads.get(id)
      if (!target || target.members.length >= target.capacity) return sendResult(address,'squad',false,'Squad unavailable or full')
      target.members.push(address)
      broadcastSquad(id);refreshSquadDirectory()
      sendResult(address,'squad',true,`Joined ${playerName(target.leader)}'s Squad`)
    } else if (action === 'invite') {
      if (!squad || squad.leader !== address) return sendResult(address,'squad',false,'Only the leader can invite')
      const invitee = String(data.target || '').trim().toLowerCase()
      if (!players.has(invitee) || invitee === address) return sendResult(address,'squad',false,'Player unavailable')
      if ([...squads.values()].some(s=>s.members.includes(invitee))) return sendResult(address,'squad',false,'Player already in a squad')
      if (squad.members.length >= squad.capacity) return sendResult(address,'squad',false,'Squad is full')
      invitations.set(invitee,{leader:address,expires:Date.now()+60000})
      void room.send('squadInvite',{payload:JSON.stringify({leader:address,name:playerName(address)})},{to:[invitee]})
      sendResult(address,'squad',true,`Invitation sent to ${playerName(invitee)}`)
    } else if (action === 'accept') {
      const invitation = invitations.get(address)
      invitations.delete(address)
      if (!invitation || invitation.expires < Date.now() || squad) return sendResult(address,'squad',false,'Invitation expired or unavailable')
      const target = squads.get(invitation.leader)
      if (!target || target.members.length >= target.capacity) return sendResult(address,'squad',false,'Squad unavailable or full')
      target.members.push(address);broadcastSquad(invitation.leader);refreshSquadDirectory()
      sendResult(address,'squad',true,`Accepted invitation to ${playerName(target.leader)}'s Squad`)
    } else if (action === 'decline') {
      invitations.delete(address)
      sendResult(address,'squad',true,'Invitation declined')
    } else if (action === 'directory') {
      refreshSquadDirectory()
      sendResult(address,'squad',true,'Squad and player list refreshed')
    } else if (action === 'leave') {
      if (!squad) return
      const id = [...squads].find(([,v])=>v===squad)?.[0]
      if (!id) return
      squad.members = squad.members.filter(a=>a!==address)
      void room.send('squadStatus',{payload:'{}'},{to:[address]})
      if (!squad.members.length) squads.delete(id)
      else {if(squad.leader===address) squad.leader=squad.members[0];broadcastSquad(id)}
      refreshSquadDirectory()
      sendResult(address,'squad',true,'Left squad')
    } else if (action === 'start') {
      if (!squad || squad.leader!==address) return sendResult(address,'squad',false,'Only squad leader can start')
      if (squad.operation) return sendResult(address,'squad',false,'Operation already active')
      if (squad.members.length < 2) return sendResult(address,'squad',false,'At least 2 players are required')
      squad.operation='ELIMINATE 10 HOSTILES';squad.progress=0
      const id=[...squads].find(([,v])=>v===squad)?.[0]
      if(id) broadcastSquad(id)
      sendResult(address,'squad',true,'Squad operation started')
    }
  })

  onDeployment('requestMission', (data, context) => {
    if (!context) return
    const address = normalizeAddress(context.from)
    const entity = players.get(address)
    const player = entity ? PlayerState.getMutableOrNull(entity) : undefined
    const pos=getPlayerPosition(address)
    if(!player?.joined||!player.alive||!isMissionId(data.missionId)||!pos||!isInsideOutpost(pos))return sendResult(address,'mission',false,'Use the Outpost mission board')
    const cleared=clientProgress.get(address)?.completedGeneratedMissions
    if(!cleared||!isMissionUnlocked(data.index,cleared))return sendResult(address,'mission',false,'Mission locked. Complete the previous mission first.')
    if(!deployBrief(address,data.index))return sendResult(address,'mission',false,joinedPlayerCount()>1?'Shared mission active. Finish the current wave with your team.':'Wait for the current deployment to finish.')
    const nextMission=data.missionId
    player.missionId = nextMission
    player.missionComplete = false
    player.missionDamageTaken=0; player.missionStartedAt=Date.now()
    executeTask(()=>savePlayer(address))
    sendResult(address, 'mission', true, `${GENERATED_MISSIONS[data.index].name} accepted`)
  })

  onDeployment('completeMission', (data, context) => {
    if (!context) return
    const address = normalizeAddress(context.from)
    const entity = players.get(address)
    const player = entity ? PlayerState.getMutableOrNull(entity) : undefined
    if (!player?.joined || !player.alive || !isMissionId(data.missionId) || player.missionId !== data.missionId || player.missionComplete) return
    const mission = MISSIONS[data.missionId]
    const target = LOCATIONS[mission.target]
    if (!isNear(address, target.x, target.z, 9)) return
    player.missionComplete = true
    // Local location terminal objective is separate from hostile-clear wave missions.
    const mode=MatchState.get(matchEntity).mode
    player.materials += mission.rewardMaterials
    sendResult(address, 'mission', true, `Mission complete: +${mission.rewardMaterials} materials`)
    executeTask(() => savePlayer(address))
  })

  onDeployment('buySupply', (data, context) => {
    if (!context) return
    const address = normalizeAddress(context.from)
    const entity = players.get(address)
    const player = entity ? PlayerState.getMutableOrNull(entity) : undefined
    if (!player?.joined || !player.alive || !isNear(address, 105, 112, 7)) return sendResult(address, 'shop', false, 'Use the Outpost trader terminal')
    const price = data.item === 'medkit' ? 6 : data.item === 'water' ? 3 : -1
    if (price < 0 || player.materials < price) return sendResult(address, 'shop', false, price < 0 ? 'Unknown supply' : 'Not enough materials')
    player.materials -= price
    player.tradesCompleted += 1
    player.suppliesDelivered += 1
    if (data.item === 'medkit') player.medkits += 1
    else if (data.item === 'water') player.water += 1
    executeTask(()=>savePlayer(address))
    sendResult(address, 'shop', true, `Purchased ${data.item.replace('-', ' ')}`)
  })

  onDeployment('respawnPlayer', (data, context) => {
    if (!context) return
    const address = normalizeAddress(context.from)
    restartDeployment(address,data.choice)
  })

  onLeaveScene((userId) => {
    selectPlayer(normalizeAddress(userId))
    cancelled.add(normalizeAddress(userId))
    const address = normalizeAddress(userId)
    const entity = players.get(address)
    const state = entity ? PlayerState.getMutableOrNull(entity) : undefined
    if (state) state.joined = false
    executeTask(() => savePlayer(address))
  })

  let elapsed=0
  engine.addSystem(dt=>{
    elapsed+=dt
    if(elapsed<10)return
    elapsed=0
    for(const [address,entity] of allPlayers){
      if(loading.has(address))continue
      executeTask(async()=>{
        await savePlayer(address)
        if(cancelled.has(address)&&!loading.has(address)&&allPlayers.get(address)===entity&&!PlayerState.getOrNull(entity)?.joined){
          closeSave(address)
        }
      })
    }
  })
  engine.addSystem(tickBattles)
  console.log('[SERVER] Project Exodus server ready')
}
