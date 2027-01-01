import { isMissionUnlocked } from '../shared/missionLocks'
import { inSession, setupSessions } from './sessions'
import { gunBase, gunId, gunStats, gunEligible } from '../shared/arsenal'
import { withinPickupFloor } from '../shared/roomLoot'
import { reportHit, targetVitals } from './hitFeedback'
import { hitZone, wallDistance } from '../shared/ballistics'
import { cityRay } from '../shared/metro'
import { isInsideOutpost } from '../shared/config'
import { SkyboxTime } from '@dcl/sdk/ecs'
import { hearTeamShot } from './audio'
import { enteringVehicle, hasVehicleCamera, taxiActive, taxiConsumesClick, cancelTaxi } from './taxiDrive'
import { skipDeathCam, updateDeathCam } from './deathCam'
import { windAmbience } from './audio'
import { Physics } from '@dcl/sdk/ecs'
import { blueprint } from '../shared/construction'
import { Material, MeshRenderer, MaterialTransparencyMode } from '@dcl/sdk/ecs'
import { Quaternion, Color4 } from '@dcl/sdk/math'
import { aimAtZone, predictShot, tracer, impact, setupBallistics } from './ballistics'
import { setupSlamWarnings } from './slamWarnings'
import { RELOAD_MS } from '../shared/pacing'
import { LootState } from '../shared/schemas'
import { crossesWall } from '../shared/groundNavigation'
import { takeLocalLoot } from './localSolo'
import {
  AvatarMask,
  InputAction,
  PointerEventType,
  PointerLock,
  PrimaryPointerInfo,
  TouchScreenControls,
  Transform,
  engine,
  inputSystem
} from '@dcl/sdk/ecs'
import { Vector3 } from '@dcl/sdk/math'
import { isMobile } from '@dcl/sdk/platform'
import { getPlayer } from '@dcl/sdk/src/players'
import { isStateSyncronized } from '@dcl/sdk/network'
import { room } from '../shared/messages'
import { movePlayerTo, triggerSceneEmote } from '~system/RestrictedActions'
import { BotState, MatchState, PlayerState } from '../shared/schemas'
import { GAME, LOCATIONS, MISSIONS, WEAPONS, type BuildKind, type Difficulty, type GameMode, type MissionId, type WeaponId } from '../shared/config'
import { clientState, isServerAlive, notify, observeHeartbeat } from './state'
import { setupUi } from './ui'
import { setupSoldierGuide } from './soldierGuide'
import { emptyViewModel, aimingIn, kickViewModel, reloadViewModel, setViewModelAim, setupFirstPersonViewModel, switchViewModel, throwViewModel } from './viewmodel'
import { setupWorldInteractions } from './interactions'
import { isFirstPersonCamera, setupFirstPersonEnforcement } from './camera'
import { setupAvatarWeapons, triggerAvatarWeaponFire } from './avatarWeapons'
import { setupLootVisuals } from './lootVisuals'
import { setupBombVisuals } from './bombVisuals'
import { setupMemoryCollectibles } from './memoryCollectibles'
import { setupCampaignPersistence, saveCampaignProgress } from './progressPersistence'
import { setupDroneVisuals } from './droneVisuals'
import { setupPrestige, prestigeShot, prestigeApplyServer } from './prestige'
import { playReloadSound, playShotSound, playMutantAlertSound, setBattleMusic, setDroneFlightSound, setOutpostMusic, setRunningBreathing, playAfterRunningSound, playMutantAttackHitSound, playPlayerHurtSound } from './audio'
import { setupTerrainFixes } from './terrainFixes'
import { setupWaterEffects } from './waterEffects'

import { isCinematicActive, setupIntroCinematic, startIntroCinematic } from './cinematic'
import {
  deployLocalBuild,
  fireLocalWeapon,
  getLocalSoloMatch,
  getLocalSoloPlayer,
  reloadLocalWeapon,
  acceptLocalMission,
  buyLocalSupply,
  respawnLocalPlayer,
  selectLocalWeapon,
  throwLocalBomb,
  useLocalItem
} from './localSolo'

let inputCooldown = 0
let primaryFireHeld=false
let heldGun=''
let reloadEnds=0
const hostileAudioState=new Map<string,string>()
let lastMutantAlertAt=0

export function getLocalPlayerState() {
  if (clientState.localSolo) return getLocalSoloPlayer()
  const address = getPlayer()?.userId.toLowerCase()
  if (!address) return undefined
  for (const [, state] of engine.getEntitiesWith(PlayerState)) {
    if (state.playerId.toLowerCase() === address) return state
  }
  return undefined
}

export function getMatchState() {
  if (clientState.localSolo) return getLocalSoloMatch()
  for (const [, state] of inSession(MatchState)) return state
  return undefined
}

let introFinished = false
export function requestJoin(mode: GameMode) {
  if (isCinematicActive() || clientState.joined || clientState.joining) return
  if (introFinished) return beginJoinAfterCinematic(mode)
  startIntroCinematic(mode, beginJoinAfterCinematic)
}

