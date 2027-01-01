import ReactEcs,{Label,UiEntity} from '@dcl/sdk/react-ecs'
import {ColliderLayer,Entity,InputAction,InputModifier,MainCamera,MeshCollider,PointerLock,Transform,VirtualCamera,engine,pointerEventsSystem} from '@dcl/sdk/ecs'
import {Color4,Quaternion,Vector3} from '@dcl/sdk/math'
import {movePlayerTo} from '~system/RestrictedActions'
import {clientState as s} from './state'
import {coopSessions as net,startCoopSession,joinCoopSession} from './sessions'
import {getLocalPlayerState,requestMission,selectWeapon} from './setup'
import {firstUnfinishedMission,isMissionUnlocked} from '../shared/missionLocks'
import {GENERATED_MISSIONS as missions} from '../shared/generatedMissions'
import type {MissionId,WeaponId} from '../shared/config'
import {gunStats} from '../shared/arsenal'
import {gunArt} from './gunVisuals'
import {playUiSelectSound,playUiHoverSound} from './audio'
import {taxiActive} from './taxiDrive'
import {steel} from './steelHud'

let camera:Entity|undefined
let selected=0,roomIndex=0,hover='',detail='',waiting=false,prompted=false
type Pct=`${number}%`
const slots:WeaponId[]=['pulse-rifle','rail-pistol','scattergun']
const number=(i:number)=>('00'+(i+1)).slice(-3)
function close(){
 if(camera!==undefined){
  if(MainCamera.getOrNull(engine.CameraEntity)?.virtualCameraEntity===camera)
   MainCamera.getMutable(engine.CameraEntity).virtualCameraEntity=undefined
  engine.removeEntity(camera)
  InputModifier.deleteFrom(engine.PlayerEntity)
  camera=undefined
 }
 s.outpostLobbyOpen=false
 waiting=false
 hover=''
 PointerLock.createOrReplace(engine.CameraEntity,{isPointerLocked:!s.isMobile})
}
function open(){
 if(!s.joined||s.joining||s.welcomeOpen||s.cinematicActive||!s.insideOutpost||taxiActive()||s.outpostLobbyOpen||
    s.inventoryOpen||s.shopOpen||s.missionTerminalOpen||s.badgesOpen||s.mapOpen||s.controlsOpen||s.squadOpen||
    getLocalPlayerState()?.alive===false||InputModifier.has(engine.PlayerEntity))return
 selected=firstUnfinishedMission(s.completedGeneratedMissions)
 roomIndex=0
 detail=''
 net.error=''
 s.outpostLobbyOpen=true
 s.scopeToggled=false
 camera=engine.addEntity()
 Transform.create(camera,{position:Vector3.create(96,2.25,109.4)})
 VirtualCamera.create(camera,{})
 MainCamera.createOrReplace(engine.CameraEntity,{virtualCameraEntity:camera})
 InputModifier.create(engine.PlayerEntity,{mode:InputModifier.Mode.Standard({disableWalk:true,disableJog:true,disableRun:true,disableJump:true,disableDoubleJump:true,disableGliding:true})})
 PointerLock.createOrReplace(engine.CameraEntity,{isPointerLocked:false})
 const facing=Vector3.create(96,2.25,108.5)
 void movePlayerTo({newRelativePosition:Vector3.create(96,1.25,112),avatarTarget:facing,cameraTarget:facing}).catch(()=>{})
}
export function setupOutpostLobby(){
 const pad=engine.addEntity()
 Transform.create(pad,{position:Vector3.create(96,1.19,112),scale:Vector3.create(4,.1,4)})
 MeshCollider.setCylinder(pad,.5,.5,ColliderLayer.CL_POINTER)
 for(const button of [InputAction.IA_POINTER,InputAction.IA_PRIMARY])
  pointerEventsSystem.onPointerDown({entity:pad,opts:{button,hoverText:'Open Outpost Lobby',maxDistance:7}},open)
 engine.addSystem(()=>{
  if(!net.choosing)prompted=false
  if(net.choosing&&!prompted){open();prompted=s.outpostLobbyOpen}
  if(camera===undefined)return
  if(!s.outpostLobbyOpen||!s.joined||!s.insideOutpost||taxiActive()||getLocalPlayerState()?.alive===false){close();return}
  if(waiting&&!net.pending){
   waiting=false
   if(!net.error){close();return}
  }
  const player=Transform.getOrNull(engine.PlayerEntity)
  if(!player)return
  const forward=Vector3.rotate(Vector3.Forward(),player.rotation)
  const t=Transform.getMutable(camera)
  t.position=Vector3.add(player.position,Vector3.create(forward.x*2.55,1.13,forward.z*2.55))
  t.rotation=Quaternion.lookRotation(Vector3.create(-forward.x,-.09,-forward.z))
 })
}

