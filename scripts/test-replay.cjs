const fs=require('fs'),assert=require('node:assert/strict')
const scene=require('../scene.json')
assert(scene.authoritativeMultiplayer)
const code=fs.readFileSync(scene.main,'utf8').split('//# sourceMappingURL')[0]
assert(code.includes('function clientInputSystem('),'Run after SDK build, before minification')
async function boot(server,preview=true){
 const services=new Proxy({},{get:()=>async()=>({data:{userId:'0x1111111111111111111111111111111111111111',displayName:'test'},realmInfo:{isPreview:preview},platform:'desktop',incomingMessages:[],events:[],isServer:server})})
 const load=new Function('require','module','exports',code.replace('room.onMessage("actionResult", (data) => {','room.onMessage("actionResult", capture = (data) => {')+`
 var capture
 return async()=>{await main()
 if(${server})return {match:MatchState.get(matchEntity),tick:serverSystem,async missions(){
  const address='0x1111111111111111111111111111111111111111'
  let p=PlayerState.getMutable(this.previewPlayer),state=MatchState.getMutable(matchEntity)
  let campaign=clientProgress.get(address)
  const check=(condition,msg)=>{if(!condition)throw Error(msg)}
  p.joined=true
  state.phase='active';state.mode='coop-bots';state.threatLevel=2
  check(isMissionUnlocked(0,[])&&!isMissionUnlocked(1,[]),'first deployment only')
  check(!isMissionUnlocked(-1,[])&&!isMissionUnlocked(.5,[])&&!isMissionUnlocked(100,[]),'invalid mission indices')
  check(!isMissionUnlocked(2,[2])&&firstUnfinishedMission([2])===0,'cannot skip a missing prerequisite')
  const legacy=progressFromPersisted({completedGeneratedMissions:[1,4],missionAcceptedIndex:4,deploymentWave:5})
  check(legacy.missionAcceptedIndex===1&&legacy.deploymentWave===2,'locked legacy save resumes at first gap')
  check(!deployBrief(address,1),'blocked deployment before previous completion')
  campaign.completedGeneratedMissions=[1]
  campaign.missionAcceptedIndex=1;activeGeneratedMissionByPlayer.set(address,1)
  p.alive=false
  serverSystem(.01)
  check(state.phase==='active'&&p.missionsCompleted===0,'wipe must wait for choice')
  restartDeployment(address,'rejoin')
  const count=activeEnemyCount()
  check(p.alive&&count>0&&state.threatLevel===2,'restart current wave')
  const first=bots.values().next().value
  BotState.getMutable(first).active=false
  p.alive=false;serverSystem(.01);restartDeployment(address,'continue')
  check(p.alive&&activeEnemyCount()===count-1,'preserve survivors')
  for(const e of bots.values())BotState.getMutable(e).active=false
  serverSystem(.01);serverSystem(.01)
  check(p.missionsCompleted===1&&campaign.missionAcceptedIndex===2,'advance exactly once')
  check(isMissionUnlocked(2,campaign.completedGeneratedMissions)&&!isMissionUnlocked(3,campaign.completedGeneratedMissions),'unlock exactly one mission')
  missionAdvanceAt=1;serverSystem(.01)
  check(state.threatLevel===3&&activeEnemyCount()>0,'next wave')
  const waveThreeCount=activeEnemyCount()
  p.joined=false
  await savePlayer(address)
  serverSystem(.01)
  check(state.phase==='lobby'&&activeEnemyCount()===0,'empty room cleared')
  clientProgress.delete(address)
  p=PlayerState.getMutable(await loadPlayer(address,'Preview'))
  campaign=clientProgress.get(address)
  startCountdown('coop-bots','normal',campaign.deploymentWave)
  state.startsAt=1;serverSystem(.01)
  check(state.threatLevel===3&&activeEnemyCount()===waveThreeCount&&campaign.missionAcceptedIndex===2&&p.materials===77,'restore exact wave, mission and inventory')
  const ids=()=>Array.from(bots.keys())
  const old=ids()
  handleSceneSession(address,'first')
  handleSceneSession(address,'first')
  check(ids()[0]===old[0],'retry must not reset the wave')
  handleSceneSession(address,'new')
  check(ids().length===waveThreeCount&&!ids().some(id=>old.includes(id)),'scene reload replaces every enemy')
  check(!deployBrief(address,3),'locked after reload')
  const before=ids()
  check(deployBrief(address,1)&&state.threatLevel===2&&campaign.missionAcceptedIndex===1,'new mission changes stage')
  check(!ids().some(id=>before.includes(id)),'new mission replaces enemies')
  const replay=ids()
  check(deployBrief(address,1)&&ids().length===replay.length&&!ids().some(id=>replay.includes(id)),'same mission full restart')
  state.threatLevel=GAME.totalMissions
  for(const e of bots.values())BotState.getMutable(e).active=false
  serverSystem(.01);missionAdvanceAt=1;serverSystem(.01)
  check(state.phase==='results','finish round')
  state.endsAt=1;serverSystem(.01)
  check(state.phase==='countdown','restart after final mission')
  state.startsAt=1;serverSystem(.01)
  check(state.phase==='active'&&activeEnemyCount()>0,'new round')
  p.joined=false;serverSystem(.01)
  check(state.phase==='lobby'&&!missionAdvanceAt,'empty room cleanup')
  p.joined=true;startCountdown('coop-bots','normal');state.startsAt=1;serverSystem(.01)
  check(state.phase==='active'&&p.alive&&activeEnemyCount()>0&&p.materials===77,'redeployment')
  for(const e of [...bots.values()])clearEnemy(e)
  const avatar=getAvatar(address),point=(x,z,y=1.2)=>({x,y,z})
  Transform2.createOrReplace(avatar,{position:point(202,200)})
  const pose=Transform2.getMutable(avatar)
  pose.position=point(120,380,1.5)
  p.buildStock=0
  handleBuild(address,'wall',124,0,380,90)
  check(!builds.size,'building needs mission stock')
  const sites=Array.from(loot.entries())
  const pickups=kind=>sites.filter(([,e])=>LootState.getOrNull(e)?.kind===kind)
  const kits=pickups('build-kit')
  check(kits.length>=7,'enough kits on map')
  const collect=([id,e])=>{pose.position={...Transform2.get(e).position};collectNearbyLoot(address,id)}
  const snapshot={...p}
  check(pickups('petrol').length===14,'vehicle fuel caches')
  collect(pickups('petrol')[0])
  check(p.petrol===560,'picked up 200m vehicle fuel')
  for(const name of ['viper','spectre','nova','talon','arc','rail-pistol','scattergun','pulse-rifle']){
   const ammo=({'pulse-rifle':'rifle','rail-pistol':'pistol','scattergun':'shotgun'})[name]||name
   const outdoor=([id])=>id.startsWith('room--1-')
   const weapon=pickups('gun-'+name).find(outdoor),reserve=pickups('ammo-'+ammo).find(outdoor)
   check(weapon&&reserve,'distributed drops '+name)
   Object.assign(p,snapshot,{equippedWeapon:'pulse-rifle',gunRifle:'empty',gunPistol:'empty',gunShotgun:'empty',magazineRifle:0,magazinePistol:0,magazineShotgun:0,ammoRifle:0,ammoPistol:0,ammoShotgun:0})
   collect(weapon)
   check(p.gunRifle===name && p.magazineRifle>0,'equip '+name)
   collect(reserve)
   check(p.ammoRifle>0,'reserve '+name)
  }
  await savePlayer(address)
  check(previewSaves.get(address).loadout.gunRifle==='pulse-rifle','equipped gun saved')
  console.log('Fresh inventory, eight distributed gun pickups, matching ammo, saved weapon and vehicle fuel passed')
  const oldWall=crossesWall
  crossesWall=()=>false
  const key=missionKey(address)
  for(const site of kits.slice(0,7)){collect(site);collect(site)}
  check(p.buildStock===6&&p.missionParts===6,'six per mission')
  collect(pickups('jetpack')[0])
  check(p.jetpack&&p.gas===60,'jetpack')
  pose.position=point(120,380)
  jetBoost(address,12);jetBoost(address,13)
  check(p.gas===50&&p.boostId===12,'boost cooldown')
  collect(pickups('gas')[0])
  check(p.gas===90,'gas pickup')
  await savePlayer(address)
  check(previewSaves.get(address).loadout.buildStock===6,'stored build stock')
  activeGeneratedMissionByPlayer.set(address,(Number(key)+1)%100);syncParts(address)
  collect(kits[0]);check(p.buildStock===7&&p.missionParts===1,'new mission')
  activeGeneratedMissionByPlayer.set(address,Number(key));syncParts(address)
  collect(kits[6]);check(p.buildStock===7&&p.missionParts===6,'mission replay cap')
  crossesWall=oldWall
  pose.position=point(120,380,1.5)
  for(let style=0;style<3;style++)for(const kind of ['wall','platform']){
    handleBuild(address,kind,124,0,380,90,style)
    check(p.buildStock===6&&GltfContainer2.get([...builds.values()][0]).src.includes(['Yard','Concrete','Ruined'][style]),'design and debit')
    handleBuild(address,'undo',0,0,0,0)
    check(p.buildStock===7,'kit refund')
  }
  p.researchLevel=0;p.buildStock=30
  console.log('Mission cap, replay protection, stock save, designs, refunds, jetpack and gas passed')
  handleBuild(address,'platform',124,1,380,0)
  check(!builds.size,'unsupported floor blocked')
  handleBuild(address,'wall',124,0,380,90)
  handleBuild(address,'wall',124,0,380,90)
  check(builds.size===1,'wall placed and duplicate rejected')
  handleBuild(address,'platform',124,1,380,0)
  check(builds.size===2,'upper storey supported')
  handleBuild(address,'undo',0,0,0,0)
  check(builds.size===1,'undo latest piece')
  const funds=p.materials
  handleBuild(address,'bench',124,0,380,0)
  check(builds.size===1&&!p.researchLevel,'research locked')
  handleBuild(address,'platform',124,0,380,0)
  check(p.researchLevel===1,'base research')
  handleBuild(address,'bench',124,0,380,0)
  check(builds.size===3,'desk on own floor')
  handleBuild(address,'forge',0,0,0,0)
  check(!p.workshopGun,'outside desk range')
  pose.position=point(123,380,1.7)
  handleBuild(address,'forge',0,0,0,0)
  check(p.workshopGun===p.equippedWeapon&&p.materials===funds-10,'workshop upgrade')
  handleBuild(address,'platform',128,0,380,0)
  handleBuild(address,'chair',128,0,380,0)
  check(p.materials===funds-12&&builds.size===5,'craft chair')
  handleBuild(address,'undo',0,0,0,0)
  check(p.materials===funds-10,'chair refund')
  handleBuild(address,'bed',128,0,380,0)
  check(p.materials===funds-14&&builds.size===5,'craft bed')
  for(let level=1;level<6;level++){
    pose.position=point(120,380,1.5+(level-1)*3.2)
    if(level>1)handleBuild(address,'wall',124,level-1,380,90)
    handleBuild(address,'platform',124,level,380,0)
    check(builds.size===4+level*2,'supported floor '+level)
  }
  handleBuild(address,'platform',124,6,380,0)
  check(builds.size===14,'level cap')
  p.workshopGun='';p.materials=funds
  console.log('Research, desk range, MK II, chair and six levels passed')
  pose.position=point(202,200)
  console.log('Yard placement, overlap, support and undo passed')
  function enemy(kind){
    removeDynamicEntities()
    spawnBot(0,kind,1)
    const e=bots.values().next().value
    const t=Transform2.getMutable(e),b=BotState.getMutable(e)
    t.position=point(200,200,b.airborne?7:1.2)
    b.aiState='chase'
    return {e,b,t}
  }
  const wall=crossesWall
  try{
    crossesWall=()=>false
    const {e,b,t}=enemy('standard-mutant')
    const shield=p.shield
    updateBots(.033)
    check(swings.has(e)&&p.shield===shield,'windup precedes damage')
    pose.position=point(200,202)
    swings.get(e).at=Date.now()
    updateBots(.033)
    check(p.shield===shield&&!swings.has(e),'sidestep avoids strike')
    followThrough.delete(e);b.attackReadyAt=0;updateBots(.033);swings.get(e).at=Date.now()
    crossesWall=()=>true;updateBots(.033)
    check(p.shield===shield,'cover blocks melee')
    crossesWall=()=>false;followThrough.delete(e);b.attackReadyAt=0;updateBots(.033);swings.get(e).at=Date.now();updateBots(.033)
    check(p.shield<shield,'standing in melee arc takes damage')
    pose.position=point(200,208)
    const king=enemy('king-mutant')
    faceGroundEnemyToPlayer(king.t,pose.position)
    updateBots(.033)
    check(rushes.has(king.e)&&king.t.position.z===200,'king telegraphs charge')
    pose.position=point(204,208)
    check(rushes.get(king.e).aim.x===200,'charge aim is locked')
    const drone=enemy('attack-drone')
    crossesWall=()=>true;updateBots(.033)
    check(!projectiles.size,'drone respects cover')
    crossesWall=()=>false;updateBots(.033)
    check(projectiles.size===1&&drone.t.position.z!==200,'drone strafes and shoots')
    check(drone.b.attackReadyAt-Date.now()>1100,'attack drone cooldown')
    drone.b.attackReadyAt=0
    nextDroneVolley.set(address,Date.now()+300)
    updateBots(.033)
    check(projectiles.size===1,'second drone cannot stack a shot')
    nextDroneVolley.set(address,0)
    updateBots(.033)
    check(projectiles.size===2,'drone fires after the shared cooldown')
    check(!swings.size&&!rushes.size,'reset clears pending attacks')
    const [missile,shotInfo]=projectiles.entries().next().value
    check(shotInfo.shooter===drone.b.botId,'drone ID retained on projectile')
    const hpBefore=p.hp,shieldBefore=p.shield
    resetPressure(address);p.hp=1;p.shield=0
    Transform2.getMutable(missile).position=point(pose.position.x,pose.position.z,pose.position.y+.8)
    updateProjectiles(.001)
    check(!p.alive&&p.deathCause==='drone'&&p.deathSource===drone.b.displayName&&Math.abs(p.deathFocus.y-shotInfo.origin.y)<.01,'drone death attribution')
    p.alive=true;p.hp=hpBefore;p.shield=shieldBefore;resetPressure(address)
    console.log('Lethal drone shot and camera target passed')
    const officeBlock=city.findIndex(q=>q.x===190&&q.z===206)
    pose.position=point(190,212,1.53)
    p.equippedWeapon='pulse-rifle';p.magazineRifle=20
    handleFire(address,0,0,-1);advanceRounds(.02)
    check(damaged.has(officeBlock)&&!rounds.size,'officeBlock stops fire')
    lastShotAt.delete(address)
    const charge=engine.addEntity()
    Transform2.create(charge,{position:point(184.8,206,2)})
    BombState.create(charge,{bombId:'test',phase:'thrown',ownerId:address})
    explodeBomb(charge,BombState.getMutable(charge))
    check(demolished.has(officeBlock)&&state.destroyedCity.split(',').includes(String(officeBlock)),'blast replication')
    engine.removeEntity(charge)
    const pane=city.findIndex(q=>q.kind==='Screen')
    damageMetro(pane,22)
    check(demolished.has(pane),'glass shatters')
    console.log('Office block impact, blast replication and glass passed')
    const dummy=enemy('standard-mutant')
    pose.position=point(200,210,1.53)
    p.equippedWeapon='pulse-rifle';p.magazineRifle=20
    const events=[]
    const originalSend=room.send
    room.send=async(k,data)=>events.push({k,data})
    try{
     const hp=dummy.b.hp
     handleFire(address,0,0,-1)
     check(rounds.size===1&&dummy.b.hp===hp,'bullet must travel before damage')
     advanceRounds(.02)
     check(rounds.size===1&&dummy.b.hp===hp,'bullet hit too soon')
     advanceRounds(.07)
     check(!rounds.size&&hp-dummy.b.hp===44,'double headshot damage')
     const hit=events.find(m=>m.k==='roundImpact').data
     check(hit.part==='head'&&hit.critical&&hit.position.z>200&&hit.position.z<200.3,'impact location')
     dummy.b.hp=1
     lastShotAt.delete(address)
     handleFire(address,0,0,-1);advanceRounds(.1)
     check(!dummy.b.active&&events.filter(m=>m.k==='roundImpact').at(-1).data.sever,'lethal headshot detaches head')
     lastShotAt.delete(address)
     handleFire(address,0,0,-1)
     removeDynamicEntities()
     check(!rounds.size,'discard rounds on reset')
    }finally{room.send=originalSend}
    console.log('Server bullet travel, critical damage, hit position and dismemberment passed')
    console.log('Melee dodge, cover, king charge, drone movement and attack cleanup passed')
  }finally{crossesWall=wall}
  check(demolished.size>0,'wrecks persist during round')
  beginRound('coop-bots',1)
  check(!demolished.size&&!damaged.size&&!state.destroyedCity,'restore structures on new round')
  console.log('Mission failure, continue, restart, completion and redeployment passed')
 },async exercise(){
  const wallet='0x1111111111111111111111111111111111111111'
  const avatar=engine.addEntity()
  PlayerIdentityData2.create(avatar,{address:wallet,isGuest:false})
  openSave=async()=>{throw Error('Cloud unavailable')}
  queueSave=()=>{throw Error('Unexpected cloud write')}
  const id=await loadPlayer(wallet,'Preview')
  const fresh=PlayerState.getMutable(id)
  if(fresh.gunRifle!=='pulse-rifle'||fresh.gunShotgun!=='scattergun'||fresh.gunPistol!=='rail-pistol'||fresh.magazineRifle!==30||fresh.magazinePistol!==12||fresh.magazineShotgun!==8||fresh.ammoPistol||fresh.ammoShotgun||
     fresh.bombs||fresh.medkits||fresh.water||fresh.shieldCells||fresh.ammoRifle||fresh.materials)throw Error('Unexpected starting equipment')
  PlayerState.getMutable(id).materials=77
  PlayerState.getMutable(id).buildStock=3
  partsByPlayer.set(wallet,{'87':['42']})
  await savePlayer(wallet)
  const testSave=previewSaves.get(wallet).loadout
  testSave.magazineRifle=2
  const resumed=await loadPlayer(wallet,'Preview')
  if(PlayerState.get(resumed).magazineRifle!==2)throw Error('Free ammo repeated')
  console.log('Three starter magazines, no refill on rejoin passed')
  delete testSave.inventoryVersion
  Object.assign(testSave,{gunRifle:'viper',magazineRifle:12,medkits:3})
  const next=await loadPlayer(wallet,'Preview')
  if(PlayerState.get(next).gunRifle!=='empty'||PlayerState.get(next).medkits)throw Error('test gear carried over')
  await savePlayer(wallet)
  const migrated=previewSaves.get(wallet).loadout
  if(migrated.inventoryVersion!==2||migrated.previousInventory?.gunRifle!=='viper'||migrated.previousInventory.medkits!==3)throw Error('legacy items not archived')
  if(PlayerState.get(next).buildStock!==3||partsByPlayer.get(wallet)['87'][0]!=='42')throw Error('rejoin lost materials')
  this.previewPlayer=next
  return PlayerState.get(next).materials
 }}
 const sent=[]
 let player,match
 getLocalPlayerState=()=>player
 getMatchState=()=>match
 isStateSyncronized=()=>!!match
 room.send=async(kind,data)=>sent.push({kind,data})
 return {visuals(){
  const origin={x:200,y:2.5,z:200},direction={x:0,y:0,z:1},body={x:200,y:1.2,z:210}
  Transform2.createOrReplace(engine.CameraEntity,{position:origin})
  blast(origin)
  if(debris.length<60)throw Error('missing particles')
  animateBlast(.1);animateBlast(6)
  if(debris.length)throw Error('particle leak')


  const wall=crossesWall
  const e=engine.addEntity()
  try{
   crossesWall=()=>false
   clientState.joined=true;clientState.insideOutpost=false
   Transform2.create(e,{position:body})
   BotState.create(e,{active:true,variant:'standard-mutant',botId:'target'})
   Transform2.createOrReplace(engine.PlayerEntity,{position:{...body}})
   const victim={alive:true,joined:true,deaths:1,deathCause:'drone',deathSource:'Scout Drone',deathFocus:{x:205,y:7,z:210}}
   for(const mode of ['skip','timeout','respawn']){
    victim.alive=true;updateDeathCam(victim,.016)
    victim.alive=false;updateDeathCam(victim,.016)
    const cam=MainCamera2.get(engine.CameraEntity).virtualCameraEntity
    if(!shot.active||!cam||!shot.hint.includes('drone core')||!deathView())throw Error('death cam start')
    const before=Transform2.get(cam).position.y
    updateDeathCam(victim,.5)
    if(Transform2.get(cam).position.y<=before)throw Error('camera did not rise')
    if(mode==='skip')skipDeathCam()
    if(mode==='timeout')updateDeathCam(victim,3.1)
    if(mode==='respawn'){victim.alive=true;updateDeathCam(victim,.016)}
    if(shot.active||MainCamera2.get(engine.CameraEntity).virtualCameraEntity===cam||Transform2.has(cam))throw Error('death camera leaked')
   }
   console.log('Death camera, drone hint, skip, timeout and respawn passed')
   const drone=BotState.getMutable(e)
   drone.family='drone';drone.variant='attack-drone';drone.maxHp=100;drone.hp=100;drone.attackReadyAt=0
   Transform2.getMutable(e).position.y=8
   droneVisualSystem(.016)
   const visual=visuals3.get('target')
   if(!visual||effects2.length)throw Error('healthy drone visual')
   drone.hp=22;drone.aiState='attack';drone.attackReadyAt=42
   droneVisualSystem(.016)
   for(const kind of ['arc','smoke','spark','flash'])if(!effects2.some(f=>f.kind===kind))throw Error('missing drone '+kind)
   if(!visual.kick)throw Error('drone recoil')
   drone.active=false
   droneVisualSystem(1/60)
   if(!effects2.some(f=>f.kind==='fire'))throw Error('no airborne explosion')
   BotState.deleteFrom(e) // Simulate wave cleanup while the model is falling.
   for(let frame=0;frame<90&&visual.fall<1;frame++)droneVisualSystem(1/60)
   if(!effects2.some(f=>f.kind==='wave'))throw Error('no impact wave')
   if(visual.fall!==1||Transform2.has(visual.model))throw Error('drone crash')
   for(let frame=0;frame<150;frame++)droneVisualSystem(1/60)
   if(effects2.length)throw Error('effects leaked')
   console.log('Drone damage, electrical arcs, recoil, smoke, crash and cleanup passed')
   if(typeof refreshMasks!=='undefined')throw Error('colored markers still enabled')
   for(const weapon of ['pulse-rifle','rail-pistol','scattergun']){
    const sequence=predictShot(origin,direction,weapon),shot=flights.get(-sequence)
    if(!shot)throw Error('prediction missing')
    advanceTracers(.016)
    tracer({id:46,origin,direction,weapon,sequence},true)
    if(flights.size!==1||flights.get(46)!==shot||!shot.age)throw Error('duplicate tracer')
    impact({id:46,position:{...origin,z:220},direction,variant:'',part:'wall',critical:false,sever:false,body,yaw:0})
    if(!shot.hit||particles.size)throw Error('early impact')
    advanceTracers(.03)
    if(Transform2.get(shot.e).scale.z>1.49)throw Error('beam instead of tracer')
    advanceTracers(.25)
    if(flights.size||!particles.size)throw Error('missing synchronized hit')
    for(const particle of particles.keys())engine.removeEntity(particle)
    particles.clear()
   }
   console.log('Predicted shots, network deduplication, short trails and impact timing passed')
   tracer({id:45,origin,direction,weapon:'pulse-rifle'},true)
   if(!flights.has(45))throw Error('missing tracer')
   impact({id:45,position:body,direction,variant:'standard-mutant',part:'leftLeg',critical:false,sever:true,body,yaw:0})
   advanceTracers(.15)
   if(!particles.size||!corpses.size)throw Error('missing impact effects')
  }finally{
   crossesWall=wall;clientState.joined=false;clientState.insideOutpost=true
   engine.removeEntity(e)
  }
 },key(n){
  const original=inputSystem.isTriggered
  try{inputSystem.isTriggered=k=>k===InputAction['IA_ACTION_'+(n+2)];return quickKey()}
  finally{inputSystem.isTriggered=original}
 },taxiHUD,deathView,cabControls,shot,quickbar,updateMenuFeedback,storyPage,s:clientState,hud,lobby,elimination,requestRespawn,sent,result:capture,
 tick:()=>clientInputSystem(.016),connect:()=>{match={heartbeat:Date.now(),round:1,phase:'active',announcement:''}},
 player:p=>{player=p},finishIntroCinematic}
 }`)
 const mod={exports:{}}
 return load(()=>services,mod,mod.exports)()
}
async function run(){
 const server=await boot(true)
 assert.equal(server.match.phase,'lobby')
 assert(server.match.heartbeat)
 assert.equal(await server.exercise(),77)
 await server.missions()
 const live=await boot(true,false)
 await assert.rejects(live.exercise(),/Cloud unavailable/)
 console.log('Preview rejoin and live cloud protection passed')
 for(const mobile of [false,true]){
 const c=await boot(false),s=c.s
 c.visuals()
 s.welcomeOpen=false;s.isMobile=mobile
 const buttons=node=>!node?.props?[]:[...(node.props.onMouseDown?[node.props]:[]),...[node.props.children].flat(3).flatMap(buttons)]
 const labels=node=>!node?.props?[]:[node.props,...[node.props.children].flat(3).flatMap(labels)]
 const values=node=>labels(node).map(p=>p.value)
 Object.assign(c.cabControls,{name:'Taxi',phase:'drive',speed:32,fuel:214})
 const dash=c.taxiHUD()
 assert(values(dash).includes('214 m')&&values(dash).includes('32 KM/H'))
 assert.equal(buttons(dash).length,mobile?5:1)
 if(mobile){
   const gas=buttons(dash).find(p=>p.onMouseUp&&values({props:p}).includes('GAS'))
   gas.onMouseDown();assert.equal(c.cabControls.throttle,1)
   gas.onMouseUp();assert.equal(c.cabControls.throttle,0)
 }
 c.cabControls.fuel=0
 assert(values(c.taxiHUD()).includes('REFUEL'))
 Object.assign(c.cabControls,{passenger:true,count:4})
 const riderHud=c.taxiHUD()
 assert(values(riderHud).includes('PASSENGER   4/4'))
 assert.equal(buttons(riderHud).length,1)
 assert(!values(riderHud).includes('GAS'))
 Object.assign(c.cabControls,{passenger:false,count:1,phase:''})
 Object.assign(c.shot,{source:'King Mutant',hint:'Move sideways',active:true,progress:.5})
 const replay=c.deathView()
 assert(values(replay).includes('KING MUTANT')&&values(replay).includes('Move sideways'))
 buttons(replay).find(p=>p.value==='SKIP DEATH CAM').onMouseDown()
 assert(!c.shot.active)
 console.log(mobile?'Mobile':'Desktop','vehicle and death HUD passed')
 const modes=()=>buttons(c.lobby())
 const marker=p=>[p.children].flat().filter(Boolean)[0]?.props
 const layers=p=>[marker(p)?.children].flat(4).filter(Boolean).map(n=>n.props)
 const moving=p=>layers(p).length===11
 assert(moving(modes()[0])&&!marker(modes()[1])&&moving(modes()[2]))
 const before=layers(modes()[2])[1].uiTransform.position.left
 c.updateMenuFeedback(.06)
 assert.notEqual(layers(modes()[2])[1].uiTransform.position.left,before)
 assert(layers(modes()[2]).every(p=>p.uiTransform.pointerFilter==='none'))
 assert(parseFloat(modes()[2].uiTransform.position.top)>88)
 assert(parseFloat(modes()[2].uiTransform.position.top)+parseFloat(modes()[2].uiTransform.height)<98)
 modes()[2].onMouseEnter()
 if(!mobile)assert(moving(modes()[2]))
 modes()[2].onMouseLeave()
 for(const i of [1,0]){
  modes()[i].onMouseEnter()
  if(!mobile)assert.equal(layers(modes()[i]).length,1)
  modes()[i].onMouseDown()
  assert(moving(modes()[i]))
  modes()[i].onMouseLeave()
  for(let frame=0;frame<600;frame++)c.updateMenuFeedback(1/60)
  assert(!s.joined&&!s.joining&&!s.cinematicActive&&!s.selectedMode&&!s.pendingMode)
  assert(!c.sent.some(msg=>msg.kind==='joinMatch'))
  assert(moving(modes()[i]))
  assert(!marker(modes()[1-i]))
 }
 for(const src of ['memory','ram']){
  let count=0
  const button=()=>buttons(c.storyPage(src,()=>count++))[0]
  assert(moving(button()))
  button().onMouseDown();button().onMouseDown()
  assert(moving(button()))
  c.updateMenuFeedback(.15)
  assert.equal(count,1)
 }
 let launches=0
 const play=()=>{c.lobby().props.children.flat().filter(Boolean).at(-1).props.onMouseDown();c.updateMenuFeedback(.15);assert.equal(s.cinematicActive,launches++===0);c.finishIntroCinematic()}
 play()
 s.joinStartedAt-=15000;c.tick()
 assert(s.joining&&!s.localSolo&&!s.joined&&c.hud())
 s.joinStartedAt-=16000;c.tick()
 assert(!s.joining&&s.connectionError&&c.lobby())
 c.result({action:'join',ok:true,detail:'late'})
 assert(!s.joined)
 c.connect()
 play();c.tick();c.result({action:"join",ok:false,detail:"Save unavailable"})
 assert(c.lobby()&&s.connectionError&&!s.joined)
 for(const choice of ['continue','rejoin','outpost','outpost']){
 if(!s.joined){
 play();c.tick()
 assert.equal(c.sent.at(-1).kind,'joinMatch')
 assert.equal(c.sent.at(-1).data.mode,'coop-bots')
 c.player({alive:true,joined:true})
 c.result({action:'join',ok:true,detail:'Ready'})
 }
 assert(s.joined&&!s.localSolo)
 c.player({alive:true,joined:true,bombs:2})
 for(const [i,item] of ['bomb','medkit','water','shield-cell','life-credit'].entries()){
   const slot=buttons(c.quickbar())[i+3]
   slot.onMouseDown()
   assert.equal(c.sent.at(-1).kind,i?'useItem':'throwBomb')
   if(i)assert.equal(c.sent.at(-1).data.item,item)
   assert.equal(s.quickPressed,i+4)
   const count=c.sent.length
   if(i)continue
   assert(c.key(4))
   assert.equal(c.sent.length,count+1)
   assert.equal(c.sent.at(-1).kind,i?'useItem':'throwBomb')
   if(i)assert.equal(c.sent.at(-1).data.item,item)
 }
 s.insideOutpost=false;c.player({alive:false,joined:true})
 assert(c.elimination())
 const option=['continue','rejoin','outpost'].indexOf(choice)
 const choiceButton=()=>buttons(c.elimination())[option]
 choiceButton().onMouseEnter()
 if(!mobile)assert(moving(choiceButton()))
 choiceButton().onMouseDown()
 assert(moving(buttons(c.elimination())[option]))
 c.updateMenuFeedback(.15)
 assert.deepEqual(c.sent.at(-1),{kind:'respawnPlayer',data:{choice}})
 c.player({alive:true,joined:choice!=='outpost'})
 c.result({action:'respawn',ok:true,detail:choice})
 assert.equal(s.joined,choice!=='outpost')
 assert(!c.elimination()&&c.hud())
 if(choice==='continue'){
 s.heartbeatObservedAt-=9000;c.tick();assert(s.joining&&!s.joined)
 s.lastHeartbeat=-1;c.tick();assert.equal(c.sent.at(-1).kind,'joinMatch')
 c.result({action:'join',ok:true,detail:'Reconnected'})
 }
 }
 modes()[1].onMouseDown()
 modes()[1].onMouseLeave()
 c.updateMenuFeedback(.2)
 assert(moving(modes()[1])&&!s.joining)
 play();c.tick()
 assert.equal(c.sent.at(-1).data.mode,'pvp')
 console.log(mobile?'mobile':'desktop','timeout, reconnect and replay passed')
 }
}
run().then(()=>process.exit(0)).catch(e=>{console.error(e.stack);process.exit(1)})