function beginJoinAfterCinematic(mode: GameMode) {
  introFinished = true
  clientState.connectionError = ''
  clientState.selectedMode = mode
  clientState.pendingMode = mode
  clientState.joining = true
  clientState.joinSentAt = 0
  clientState.joinStartedAt = Date.now()
  clientState.joinAttempts = 0
  clientState.inventoryOpen = false
  clientState.mapOpen = false
  clientState.shopOpen = false
  if (!clientState.insideOutpost) PointerLock.createOrReplace(engine.CameraEntity, { isPointerLocked: true })
  notify('Deployment selected. Synchronizing loadout...', 12)
}

export function selectDifficulty(difficulty: Difficulty) {
  clientState.difficulty = difficulty
  notify(`${difficulty.toUpperCase()} solo threat profile selected`, 2)
}

function moveToOutpost() {
  void movePlayerTo({
    newRelativePosition: Vector3.create(96, 1.6, 112),
    cameraTarget: Vector3.create(96, 2.7, 108.5)
  })
}

export function requestRespawn(choice: 'continue' | 'rejoin' | 'outpost') {
  skipDeathCam()
  if (clientState.localSolo) {
    respawnLocalPlayer(choice)
    clientState.joined = choice === 'continue' || choice === 'rejoin'
    moveToOutpost()
    return notify(choice === 'continue' ? 'Mission progress preserved — continue from the Outpost' : choice === 'rejoin' ? 'Mission restarted from the beginning' : 'Returned to the Outpost', 3)
  }
  moveToOutpost()
  void room.send('respawnPlayer', { choice })
}

const sceneSession=Date.now().toString(36)+'-'+Math.random().toString(36).slice(2)
function sendPendingJoin() {
  if (!clientState.joining || !clientState.pendingMode || !isStateSyncronized() || !isServerAlive()) return
  if (Date.now() - clientState.joinSentAt < 2000) return
  const profile = getPlayer()
  const mode = clientState.pendingMode
  clientState.joinSentAt = Date.now()
  clientState.joinAttempts += 1
  void room.send('joinMatch', { sceneSession,mode, displayName: profile?.name || 'Exodus Runner', difficulty: clientState.difficulty }).catch(() => { /* Retry on the next send interval. */ })
}

function aimDirection() {
  const pointer = PrimaryPointerInfo.getOrNull(engine.RootEntity)
  if (pointer?.worldRayDirection) return Vector3.normalize(pointer.worldRayDirection)
  const camera = Transform.getOrNull(engine.CameraEntity)
  return camera ? Vector3.rotate(Vector3.Forward(), camera.rotation) : Vector3.Forward()
}


function updateThreatHud() {
  const camera = Transform.getOrNull(engine.CameraEntity), player = getLocalPlayerState(), now = Date.now()
  clientState.enemyTargetName=''
  clientState.enemyTargetHp=clientState.enemyTargetMaxHp=0
  if (!camera||!player?.alive||clientState.insideOutpost){targetVitals.reset();return}
  const forward = Vector3.normalize(Vector3.rotate(Vector3.Forward(), camera.rotation))
  const axis=aimDirection(),id=targetVitals.recentId(now)
  let aimed:ReturnType<typeof BotState.get>|undefined,recent:typeof aimed
  let limit=Math.max(90,gunStats(player).range)
  let nearest: Vector3 | undefined, nearestDistance = Number.POSITIVE_INFINITY
  for (const [, bot, transform] of inSession(BotState, Transform)) {
    if(bot.botId===id)recent=bot
    if (!bot.active || bot.hp <= 0) continue
    const distance=Vector3.distance(transform.position,camera.position)
    if(distance<nearestDistance){nearestDistance=distance;nearest=transform.position}
    const hit=hitZone(camera.position,axis,limit,transform,bot.variant)
    if(hit&&!isInsideOutpost(transform.position)){limit=hit.distance;aimed=bot}
  }
  if(aimed&&(cityRay(camera.position,axis,limit).distance<=limit||wallDistance(camera.position,axis,limit)<=limit))aimed=undefined
  const best=targetVitals.read(aimed,recent,now)
  clientState.enemyHitLoss=best?.loss??0
  clientState.enemyTargetName=best?.name??'';clientState.enemyTargetHp=best?.hp??0;clientState.enemyTargetMaxHp=best?.maxHp??0
  if(player&&player.hp<clientState.lastObservedHp&&nearest){playPlayerHurtSound();const toEnemy=Vector3.normalize(Vector3.subtract(nearest,camera.position)),right=Vector3.normalize(Vector3.create(forward.z,0,-forward.x)),side=Vector3.dot(toEnemy,right),front=Vector3.dot(toEnemy,forward);clientState.damageDirection=Math.abs(side)>.55?(side>0?'RIGHT':'LEFT'):(front>0?'FRONT':'BACK');clientState.damageUntil=now+750;for(const[,b,t]of inSession(BotState,Transform)){if(b.active&&b.hp>0&&b.family==='mutant'&&Vector3.distance(t.position,camera.position)<5){playMutantAttackHitSound();break}}}
  if(player)clientState.lastObservedHp=player.hp
  if(clientState.damageUntil<now)clientState.damageDirection=''
  if(clientState.droneAlertUntil<now)clientState.droneAlert=''
}