const white=Color4.White(),gold=Color4.fromHexString('#ffcd50ff'),cyan=Color4.fromHexString('#31ecffff')
export function outpostLobby(missionId:(place:string)=>MissionId){
 const p=getLocalPlayerState()
 const rooms=net.rooms.filter(r=>r.id!==net.current)
 const listing=rooms.length?rooms[roomIndex%rooms.length]:undefined
 const coop=s.selectedMode==='coop-bots'||net.choosing
 const pos=(x:number,y:number,w:number,h:number)=>({positionType:'absolute' as const,position:{left:x/16.72+'%' as `${number}%`,top:y/9.41+'%' as `${number}%`},width:w/16.72+'%' as `${number}%`,height:h/9.41+'%' as `${number}%`,pointerFilter:'none' as const})
 const label=(value:string,x:number,y:number,w:number,h:number,size=19,color=white)=>
  <Label value={value} textAlign="middle-center" color={color} fontSize={size} uiTransform={pos(x,y,w,h)}/>
 // Keep interaction bounds invisible. The light follows the bevel in the underlying artwork.
 const hit=(key:string,x:number,y:number,w:number,h:number,run:()=>void,active=false,shape='line',linked='')=>{
  const focus=hover===key||!!linked&&hover===linked
  const trim=shape+(active?'-on':'')
  return <UiEntity key={key} uiTransform={{...pos(x,y,w,h),pointerFilter:'block'}}
   uiBackground={{color:Color4.create(0,0,0,0)}}
   onMouseEnter={()=>{hover=key;playUiHoverSound()}} onMouseLeave={()=>{if(hover===key)hover=''}}
   onMouseDown={()=>{playUiSelectSound();run()}}>
   {(focus||active)&&<UiEntity uiTransform={{positionType:'absolute',position:{left:(-600/w+'%') as Pct,top:(-600/h+'%') as Pct},
    width:((100+1200/w)+'%') as Pct,height:((100+1200/h)+'%') as Pct,pointerFilter:'none'}}
    uiBackground={{texture:{src:'Images/ui/lobby-'+trim+'.png'},textureMode:'stretch',color:Color4.create(1,1,1,focus?1:.89)}}/>}
  </UiEntity>
 }
 const icon=(src:string,x:number,y:number,w:number,h:number)=>src?<UiEntity uiTransform={pos(x,y,w,h)} uiBackground={{texture:{src},textureMode:'stretch'}}/>:null
 const terminal=(i:number)=>{
  s.missionTerminalSelected=i
  s.missionTerminalPage=Math.floor(i/8)
  close()
  s.missionTerminalOpen=true
 }
 const backpack=()=>{close();s.inventoryOpen=true}
 const items:[string,string,number,string][]=[
  ['BOMB','loot-bomb',p?.bombs??0,'Slot 4   /   Throw a bomb in combat'],
  ['MEDKIT','loot-medkit',p?.medkits??0,'Slot 5   /   Restore health'],
  ['WATER','loot-water',p?.water??0,'Slot 6   /   Restore stamina'],
  ['SHIELD','loot-shield',p?.shieldCells??0,'Slot 7   /   Recharge shields'],
  ['LIFE','ui/health',p?.lifeCredits??0,'Slot 8   /   Extra life'],
  ['BUILD KITS','loot-buildkits',p?.buildStock??0,'Base Island   /   Research level '+(p?.researchLevel??0)],
  ['JETPACK','loot-jetpack',Number(p?.jetpack??false),'Requires jet fuel to boost'],
  ['JET FUEL','loot-jetfuel',p?.gas??0,'Fuel for jetpack boosts'],
  ['PETROL','loot-petrol',Math.floor(p?.petrol??0),'Vehicle range   /   Refuels automatically']
 ]
 const start=()=>{
  if(net.pending||!isMissionUnlocked(selected,s.completedGeneratedMissions))return
  if(coop){startCoopSession(selected);waiting=true}
  else{requestMission(missionId(missions[selected].place),selected);close()}
 }
 const status=net.pending?'CONTACTING SQUAD...':net.error||detail
 return <UiEntity uiTransform={{width:'100%',height:'100%',pointerFilter:'block'}} uiBackground={{texture:{src:'Images/ui/outpost-lobby.png'},textureMode:'stretch'}}>
  {hit('close',1518,9,141,39,close,false,'close')}
  <UiEntity uiTransform={pos(705,60,262,48)} uiBackground={steel}/>
  {label(p?.displayName||'EXODUS SOLDIER',705,60,262,48,23)}
  {hit('missions',20,120,430,55,()=>terminal(selected))}
  {hit('campaign',20,481,275,52,()=>terminal(selected))}
  {label('<',303,486,66,44,26,selected?white:gold)}
  {label('>',380,486,66,44,26,white)}
  {hit('previous',303,486,66,44,()=>{selected=Math.max(0,selected-1);detail=''})}
  {hit('next',380,486,66,44,()=>{
    if(isMissionUnlocked(selected+1,s.completedGeneratedMissions)){selected++;detail=''}
    else detail=selected===missions.length-1?'Final mission':'Complete mission '+number(selected)+' first'
  })}
  {hit('gear',1215,110,446,52,backpack)}
  <UiEntity uiTransform={pos(42,345,399,43)} uiBackground={{color:Color4.create(0,0,0,.85)}}/>
  {label(listing?'CO-OP  '+number(listing.index)+'   /   '+listing.players+' PLAYERS':'NO OTHER ACTIVE SQUADS',45,346,393,40,19,cyan)}
  {listing&&label(listing.host+(rooms.length>1?'   >   '+(roomIndex%rooms.length+1)+' / '+rooms.length:''),52,197,380,40,21)}
  {hit('directory',35,191,413,202,()=>{if(rooms.length>1)roomIndex=(roomIndex+1)%rooms.length;else detail=listing?missions[listing.index]?.name||'CO-OP':'No other squads are playing yet.'},false,'directory')}
  {label(listing?'JOIN CURRENT MISSION':'SQUAD DIRECTORY',68,406,362,53,23)}
  {hit('join',69,409,360,49,()=>{
   if(!listing){close();s.squadOpen=true;return}
   if(!net.pending){joinCoopSession(listing.id);waiting=true}
  },false,'join')}
  {[0,1,2].map(n=>{
    const i=(selected+n)%missions.length,m=missions[i],unlocked=isMissionUnlocked(i,s.completedGeneratedMissions)
    const y=[547,600,652][n]
    return <UiEntity key={'mission'+i} uiTransform={pos(0,0,1672,941)}>
     {label(number(i),40,y,66,44,20)}
     {label(unlocked?m.name.toUpperCase().replace(/\s+\d{3}$/, ''):'LOCKED',108,y,335,44,m.name.length>24?15:18,n===0?gold:unlocked?white:Color4.fromHexString('#acb5bfff'))}
     {hit('m'+i,33,y,415,44,()=>{if(!unlocked){detail='Complete mission '+number(i-1)+' to unlock '+number(i);return}if(!n)terminal(i);else selected=i},!n,'mission')}
    </UiEntity>
  })}
  {label('START MY MISSION',48,716,391,54,27)}
  {hit('start',47,717,392,54,start,false,'start')}
  {slots.map((slot,i)=>{
    const gun=gunStats(p??undefined,slot),empty=gun.gunId==='empty',art=empty?'':gunArt(gun.gunId)
    const ammo=empty?'':(p?.[gun.magazineField]??0)+' / '+(p?.[gun.ammoField]??0)
    const x=[105,314,496][i],y=[172,254,333][i],width=[196,171,191][i]
    const equipped=!empty&&p?.equippedWeapon===slot
    const equip=()=>{if(empty)backpack();else{selectWeapon(slot);detail=gun.name.toUpperCase()+'   /   '+ammo}}
    return <UiEntity key={slot} uiTransform={pos(0,0,1672,941)}>
     {icon(art,1260,y+2,145,70)}
     {label(empty?'EMPTY':gun.name.toUpperCase(),1412,y+6,226,30,18)}
     {label(ammo,1412,y+37,226,28,18)}
     {hit(slot,1231,y,416,[76,72,71][i],equip,equipped,'gun','bar'+slot)}
     {icon(art,x+25,847,97,49)}
     {label(String(i+1),x+4,845,22,24)}
     {label(ammo,x+width-84,887,80,23,14)}
     {hit('bar'+slot,x,842,width,73,equip,equipped,'slot',slot)}
    </UiEntity>
  })}
  {items.map(([name,path,count,description],i)=>{
    const x=[1231,1373,1514][i%3],y=[418,529,639][Math.floor(i/3)]
    const show=()=>{detail=name+'   /   '+description}
    const src='Images/'+path+'.png',quantity=i===8?count+' m':'x'+count
    const bar=[0,1,2,3,4,8].indexOf(i),bx=[699,833,965,1097,1229,1360][bar]
    return <UiEntity key={path} uiTransform={pos(0,0,1672,941)}>
     {icon(src,x+24,y+8,65,65)}
     {label(quantity,x+74,y+2,54,24,15)}
     {label(name,x,y+75,130,23,16)}
     {hit(name,x,y,[132,130,133][i%3],i>=6?114:101,show,false,'item','bar'+name)}
     {bar>=0&&<UiEntity uiTransform={pos(0,0,1672,941)}>
      {icon(src,bx+27,850,59,59)}
      {label(String(bar+4),bx+3,844,22,23,17)}
      {label(quantity,bx+67,885,54,25,15)}
      {hit('bar'+name,bx,842,bar===5?115:122,73,show,false,'quick',name)}
     </UiEntity>}
    </UiEntity>
  })}
  {label(Math.floor(p?.petrol??0)+' m',1480,840,150,74,24,cyan)}
  {hit('range',1480,840,150,74,()=>{detail='Vehicle range   /   Collect petrol to refuel'})}
  {!!status&&<UiEntity uiTransform={pos(486,753,698,64)} uiBackground={steel}>
    {label(status,30,0,1612,941,18,gold)}
  </UiEntity>}
 </UiEntity>
}