let lowReadyWeapon: WeaponId | '' = ''
let lowReadyElapsed = 0

function lowReadyEmoteFor(weapon: WeaponId) {
  return weapon === 'rail-pistol'
    ? 'assets/Models/Project_Exodus_Pistol_LowReady_emote.glb'
    : weapon === 'scattergun'
      ? 'assets/Models/Project_Exodus_Shotgun_LowReady_emote.glb'
      : 'assets/Models/Project_Exodus_Rifle_LowReady_emote.glb'
}

function playProjectExodusLowReadyEmote(weapon: WeaponId) {
  lowReadyWeapon = weapon
  void triggerSceneEmote({ src: lowReadyEmoteFor(weapon), loop: true, mask: AvatarMask.AM_UPPER_BODY })
}

// v196: Rifle shooting pose is now shared by Rifle, Pistol and Shotgun for the same third-person aiming body language. Shooting uses the complete emote (no upper-body mask) so the authored wide shooting stance, knees/feet and scope-ready head posture can play instead of the locomotion/default lower body overriding them.
function playProjectExodusShootEmote() {
  // v198: every accepted mouse shot retriggers the third-person shooting pose immediately.
  // No animation debounce: semi-auto clicks and individual automatic-fire shots stay visually synchronized.
  lowReadyWeapon = ''
  const player = getLocalPlayerState()
  const base=player?gunBase(gunId(player)):'pulse-rifle'
  const emoteSrc = base === 'rail-pistol'
    ? 'assets/Models/Project_Exodus_Pistol_Shoot_emote.glb'
    : base === 'scattergun'
      ? 'assets/Models/Project_Exodus_Shotgun_Shoot_emote.glb'
      : 'assets/Models/Project_Exodus_Rifle_Shoot_emote.glb'
  // v201: Shooting is ALWAYS upper-body only. Decentraland owns hips/legs/feet in every
  // state (idle, walk and sprint), so the custom firing pose can never alter the stance.
  // Re-trigger on every physical fire click; no locomotion branch and no animation debounce.
  void triggerSceneEmote({ src: emoteSrc, loop: false, mask: AvatarMask.AM_UPPER_BODY })
}

export function fireWeapon(shootEmoteAlreadyTriggered = false) {
  if(Date.now()<reloadEnds)return
  const match = getMatchState()
  if (match?.phase !== 'active') return notify('Enter an active round before firing')
  const player=getLocalPlayerState()
  if(!player?.alive)return
  const weapon=gunStats(player)
  if(weapon.gunId==='empty')return notify('Empty slot • walk over a weapon to equip it',2)
  const feet=Transform.getOrNull(engine.PlayerEntity)?.position
  const direction=feet?aimAtZone(aimDirection(),feet):aimDirection()
  if(player[weapon.magazineField]<=0){
    emptyViewModel()
    if(player[weapon.ammoField]>0)return notify('Magazine empty • reload',2)
    if(clientState.localSolo)return notify(fireLocalWeapon(direction),2)
    void room.send('fireWeapon',{sequence:0,directionX:direction.x,directionY:direction.y,directionZ:direction.z})
    return
  }
  // Preserve the player's camera and locomotion in both desktop views.
  if (clientState.localSolo) {
    const result=fireLocalWeapon(direction)
    if(result==='Shot fired'){kickViewModel();playShotSound(weapon.gunId);if(!shootEmoteAlreadyTriggered)playProjectExodusShootEmote();const id=getPlayer()?.userId.toLowerCase();if(id)triggerAvatarWeaponFire(id);prestigeShot()}
    return notify(result,1)
  }
  // v200: local firing presentation starts on the physical mouse-down path, before the
  // multiplayer round-trip. The server remains authoritative for damage/ammo; only the
  // viewmodel/audio/avatar firing pose is predicted locally for zero perceived emote delay.
  kickViewModel()
  playShotSound(weapon.gunId)
  if(!shootEmoteAlreadyTriggered) playProjectExodusShootEmote()
  const localId=getPlayer()?.userId.toLowerCase()
  if(localId)triggerAvatarWeaponFire(localId)
  prestigeShot()
  const sequence=feet?predictShot(Vector3.add(feet,Vector3.create(0,1.35,0)),direction,gunBase(weapon.gunId)):0
  void room.send('fireWeapon', { sequence,directionX: direction.x, directionY: direction.y, directionZ: direction.z })
}

export function throwBomb() {
  const match=getMatchState(),player=getLocalPlayerState()
  if(match?.phase!=='active'||!player?.alive)return notify('Bombs are available during an active round',2)
  if(player.bombs<=0)return notify('No bombs - find a purple bomb pickup',3)
  const direction=aimDirection()
  if(clientState.localSolo){const result=throwLocalBomb(direction);if(result.startsWith('Bomb thrown'))throwViewModel();return notify(result,3)}
  void room.send('throwBomb',{directionX:direction.x,directionY:direction.y,directionZ:direction.z})
}

export const builder={style:0,preview:false,level:0,rotation:0}
function buildAim(position:Vector3){
 const aim=aimDirection(),dir=Vector3.normalize(Vector3.create(aim.x,0,aim.z))
 return {x:position.x+dir.x*5,z:position.z+dir.z*5,yaw:Math.atan2(dir.x,dir.z)*180/Math.PI+builder.rotation}
}
function setupBlueprint(){
 const ghost=engine.addEntity()
 MeshRenderer.setBox(ghost)
 Material.setPbrMaterial(ghost,{albedoColor:Color4.fromHexString('#2efaff65'),transparencyMode:MaterialTransparencyMode.MTM_ALPHA_BLEND,castShadows:false})
 engine.addSystem(()=>{
  const player=Transform.getOrNull(engine.PlayerEntity)
  if(!player||!builder.preview||clientState.insideOutpost||getMatchState()?.phase!=='active'||!getLocalPlayerState()?.alive){
   if(Transform.has(ghost))Transform.deleteFrom(ghost)
   return
  }
  const a=buildAim(player.position),kind=clientState.selectedBuild
  const p=blueprint(kind,a.x,a.z,a.yaw,builder.level)
  if(p.furniture)p.position.y+=p.size.y/2
  else if(kind!=='platform')p.position.y+=1.6
  Transform.createOrReplace(ghost,{position:p.position,rotation:Quaternion.fromEulerDegrees(kind==='ramp'?-39:0,p.yaw,0),scale:p.size})
 })
}
export function undoBuild(){
 void room.send('buildStructure',{style:0,kind:'undo',x:0,y:0,z:0,yaw:0})
}
export function deployBuild(kind: BuildKind = clientState.selectedBuild) {
  const player = Transform.getOrNull(engine.PlayerEntity)
  if (!player || getMatchState()?.phase !== 'active') return notify('Building is available during active rounds')
  const {x,z,yaw}=buildAim(player.position)
  if(clientState.localSolo)return notify(deployLocalBuild(kind,Vector3.create(x,player.position.y,z),yaw),2)
  void room.send('buildStructure',{style:builder.style,kind,x,y:builder.level,z,yaw})
}

export function selectBuild(kind: BuildKind) {
  builder.preview=true
  clientState.selectedBuild = kind
  notify(`${kind[0].toUpperCase()}${kind.slice(1)} selected`)
}

export function selectWeapon(weapon: WeaponId) {
  const p=getLocalPlayerState()
  switchViewModel(p?gunId(p,weapon):weapon)
  if (clientState.localSolo) return notify(selectLocalWeapon(weapon), 2)
  void room.send('selectWeapon', { weapon })
}

export function useInventoryItem(item: 'medkit' | 'shield-cell' | 'water' | 'life-credit') {
  if (clientState.localSolo) return notify(useLocalItem(item), 2)
  void room.send('useItem', { item })
}

export function activateQuickItem(slot:number){
  if(!getLocalPlayerState()?.alive)return
  clientState.quickPressed=slot
  clientState.quickPressedUntil=Date.now()+220
  if(slot===4)return throwBomb()
  const item=(['medkit','water','shield-cell','life-credit'] as const)[slot-5]
  if(item)useInventoryItem(item)
}
function quickKey(){
  const actions=[InputAction.IA_ACTION_3,InputAction.IA_ACTION_4,InputAction.IA_ACTION_5,InputAction.IA_ACTION_6]
  const i=actions.findIndex(key=>inputSystem.isTriggered(key,PointerEventType.PET_DOWN))
  if(i<0)return false
  if(i===3)activateQuickItem(4)
  else selectWeapon((['pulse-rifle','rail-pistol','scattergun'] as const)[i])
  return true
}
export function reloadWeapon() {
  if(Date.now()<reloadEnds)return
  const player = getLocalPlayerState()
  if (!player) return notify('Loadout is not ready')
  const weapon=gunStats(player)
  if(weapon.gunId==='empty')return notify('Pick up a weapon first',2)
  if(player[weapon.magazineField]>=weapon.magazine)return notify('Magazine already full',2)
  if(player[weapon.ammoField]<=0)return notify('No reserve ammunition — search buildings or destroy Drones',3)
  reloadEnds=Date.now()+RELOAD_MS
  if (clientState.localSolo) {const result=reloadLocalWeapon();if(result.endsWith('reloaded')){reloadViewModel();playReloadSound(gunBase(weapon.gunId))}return notify(result,2)}
  void room.send('reloadWeapon', { weapon: player.equippedWeapon })
}

export function requestMission(missionId: MissionId, index:number) {
  if(!isMissionUnlocked(index,clientState.completedGeneratedMissions))return notify('Mission locked. Complete the previous mission first.',3)
  clientState.missionCompletionSent = ''
  if (clientState.localSolo) return notify(acceptLocalMission(missionId,index), 3)
  void room.send('requestMission', { missionId,index })
}

export function buySupply(item: 'medkit' | 'water') {
  if (clientState.localSolo) return notify(buyLocalSupply(item), 3)
  void room.send('buySupply', { item })
}

export function toggleInventory() {
  clientState.inventoryOpen = !clientState.inventoryOpen
}

export function toggleMap() {
  clientState.mapOpen = !clientState.mapOpen
  // Release the cursor while the island map is open, then return to FPS aiming.
  PointerLock.createOrReplace(engine.CameraEntity, { isPointerLocked: !clientState.mapOpen&&!clientState.isMobile })
}

export function toggleScope() {
  if (clientState.insideOutpost || clientState.mapOpen) return notify('Scope is available after leaving the Outpost')
  clientState.scopeToggled = !clientState.scopeToggled
  clientState.aiming = clientState.scopeToggled
  setViewModelAim(clientState.aiming)
  notify(clientState.scopeToggled ? 'Scope engaged' : 'Scope lowered', 1)
}

let lastRunPosition:Vector3|undefined // camera X/Z position: used only to reject stationary/teleport cases
let wasRunning=false
let runStartedAt=0

let nextLootCheck=0
const pendingLoot=new Map<string,number>()
export function canCollect(kind:string,id:string,player:ReturnType<typeof getLocalPlayerState>){
 if(kind.startsWith('gun-')||kind.startsWith('ammo-'))return !!player&&gunEligible(player,kind)
 if(kind==='build-kit')return !!player&&player.missionParts<6&&!player.claimedParts.split(',').includes(id.split('-').pop()!)
 if(kind==='petrol')return !!player&&player.petrol<600
 if(kind==='gas')return !!player&&player.gas<100
 if(kind==='jetpack')return !!player&&!player.jetpack
 return true
}
let requestedBoost=0,boostAt=0,lastJump=0
export function boost(){
 const player=getLocalPlayerState(),now=Date.now()
 if(!player?.jetpack||!player.alive||clientState.insideOutpost||now-boostAt<750)return
 if(player.gas<10)return notify('Jetpack empty • collect gas')
 boostAt=now
 requestedBoost=1+Math.floor(Math.random()*2000000000)
 void room.send('boost',{request:requestedBoost})
}
function collectNearbyItems(pos:Vector3){
 const now=Date.now()
 if(now<nextLootCheck)return
 nextLootCheck=now+100
 const player=getLocalPlayerState()
 for(const [id,until] of pendingLoot)if(now>=until)pendingLoot.delete(id)
 for(const [,loot,pose] of inSession(LootState,Transform)){
  if(taxiActive()&&loot.kind!=='petrol')continue
  if(!loot.active||!canCollect(loot.kind,loot.lootId,player)||pendingLoot.has(loot.lootId)||!withinPickupFloor(loot.lootId,pos,pose.position))continue
  if(Math.hypot(pos.x-pose.position.x,pos.z-pose.position.z)>3||(loot.kind!=='petrol'&&crossesWall(pos,pose.position)))continue
  if(clientState.localSolo)takeLocalLoot(loot.lootId)
  else {
   pendingLoot.set(loot.lootId,now+650)
   void room.send('collectLoot',{lootId:loot.lootId})
  }
 }
}

function clientInputSystem(dt: number) {
  windAmbience(clientState.joined&&!clientState.insideOutpost&&!clientState.cinematicActive&&!clientState.welcomeOpen)
  inputCooldown = Math.max(0, inputCooldown - dt)
  const match = getMatchState()
  if (match && !clientState.localSolo) observeHeartbeat(match.heartbeat)
  if(clientState.joined&&!clientState.localSolo&&!clientState.joining&&clientState.selectedMode&&(!isServerAlive()||!isStateSyncronized()||!getLocalPlayerState())){
    clientState.joined=false
    clientState.joining=true
    clientState.pendingMode=clientState.selectedMode
    clientState.joinStartedAt=Date.now()
    clientState.joinSentAt=0
    clientState.joinAttempts=0
  }
  const camera = Transform.getOrNull(engine.CameraEntity)
  const avatar = Transform.getOrNull(engine.PlayerEntity)
  if (camera) {
    const forward = Vector3.rotate(Vector3.Forward(), camera.rotation)
    clientState.heading = (Math.atan2(forward.x, forward.z) * 180 / Math.PI + 360) % 360
  }
  const localPlayer = getLocalPlayerState()

  // v169: custom run audio follows Decentraland sprint only. In the current client Ctrl is IA_WALK,
  // so explicitly reject IA_WALK and require forward movement at sprint speed. This makes plain W silent,
  // Ctrl+W silent, and Shift+W (the default sprint) the only forward state that can arm the run/recovery audio.
  if(camera){
    const cur=Vector3.create(camera.position.x,0,camera.position.z)
    const prev=lastRunPosition
    const travelled=prev?Vector3.distance(cur,prev):0
    const speed=dt>0?travelled/dt:0
    const canUseRunAudio=!clientState.cinematicActive&&!clientState.welcomeOpen&&!clientState.insideOutpost
    const movingForward=inputSystem.isPressed(InputAction.IA_FORWARD)
    const ctrlWalk=inputSystem.isPressed(InputAction.IA_WALK)
    const sprinting=canUseRunAudio&&movingForward&&!ctrlWalk&&inputSystem.isPressed(InputAction.IA_MODIFIER)&&speed>1&&speed<18
    if(sprinting&&!wasRunning)runStartedAt=Date.now()
    setRunningBreathing(sprinting)
    if(!sprinting&&wasRunning&&runStartedAt>0){playAfterRunningSound();runStartedAt=0}
    wasRunning=sprinting
    lastRunPosition=cur
  }
  if (clientState.welcomeOpen) {
    primaryFireHeld=false; setOutpostMusic(true); setBattleMusic(false); setDroneFlightSound(false)
    // v40: Initialization begins automatically, without requiring a screen click.
    // Close the full-screen loading overlay after ten seconds so the mode menu is accessible.
    const welcomeNow = Date.now()
    if (clientState.welcomeLoadingUntil <= 0) {
      clientState.welcomeLoadingUntil = welcomeNow + 10000
    } else if (welcomeNow >= clientState.welcomeLoadingUntil) {
      clientState.welcomeOpen = false
      clientState.welcomeLoadingUntil = 0
      clientState.hoveredMenuButton = ''
    }
    return
  }
  if (isCinematicActive() || clientState.memoryStoryOpen || clientState.dataStoryOpen) { primaryFireHeld = false; setOutpostMusic(false); setBattleMusic(false); setDroneFlightSound(false); return }
  const combatReady = !clientState.insideOutpost
  // v76 contextual combat audio: quiet music only during an active battle outside Outpost;
  // drone loop only while a live drone is nearby; mutant alert is one-shot on detection/attack.
  // Outpost island track and battle track are mutually exclusive.
  setOutpostMusic(clientState.insideOutpost)
  setBattleMusic(match?.phase === 'active' && combatReady)
  let nearbyDrone=false, mutantAlert=false
  if(avatar&&combatReady&&match?.phase==='active')for(const[,b,t]of inSession(BotState,Transform)){
    if(!b.active||b.hp<=0)continue
    const d=Vector3.distance(t.position,avatar.position)
    if(b.family==='drone'&&d<55)nearbyDrone=true
    const prev=hostileAudioState.get(b.botId)??'patrol'
    if(b.family==='mutant'&&d<Math.max(12,b.detection)&&prev!=='attack'&&prev!=='chase'&&(b.aiState==='attack'||b.aiState==='chase'||b.aiState==='alert'))mutantAlert=true
    hostileAudioState.set(b.botId,b.aiState)
  }
  setDroneFlightSound(nearbyDrone)
  if(mutantAlert&&Date.now()-lastMutantAlertAt>1800){lastMutantAlertAt=Date.now();playMutantAlertSound()}
  if (localPlayer && (gunId(localPlayer)==='empty'||gunBase(gunId(localPlayer))==='rail-pistol') && clientState.scopeToggled) { clientState.scopeToggled=false; clientState.aiming=false; setViewModelAim(false) }
  updateThreatHud()
  if (localPlayer?.alive) clientState.eliminationDismissed = false
  if (avatar && localPlayer?.missionId && localPlayer.missionId in MISSIONS) {
    const missionId = localPlayer.missionId as MissionId
    const target = LOCATIONS[MISSIONS[missionId].target]
    clientState.missionDistance = Vector3.distance(avatar.position, Vector3.create(target.x, avatar.position.y, target.z))

  }
  if (match && clientState.lastRound === 0) clientState.lastRound = match.round
  else if (match && match.round !== clientState.lastRound) {
    clientState.lastRound = match.round
    if (match.phase === 'lobby' && (match.mode==='pvp'||!localPlayer?.joined) && !clientState.joining) {
      clientState.joined = false
      clientState.joining = false
      clientState.selectedMode = ''
      clientState.pendingMode = ''
    }
  }
  if (clientState.joining) {
    if (Date.now() - clientState.joinStartedAt >= 30000) {
      clientState.joining = false
      clientState.pendingMode = ''
      clientState.selectedMode = ''
      clientState.connectionError = 'Server unavailable. Press Play to retry.'
      PointerLock.createOrReplace(engine.CameraEntity, { isPointerLocked: false })
    } else {
      sendPendingJoin()
      return
    }
  }
  if (clientState.notificationUntil > 0 && Date.now() >= clientState.notificationUntil) {
    clientState.notification = ''
    clientState.notificationUntil = 0
  }
  // Scope is controlled by the on-screen SCOPE / AIM toggle. Right mouse is no longer bound to scope.
  const pointerLocked = PointerLock.getOrNull(engine.CameraEntity)?.isPointerLocked ?? false
  // Consume a physical press once, including repeated downs received before release.
  const pressed=inputSystem.isTriggered(InputAction.IA_POINTER,PointerEventType.PET_DOWN)
  if(taxiActive()&&avatar&&localPlayer?.alive)collectNearbyItems(avatar.position)
  if(taxiActive() || (pressed && taxiConsumesClick())){primaryFireHeld=false;return}
  const released=inputSystem.isTriggered(InputAction.IA_POINTER,PointerEventType.PET_UP)
  const primaryFirePressed=(clientState.isMobile||pointerLocked)&&pressed&&!primaryFireHeld
  if(released||(!clientState.isMobile&&!pointerLocked))primaryFireHeld=false
  else if(pressed)primaryFireHeld=true
  if(!primaryFireHeld)heldGun=''
  if(primaryFirePressed)heldGun=gunId(localPlayer??undefined)
  if(localPlayer?.alive===false){primaryFireHeld=false;return}
  if(clientState.outpostLobbyOpen||clientState.mapOpen||clientState.controlsOpen||clientState.inventoryOpen||clientState.badgesOpen||clientState.shopOpen||clientState.missionTerminalOpen)return
  if(avatar&&localPlayer?.alive&&clientState.joined&&!clientState.memoryStoryOpen&&!clientState.dataStoryOpen)collectNearbyItems(avatar.position)
  if(clientState.insideOutpost||match?.phase!=='active'){primaryFireHeld=false;return}
  if(localPlayer?.alive&&localPlayer.jetpack){
    if(requestedBoost&&localPlayer.boostId===requestedBoost){
      requestedBoost=0
      if(Date.now()-boostAt<1800)Physics.applyImpulseToPlayer(Vector3.create(0,9,0))
    }
    if(inputSystem.isTriggered(InputAction.IA_JUMP,PointerEventType.PET_DOWN)){
      const now=Date.now()
      if(now-lastJump<420){boost();lastJump=0}else lastJump=now
    }
  }
  if(localPlayer?.alive&&quickKey())return
  // v143: Decentraland's primary action is the E interaction key. Outside the safe Outpost, E reloads.
  if (inputSystem.isTriggered(InputAction.IA_PRIMARY, PointerEventType.PET_DOWN)) { reloadWeapon(); inputCooldown=.18; return }
  if(inputCooldown>0)return

  // Only live automatic pickups repeat. Discard always requires separate presses.
  const w=gunStats(localPlayer??undefined)
  const repeat=primaryFireHeld && heldGun===w.gunId && w.fireMode==='AUTO' &&
    (heldGun==='viper'||heldGun==='nova'||heldGun==='arc') && localPlayer && localPlayer[w.magazineField]>0
  if ((primaryFirePressed||repeat) && Date.now()>=reloadEnds) {
    fireWeapon()
    inputCooldown=localPlayer&&localPlayer[w.magazineField]===0 ? .12 : Math.max(.04,w.fireDelayMs/1000)
  } else if (inputSystem.isTriggered(InputAction.IA_SECONDARY, PointerEventType.PET_DOWN)) {
    // F places the currently selected building material. Left mouse remains dedicated to firing.
    deployBuild()
    inputCooldown=.18
  }
}

export function setupClient() {
  setupSessions()
  SkyboxTime.createOrReplace(engine.RootEntity, { fixedTime: 82800 })
  setupIntroCinematic()
  setupUi()
  console.log('[CLIENT] Project Exodus client booting')
  clientState.isMobile = isMobile()
  if (clientState.isMobile) {
    TouchScreenControls.setMainAction(InputAction.IA_POINTER)
    TouchScreenControls.showJoystick()
    TouchScreenControls.showCrosshair()
  }

  room.onMessage('squadDirectory',(data)=>{try {const d=JSON.parse(data.payload);clientState.squadDirectory=d.squads||[];clientState.squadPlayers=d.players||[]}catch{}})
  room.onMessage('squadInvite',(data)=>{try{clientState.squadInvite=JSON.parse(data.payload);clientState.squadOpen=true;clientState.squadFeedback='New invitation received'}catch{}})
  room.onMessage('squadStatus', (data) => {
    try { const s=JSON.parse(data.payload);clientState.squadId=s.id||'';clientState.squadLeader=s.leader||'';clientState.squadName=s.name||'';clientState.squadLeaderName=s.leaderName||'';clientState.squadMemberNames=s.memberNames||[];clientState.squadMembers=s.members||[];clientState.squadCapacity=s.capacity||4;clientState.squadOperation=s.operation||'';clientState.squadProgress=s.progress||0;clientState.squadFeedback=s.id?'Squad updated successfully':'You are not in a squad' } catch {}
  })
  room.onMessage('prestigeSync',data=>prestigeApplyServer(data.payload))
  room.onMessage('globalBoard',data=>{
    try{
      const result=JSON.parse(data.payload)
      if(result.owner===getPlayer()?.userId.toLowerCase())clientState.globalBoard=result.board??false
    }catch{clientState.globalBoard=false}
  })
  room.onMessage('operationsState', data => {try {clientState.operationsData=JSON.parse(data.payload);clientState.operationsClaimPending=false} catch {}})
  room.onMessage('serverEvent', (data) => {
    if(data.kind==='drone-alert'){clientState.droneAlert=data.text;clientState.droneAlertUntil=Date.now()+6500}
    notify(data.text, data.kind === 'round-end' ? GAME.resultsSeconds : 4)
  })
  room.onMessage('weaponFired', (data) => {
    const local=getPlayer()?.userId.toLowerCase()
    if(local&&clientState.joined&&!clientState.localSolo&&getMatchState()?.mode==='coop-bots')hearTeamShot(data,local)
    tracer(data,data.playerId.toLowerCase()===local)
    // v200: local player already predicted the presentation at mouse-down; do not replay
    // it when the authoritative network echo arrives. Remote players still receive the event.
    if(!local||data.playerId.toLowerCase()!==local)triggerAvatarWeaponFire(data.playerId)
  })
  room.onMessage('actionResult', (data) => {
    if (data.action === 'join' && (!clientState.joining || !clientState.joinAttempts)) return
    if(data.action==='operations'){clientState.operationsFeedback=data.detail;clientState.operationsClaimPending=false;notify(data.detail,4)}
    if(data.action==='squad'){clientState.squadFeedback=data.detail; if(data.ok && /joined|created|accepted/i.test(data.detail))clientState.squadInvite=null}
    if (data.action === 'join' && data.ok) {
      clientState.joined = true
      clientState.joining = false
      clientState.pendingMode = ''
      // Wait for the owner-bound progressLoaded message before saving.
    } else if (data.action === 'join' && !data.ok) {
      clientState.connectionError = data.detail || 'Could not join. Press Play to retry.'
      PointerLock.createOrReplace(engine.CameraEntity, { isPointerLocked: false })
      clientState.joined = false
      clientState.joining = false
      clientState.selectedMode = ''
      clientState.pendingMode = ''
    }
    if (data.action === 'respawn' && data.ok) {
      clientState.joined = data.detail === 'rejoin' || data.detail === 'continue'
      clientState.joining = false
      clientState.selectedMode = (data.detail === 'rejoin' || data.detail === 'continue') ? clientState.selectedMode : ''
      moveToOutpost()
    }
    if(data.action==='fire'&&data.ok)return // Effects were already played on press.
    if(data.action==='reload'&&!data.ok)reloadEnds=0
    if(data.action==='reload'&&data.ok){reloadEnds=Date.now()+RELOAD_MS;const p=getLocalPlayerState();const w=p?gunStats(p):WEAPONS['pulse-rifle'];reloadViewModel();playReloadSound(p?gunBase(gunId(p)):w.id)}
    if(data.action==='bomb'&&data.ok)throwViewModel()
    notify(data.detail, data.action === 'fire' ? 1 : 3)
  })

  setupFirstPersonViewModel(
    () => {
      const p=getLocalPlayerState()
      return p?gunId(p):'pulse-rifle'
    },
    // v163: the FPS hands/gun exist only while the Decentraland camera is actually in
    // first-person. Pressing C into Decentraland's default third-person camera hides
    // the viewmodel immediately; returning to first-person restores it.
    () => !taxiActive() && clientState.joined && getLocalPlayerState()?.alive===true && !clientState.welcomeOpen && !clientState.cinematicActive && isFirstPersonCamera() && !clientState.insideOutpost && (!clientState.scopeToggled || aimingIn()),
    () => inputSystem.isPressed(InputAction.IA_MODIFIER)&&!inputSystem.isPressed(InputAction.IA_WALK)&&!clientState.aiming
  )
  setupFirstPersonEnforcement(()=>clientState.joined&&getLocalPlayerState()?.alive===false,hasVehicleCamera,enteringVehicle)
  engine.addSystem(dt=>{
    const player=getLocalPlayerState()
    if(player?.alive===false && taxiActive()) cancelTaxi()
    updateDeathCam(player,dt)
  })
  setupAvatarWeapons()
  // v141 idle reset: do not force a looping upper-body weapon pose while the
  // player is not shooting. This leaves Decentraland's normal/default avatar
  // idle, walk and run animations in control. Shooting remains event-driven.
  lowReadyWeapon = ''
  lowReadyElapsed = 0
  setupLootVisuals(()=>{const p=getLocalPlayerState();return (kind,id)=>canCollect(kind,id,p)})
  setupSlamWarnings()
  setupBallistics()
  room.onMessage('enemyHealth',data=>reportHit(data.botId,data.hp,data.loss,data.metal))
  room.onMessage('roundImpact',impact)
  setupBombVisuals()
  setupDroneVisuals()
  setupPrestige() // v100: initialize prestige visuals and avatar-following update system
  setupTerrainFixes()
  setupBlueprint()
  setupWaterEffects()

  setupSoldierGuide()
  // Squad Operations is now available through the OPERATIONS HUD dropdown.
  setupMemoryCollectibles()
  setupCampaignPersistence()
  engine.addSystem(clientInputSystem)
  setupWorldInteractions()
  console.log('[CLIENT] Project Exodus client ready')
}
