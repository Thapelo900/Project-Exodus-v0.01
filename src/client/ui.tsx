import {setupOutpostLobby,outpostLobby} from './outpostLobby'
import { isMissionUnlocked, firstUnfinishedMission } from '../shared/missionLocks'
import { inSession } from './sessions'
import * as steelHud from './steelHud'
import { gunBase, gunId, gunStats } from '../shared/arsenal'
import { gunArt } from './gunVisuals'
import {taxiActive} from './taxiDrive'
import {taxiHUD} from './taxiHud'
import { city } from '../shared/metroLayout'
import { demolished } from '../shared/metro'
import { shot as deathShot,skipDeathCam,deathHint } from './deathCam'
import { inYard,storeys } from '../shared/construction'
import { aimingIn } from './viewmodel'
import { archiveMarkers,archiveSlides } from './memoryCollectibles'
import { prestigeInsiAvailable, prestigeTier, prestigeRequirement, prestigeSet, prestigePreviewActive, prestigePreviewEnable, prestigePreviewEquip, prestigePreviewDisable, prestigePreviewRank, type PrestigeSlot } from './prestige'
import ReactEcs, { Button, Label, ReactEcsRenderer, UiEntity } from '@dcl/sdk/react-ecs'
import { Color4 } from '@dcl/sdk/math'
import { PlayerIdentityData, Transform, engine } from '@dcl/sdk/ecs'
import { BuildState, BotState, LootState } from '../shared/schemas'
import { LOCATIONS, MISSIONS, type Difficulty, type GameMode, type MissionId, type WeaponId } from '../shared/config'
import { GENERATED_MISSIONS } from '../shared/generatedMissions'
import { clientState, isServerAlive } from './state'
import { room } from '../shared/messages'
import { localOperationsAction, localOperationsSnapshot } from './localOperations'
import { guideState, guideNext, guideClose } from './soldierGuide'
import { playUiHoverSound, playUiSelectSound, setStoryMusic } from './audio'
import { finishIntroCinematic } from './cinematic'

import { canCollect,boost,builder,undoBuild,activateQuickItem, buySupply, deployBuild, fireWeapon, getLocalPlayerState, getMatchState, reloadWeapon, requestJoin, requestMission, requestRespawn, selectBuild, selectWeapon, throwBomb, toggleInventory, toggleMap, toggleScope, useInventoryItem } from './setup'

const c={panel:Color4.fromHexString('#080b0ee8'),soft:Color4.fromHexString('#171c21e6'),line:Color4.fromHexString('#dce4eaff'),white:Color4.fromHexString('#f3f6f7ff'),muted:Color4.fromHexString('#a7b0b6ff'),red:Color4.fromHexString('#e63232ff'),cyan:Color4.fromHexString('#24bce8ff'),blue:Color4.fromHexString('#2998d6ff'),amber:Color4.fromHexString('#f1ad35ff'),green:Color4.fromHexString('#46b86bff'),water:Color4.fromHexString('#55bdeaff')}
const panel={texture:{src:'Images/ui/exodus-steel-heavy.png'},textureMode:'stretch' as const}
const terminalArt={texture:{src:'Images/ui/exodus-terminal.png'},textureMode:'stretch' as const}
function terminalHeader(title:string){
 return <Label value={title} fontSize={clientState.isMobile?20:30} textAlign="middle-center" color={c.white} uiTransform={{positionType:'absolute',position:{left:'21%',top:'7%'},width:'58%',height:'11%',pointerFilter:'none'}}/>
}
const border={borderColor:c.line,borderWidth:1}

const iconPath=(name:string)=>`Images/ui/${name}.png`
function icon(name:string,size=24){return <UiEntity uiTransform={{width:size,height:size,pointerFilter:'none'}} uiBackground={{texture:{src:iconPath(name)},textureMode:'stretch'}}/>}
function assetIcon(src:string,size=24){return <UiEntity uiTransform={{width:size,height:size,pointerFilter:'none'}} uiBackground={{texture:{src},textureMode:'stretch'}}/>}
function time(ends:number){if(!ends)return'15:00';const s=Math.max(0,Math.ceil((ends-Date.now())/1000));return`${Math.floor(s/60).toString().padStart(2,'0')}:${(s%60).toString().padStart(2,'0')}`}
function bar(iconName:string,label:string,value:number,color:Color4){const p=Math.max(0,Math.min(100,value));return <UiEntity uiTransform={{width:clientState.isMobile?184:230,height:clientState.isMobile?22:27,flexDirection:'row',alignItems:'center'}}>{iconName==='shield'?assetIcon('Images/loot-shield.png',clientState.isMobile?16:21):icon(iconName,clientState.isMobile?16:21)}<Label value={label} fontSize={13} color={c.white} uiTransform={{width:clientState.isMobile?49:67,height:24,margin:{top:0,right:0,bottom:0,left:5}}}/><UiEntity uiTransform={{width:clientState.isMobile?70:102,height:12}} uiBackground={{color:Color4.fromHexString('#30353aff')}}><UiEntity uiTransform={{width:`${p}%`,height:12}} uiBackground={{color}}/></UiEntity><Label value={`${Math.round(value)}`} fontSize={13} color={c.white} uiTransform={{width:clientState.isMobile?23:32,height:24,margin:{top:0,right:0,bottom:0,left:5}}}/></UiEntity>}
function cardinal(deg:number){return['N','NE','E','SE','S','SW','W','NW'][Math.round(deg/45)%8]}
// v167: Big Map + Mini Map keep the v166 facing calibration, but reverse the turn direction.
// DCL heading increases opposite to the pre-rendered arrow frame order: at the verified Outpost-facing
// bridge heading this still resolves to the same correct frame, while avatar-left now becomes map-left.
function playerMapArrow(){return Math.round(clientState.heading/45)%8}

function compass(){const h=Math.round(clientState.heading);const ticks=[-60,-30,0,30,60].map(o=>(h+o+360)%360);return <UiEntity uiTransform={{positionType:'absolute',position:{left:'50%',top:16},margin:{top:0,right:0,bottom:0,left:-280},width:560,height:52,flexDirection:'column',alignItems:'center'}} uiBackground={panel}><UiEntity uiTransform={{width:540,height:28,flexDirection:'row',justifyContent:'space-between'}}>{ticks.map((v,i)=><Label key={i} value={i===2?`${cardinal(v)}  ${v}`:`${cardinal(v)} ${v}`} fontSize={i===2?17:13} color={i===2?c.red:c.muted} uiTransform={{width:100,height:28}}/>)}</UiEntity><UiEntity uiTransform={{width:8,height:8}} uiBackground={{color:c.red}}/></UiEntity>}

function clamp(value:number,min:number,max:number){return Math.max(min,Math.min(max,value))}
function mapBadge(id:string,name:string,x:number,z:number,color:Color4,mapWidth=825,mapHeight=686){const width=name.length>11?170:136,left=x/480*mapWidth-width/2,top=(480-z)/480*mapHeight-10;return <UiEntity uiTransform={{positionType:'absolute',position:{left,top},width,height:30,padding:3,flexDirection:'row',alignItems:'center',borderColor:color,borderWidth:2,zIndex:3}} uiBackground={panel}>{icon(id,22)}<Label value={name} fontSize={11} color={c.white} uiTransform={{width:width-30,height:24,margin:{top:0,right:0,bottom:0,left:3}}}/></UiEntity>}
function enemyDotColor(bot:any){return bot.variant==='king-mutant'?c.red:bot.family==='mutant'?c.green:Color4.fromHexString('#080808ff')}
const roofColors:Record<string,string>={
 Hospital:'#f27766ff',Mall:'#f4c36aff',Offices:'#d9d8caff',Habitat:'#d2b891ff',Spire:'#a6abb0ff',Foundry:'#b5815bff',
 Stand:'#dbb475ff',Ruin:'#897b6cff',Refinery:'#d58350ff',Warehouse:'#c8beadff',DockCrane:'#ffc250ff',
 Camp:'#a79763ff',Watchtower:'#e09950ff',BeachBar:'#df916fff',Boat:'#f9eed0ff',Freight:'#c96135ff',ColdStore:'#709f95ff'
}
const roofEdge=Color4.fromHexString('#292622ff')
const mapInk={color:Color4.fromHexString('#100f0df5')}
function structures(w:number,h:number,self?:any,zoom=1){
 const dots:any[]=[],seen=new Set<string>()
 for(let i=0;i<city.length;i++){
  const p=city[i]
  if(!roofColors[p.kind]||demolished.has(i))continue
  const width=p.w*w*zoom/480,height=p.d*h*zoom/480
  const left=(self?w/2+(p.x-self.position.x)*w*zoom/480:p.x*w/480)-width/2
  const top=(self?h/2-(p.z-self.position.z)*h*zoom/480:(1-p.z/480)*h)-height/2
  if(left>w||top>h||left+width<0||top+height<0)continue
  dots.push(<UiEntity key={'plot'+i} uiTransform={{positionType:'absolute',position:{left,top},width,height,borderWidth:1,borderColor:roofEdge,zIndex:2,pointerFilter:'none'}} uiBackground={{color:Color4.fromHexString(roofColors[p.kind])}}/>)
 }
 const player=getLocalPlayerState()
 for(const [e,loot,t] of inSession(LootState,Transform)){
  if(!loot.active||!['build-kit','jetpack','gas'].includes(loot.kind)||!canCollect(loot.kind,loot.lootId,player))continue
  const left=self?w/2+(t.position.x-self.position.x)*w*zoom/480:t.position.x*w/480
  const top=self?h/2-(t.position.z-self.position.z)*h*zoom/480:(1-t.position.z/480)*h
  if(left<0||top<0||left>w||top>h)continue
  if(!self){
   dots.push(<UiEntity key={'supply'+e} uiTransform={{positionType:'absolute',position:{left:left-2,top:top-2},width:5,height:5,zIndex:4,borderColor:roofEdge,borderWidth:1,pointerFilter:'none'}} uiBackground={{color:loot.kind==='build-kit'?c.amber:loot.kind==='jetpack'?c.cyan:c.white}}/>)
   continue
  }
  const label=loot.kind==='build-kit'?'KIT':loot.kind==='jetpack'?'JET':'GAS'
  dots.push(<Label key={'supply'+e} value={label} fontSize={10} color={label==='KIT'?c.amber:label==='JET'?c.cyan:c.white} uiTransform={{positionType:'absolute',position:{left:left-13,top:top-7},width:27,height:15,zIndex:4,pointerFilter:'none'}} uiBackground={panel}/>)
 }
 for(const [e,b,t] of inSession(BuildState,Transform)){
  const left=self?w/2+(t.position.x-self.position.x)*w*zoom/480:t.position.x*w/480
  const top=self?h/2-(t.position.z-self.position.z)*h*zoom/480:(1-t.position.z/480)*h
  const cell=Math.floor(left/5)+'/'+Math.floor(top/5)
  if(left<0||top<0||left>w||top>h||(seen.has(cell)&&b.kind!=='bench'))continue
  seen.add(cell)
  dots.push(<UiEntity key={'built'+e} uiTransform={{positionType:'absolute',position:{left:left-(b.kind==='bench'?4:2),top:top-(b.kind==='bench'?4:2)},width:b.kind==='bench'?8:5,height:b.kind==='bench'?8:5,zIndex:b.kind==='bench'?7:4,pointerFilter:'none'}} uiBackground={{color:b.kind==='bench'?c.amber:c.cyan}}/>)
 }
 return dots
}
function worldEnemyDots(mapWidth:number,mapHeight:number,mini=false,self?:any,zoom=1){const out:any[]=[];for(const[entity,b,t]of inSession(BotState,Transform)){if(!b.active||b.hp<=0)continue;let left:number,top:number;if(mini&&self){left=mapWidth/2+(t.position.x-self.position.x)/480*(mapWidth*zoom)-4;top=mapHeight/2-(t.position.z-self.position.z)/480*(mapHeight*zoom)-4}else{left=t.position.x/480*mapWidth-4;top=(1-t.position.z/480)*mapHeight-4}if(left<-8||top<-8||left>mapWidth||top>mapHeight)continue;out.push(<UiEntity key={String(entity)} uiTransform={{positionType:'absolute',position:{left,top},width:9,height:9,borderColor:Color4.fromHexString('#ffffffff'),borderWidth:1,zIndex:5,pointerFilter:'none'}} uiBackground={{color:enemyDotColor(b)}}/>)}return out}
function worldPlayerDots(mapWidth:number,mapHeight:number,mini=false,self?:any,zoom=1){if(clientState.selectedMode==='pvp'||clientState.localSolo||!clientState.joined)return null;const out:any[]=[];for(const[entity,identity,t]of engine.getEntitiesWith(PlayerIdentityData,Transform)){if(!identity.address)continue;let left:number,top:number;if(mini&&self){left=mapWidth/2+(t.position.x-self.position.x)/480*(mapWidth*zoom)-5;top=mapHeight/2-(t.position.z-self.position.z)/480*(mapHeight*zoom)-5}else{left=t.position.x/480*mapWidth-5;top=(1-t.position.z/480)*mapHeight-5}if(left<-10||top<-10||left>mapWidth||top>mapHeight)continue;out.push(<UiEntity key={String(entity)} uiTransform={{positionType:'absolute',position:{left,top},width:11,height:11,borderColor:c.cyan,borderWidth:2,zIndex:6,pointerFilter:'none'}} uiBackground={{color:Color4.fromHexString('#ffffffff')}}/>)}return out}

let nextAmmoScan=0
let bridgeGoal:{x:number,z:number,label:string}|undefined
function ammoGuide(t:ReturnType<typeof Transform.getOrNull>){
 const p=getLocalPlayerState()
 if(!p?.alive||!t||clientState.insideOutpost||p.ammoRifle+p.ammoPistol+p.ammoShotgun+p.magazineRifle+p.magazinePistol+p.magazineShotgun>0)return
 const now=Date.now()
 if(now>=nextAmmoScan){
  nextAmmoScan=now+350
  bridgeGoal=undefined
  let nearest=Infinity
  for(const [,loot,pose] of inSession(LootState,Transform)){
   if(!loot.active||!(loot.kind.startsWith('ammo-')||loot.kind.startsWith('gun-'))||!canCollect(loot.kind,loot.lootId,p))continue
   const pos=pose.position
   if(Math.abs(t.position.y-pos.y)>2.25)continue
   const d=Math.hypot(pos.x-t.position.x,pos.z-t.position.z)
   if(d<nearest){nearest=d;bridgeGoal={x:pos.x,z:pos.z,label:loot.kind.startsWith('gun-')?'WEAPON':'AMMO'}}
  }
 }
 if(!bridgeGoal)return
 const dx=bridgeGoal.x-t.position.x,dz=bridgeGoal.z-t.position.z
 const bearing=(Math.atan2(dx,dz)*180/Math.PI+360)%360
 const turn=(bearing-clientState.heading+540)%360-180
 return {dx,dz,label:bridgeGoal.label,dir:cardinal(bearing),metres:Math.round(Math.hypot(dx,dz)),hint:Math.abs(turn)<15?'AHEAD':turn<0?'TURN LEFT':'TURN RIGHT'}
}
function bridgePrompt(){
 const guide=ammoGuide(Transform.getOrNull(engine.PlayerEntity))
 if(!guide)return null
 return <Label value={`PICK UP A ${guide.label === 'WEAPON' ? 'WEAPON' : 'SUPPLY OF AMMO'} TO START SHOOTING\n${guide.hint}   /   ${guide.dir}   /   ${guide.metres} m`} fontSize={clientState.isMobile?11:15} color={c.amber} textAlign="middle-center" uiTransform={{positionType:'absolute',position:{left:'50%',top:121},margin:{left:-240},width:480,height:57,pointerFilter:'none',zIndex:12}} uiBackground={panel}/>
}
function minimap(){
  if(clientState.isMobile&&(clientState.missionTerminalOpen||clientState.inventoryOpen||clientState.shopOpen||clientState.badgesOpen||clientState.mapOpen))return null
  const width=clientState.isMobile?215:clientState.insideOutpost?260:248
  const height=clientState.isMobile?177:clientState.insideOutpost?216:204
  const mapWidth=width-32,mapHeight=height-42,t=Transform.getOrNull(engine.PlayerEntity)
  const frame={positionType:'absolute' as const,position:clientState.isMobile?{right:18,top:62}:clientState.insideOutpost?{right:18,bottom:18}:{right:24,bottom:builder.preview?228:145},width,height,zIndex:8}
  const viewport={positionType:'absolute' as const,position:{left:16,top:21},width:mapWidth,height:mapHeight,overflow:'hidden' as const,pointerFilter:'none' as const}
  if(clientState.insideOutpost){
    const left=t?clamp((t.position.x-52)/88*mapWidth-13,1,mapWidth-27):117
    const top=t?clamp((156-t.position.z)/88*mapHeight-13,1,mapHeight-27):95
    const arrow=playerMapArrow()
    const rooms=[['outpost','TELEPORT',96,112],['city','MISSION',103,105],['badge','BADGES',89,105],['camp','TRADER',105,112],['rifle','STORAGE',87,112],['arena','EXIT',96,126]] as const
    const nearest=t?rooms.reduce((best,current)=>Math.hypot(t.position.x-current[2],t.position.z-current[3])<Math.hypot(t.position.x-best[2],t.position.z-best[3])?current:best):rooms[0]
  return <UiEntity uiTransform={frame} uiBackground={panel} onMouseDown={toggleMap}>
    <UiEntity uiTransform={viewport} uiBackground={{texture:{src:'Images/outpost-interior-map.png'},textureMode:'stretch'}}>
      <UiEntity uiTransform={{positionType:'absolute',position:{left,top},width:27,height:27,zIndex:7}} uiBackground={{texture:{src:iconPath(`player-arrow-${arrow}`)},textureMode:'stretch'}}/>
      <Label value={`OUTPOST L1  ${nearest[1]}  |  CLICK MAP`} fontSize={clientState.isMobile?8:9} textAlign="middle-center"  color={c.cyan} uiTransform={{positionType:'absolute',position:{left:0,bottom:0},width:mapWidth,height:26,padding:5,zIndex:9}} uiBackground={{color:c.panel}}/>
    </UiEntity></UiEntity>
  }
  // The minimap is literally the same full-map image and coordinate transform, only clipped around the player.
  // This avoids a second UV coordinate system drifting away from the verified large map.
  const zoom=3.7,fullW=mapWidth*zoom,fullH=mapHeight*zoom,u=t?clamp(t.position.x/480,0,1):.5,v=t?clamp(1-t.position.z/480,0,1):.5
  const imageLeft=mapWidth/2-u*fullW,imageTop=mapHeight/2-v*fullH
 const guide=ammoGuide(t)
  const places=Object.entries(LOCATIONS),nearest=t?places.reduce((best,current)=>Math.hypot(t.position.x-current[1].x,t.position.z-current[1].z)<Math.hypot(t.position.x-best[1].x,t.position.z-best[1].z)?current:best):places[0]
  const venue=t&&Math.hypot(t.position.x-120,t.position.z-380)<55?'BASE ISLAND':t&&Math.hypot(t.position.x-nearest[1].x,t.position.z-nearest[1].z)<78?nearest[1].name.toUpperCase():'WILDERNESS'
  return <UiEntity uiTransform={frame} uiBackground={panel} onMouseDown={toggleMap}>
    <UiEntity uiTransform={viewport}>
      <UiEntity uiTransform={{positionType:'absolute',position:{left:0,top:0},width:mapWidth,height:mapHeight,zIndex:1,pointerFilter:'none'}}><UiEntity uiTransform={{positionType:'absolute',position:{left:imageLeft,top:imageTop},width:fullW,height:fullH}} uiBackground={{texture:{src:'Images/ui/sector-grid.png'},textureMode:'stretch'}}/></UiEntity>
      {structures(mapWidth,mapHeight,t,zoom)}{worldEnemyDots(mapWidth,mapHeight,true,t,zoom)}{worldPlayerDots(mapWidth,mapHeight,true,t,zoom)}
      <UiEntity uiTransform={{positionType:'absolute',position:{left:mapWidth/2-14,top:mapHeight/2-14},width:28,height:28,zIndex:7}} uiBackground={{texture:{src:iconPath(`player-arrow-${playerMapArrow()}`)},textureMode:'stretch'}}/>
    {guide&&<Label value={guide.label} color={c.amber} fontSize={11} uiTransform={{positionType:'absolute',position:{left:clamp(mapWidth/2+guide.dx*fullW/480-24,6,mapWidth-54),top:clamp(mapHeight/2-guide.dz*fullH/480-12,6,mapHeight-54)},width:48,height:24,zIndex:8,pointerFilter:'none'}} uiBackground={panel}/>}
      <Label value={`${venue}  |  FULL MAP`} fontSize={clientState.isMobile?10:11} textAlign="middle-center"  color={c.white} uiTransform={{positionType:'absolute',position:{left:0,bottom:0},width:mapWidth,height:28,padding:6,zIndex:9}} uiBackground={{color:c.panel}}/>
  </UiEntity></UiEntity>
}
function fullMap(){
  if(!clientState.mapOpen){showWorldMap=false;return null}
  const mapWidth=clientState.isMobile?560:825,mapHeight=clientState.isMobile?405:686,t=Transform.getOrNull(engine.PlayerEntity),left=t?clamp(t.position.x/480*mapWidth-14,1,mapWidth-29):398,top=t?clamp((1-t.position.z/480)*mapHeight-14,1,mapHeight-29):329,arrow=playerMapArrow()
  if(clientState.insideOutpost&&!showWorldMap){
    const roomLeft=t?clamp((t.position.x-52)/88*mapWidth-15,1,mapWidth-31):398,roomTop=t?clamp((156-t.position.z)/88*mapHeight-15,1,mapHeight-31):329
    const rooms=[['outpost','TELEPORT PAD',96,112],['city','MISSION OPERATIONS',103,105],['badge','BADGE COLLECTION',89,105],['camp','TRADER AND SUPPLIES',105,112],['rifle','GEAR STORAGE',87,112],['arena','NORTH EXIT',96,126]] as const
    return <UiEntity uiTransform={{positionType:'absolute',position:{left:'50%',top:'50%'},margin:clientState.isMobile?{top:-247,right:0,bottom:0,left:-316}:{top:-390,right:0,bottom:0,left:-452},width:clientState.isMobile?632:904,height:clientState.isMobile?494:780,padding:clientState.isMobile?8:16,flexDirection:'column',alignItems:'center',borderWidth:0,zIndex:40}} uiBackground={panel}>
      <UiEntity uiTransform={{width:clientState.isMobile?606:872,height:45,flexDirection:'row',justifyContent:'space-between'}}><Label value="PROJECT EXODUS  OUTPOST INTERIOR L1" fontSize={clientState.isMobile?18:24} color={c.white} uiTransform={{width:clientState.isMobile?450:650,height:40}}/><Button value="CLOSE" fontSize={13} color={c.white} uiTransform={{width:clientState.isMobile?92:110,height:36,...border}} uiBackground={{color:c.red}} onMouseDown={toggleMap}/></UiEntity>
      <UiEntity uiTransform={{width:mapWidth,height:mapHeight,positionType:'relative',overflow:'hidden',borderColor:c.red,borderWidth:3,borderRadius:12}} uiBackground={{texture:{src:'Images/outpost-interior-map.png'},textureMode:'stretch'}}>
        {mapMarkers(mapWidth,mapHeight,true)}
        <Label value="N\nW  +  E\nS" fontSize={13} color={c.white} uiTransform={{positionType:'absolute',position:{left:10,top:10},width:72,height:66,padding:5,zIndex:4}} uiBackground={panel}/>
        <UiEntity uiTransform={{positionType:'absolute',position:{left:roomLeft,top:roomTop},width:31,height:31,zIndex:6}} uiBackground={{texture:{src:iconPath(`player-arrow-${arrow}`)},textureMode:'stretch'}}/>
      </UiEntity>
    </UiEntity>
  }
  // Full map always shows the complete Project Exodus world. Only the mini-map follows/zooms the player.
  const worldLeft=t?clamp(t.position.x/480*mapWidth-16,1,mapWidth-33):mapWidth/2-16
  const worldTop=t?clamp((1-t.position.z/480)*mapHeight-16,1,mapHeight-33):mapHeight/2-16
  return <UiEntity uiTransform={{positionType:'absolute',position:{left:'50%',top:'50%'},margin:clientState.isMobile?{top:-247,right:0,bottom:0,left:-316}:{top:-390,right:0,bottom:0,left:-452},width:clientState.isMobile?632:904,height:clientState.isMobile?494:780,padding:clientState.isMobile?8:16,flexDirection:'column',alignItems:'center',borderWidth:0,zIndex:40}} uiBackground={panel}>
    <UiEntity uiTransform={{width:clientState.isMobile?606:872,height:45,flexDirection:'row',justifyContent:'space-between'}}><Label value={'EXODUS   /   '+(t?'X '+Math.round(t.position.x)+'   Z '+Math.round(t.position.z):'')+'    •    CYAN = BASE   GOLD = DESK'} fontSize={clientState.isMobile?18:24} color={c.white} uiTransform={{width:clientState.isMobile?450:650,height:40}}/><Button value="CLOSE" fontSize={13} color={c.white} uiTransform={{width:clientState.isMobile?92:110,height:36,...border}} uiBackground={{color:c.red}} onMouseDown={toggleMap}/></UiEntity>
    <UiEntity uiTransform={{width:mapWidth,height:mapHeight,positionType:'relative',overflow:'hidden',borderColor:c.red,borderWidth:3,borderRadius:12}} uiBackground={{texture:{src:'Images/ui/sector-grid.png'},textureMode:'stretch'}}>
      {structures(mapWidth,mapHeight)}{worldEnemyDots(mapWidth,mapHeight)}{worldPlayerDots(mapWidth,mapHeight)}{mapMarkers(mapWidth,mapHeight,false)}
      <UiEntity uiTransform={{positionType:'absolute',position:{left:worldLeft,top:worldTop},width:32,height:32,zIndex:6}} uiBackground={{texture:{src:iconPath(`player-arrow-${arrow}`)},textureMode:'stretch'}}/>
      <Label value="N" fontSize={18} color={c.white} uiTransform={{positionType:'absolute',position:{left:mapWidth/2-12,top:8},width:24,height:24,zIndex:7}}/>
    </UiEntity>
  </UiEntity>
}

function enemyCounts(){let mutants=0,drones=0,kings=0;for(const [,bot] of inSession(BotState)){if(!bot.active||bot.hp<=0)continue;if(bot.variant==='king-mutant')kings++;else if(bot.family==='mutant')mutants++;else if(bot.family==='drone')drones++;}return {mutants,drones,kings}}
function mission(){const match=getMatchState(),counts=enemyCounts(),i=Math.max(0,Math.min(GENERATED_MISSIONS.length-1,clientState.missionAcceptedIndex>=0?clientState.missionAcceptedIndex:0)),gm=GENERATED_MISSIONS[i],loc=(LOCATIONS as any)[gm.place],complete=(match?.announcement??'').includes('COMPLETE');return <UiEntity uiTransform={{positionType:'absolute',position:clientState.isMobile?{left:18,top:130}:{left:16,top:258},width:clientState.isMobile?293:318,height:clientState.isMobile?188:198,alignItems:'center',justifyContent:'center',flexDirection:'column',borderColor:c.red,borderWidth:0}} uiBackground={panel}><Label value={`MISSION ${String(gm.id).padStart(3,'0')}\n${gm.name}`} fontSize={clientState.isMobile?12:14} color={c.white} textAlign="middle-center" uiTransform={{width:clientState.isMobile?249:274,height:clientState.isMobile?34:37}}/>
 <Label value={complete?'MISSION COMPLETE':clientState.isMobile?`${gm.objective}  •  ${gm.difficulty}\n${loc.name}`:`${gm.objective} • ${gm.difficulty} • ${loc.name}`} fontSize={complete?20:clientState.isMobile?11:13} color={complete?c.green:c.cyan} textAlign="middle-center" uiTransform={{width:clientState.isMobile?249:274,height:clientState.isMobile?29:22}}/>
 <Label value={gm.brief} fontSize={clientState.isMobile?10:11} color={c.white} textAlign="middle-center" uiTransform={{width:clientState.isMobile?249:274,height:clientState.isMobile?53:61}}/>
 <Label value={`HOSTILES  M ${counts.mutants}  D ${counts.drones}  K ${counts.kings}`} fontSize={clientState.isMobile?11:12} color={c.red} textAlign="middle-center" uiTransform={{width:clientState.isMobile?249:274,height:clientState.isMobile?17:19}}/>
 <Label value={`Memory ${clientState.missionMemoryFound}/${gm.memory} • Data RAM ${clientState.missionDataRamFound}/${gm.ram}`} fontSize={clientState.isMobile?10:11} color={c.muted} textAlign="middle-center" uiTransform={{width:clientState.isMobile?249:274,height:clientState.isMobile?16:17}}/></UiEntity>}

function lobbyPanel(){
 if(clientState.mapOpen||clientState.inventoryOpen||clientState.shopOpen||clientState.missionTerminalOpen||clientState.badgesOpen||clientState.controlsOpen||clientState.memoryStoryOpen||clientState.dataStoryOpen||clientState.ranksOpen||clientState.squadOpen||soldierLoadoutOpen)return null
 return <UiEntity uiTransform={{positionType:'absolute',position:{left:'50%',bottom:32},margin:{left:-350},width:700,height:156,flexDirection:'column',alignItems:'center',justifyContent:'center',zIndex:18}} uiBackground={panel}>
   <Label value="OUTPOST   /   SELECT A MISSION" color={c.white} fontSize={20} uiTransform={{width:620,height:35}}/>
   <Label value="Look for weapons and ammo. Clear hostiles and recover the marked archives." color={c.amber} fontSize={14} uiTransform={{width:640,height:31}}/>
   <UiEntity uiTransform={{width:640,height:51,flexDirection:'row',justifyContent:'space-between'}}>
    <Button value="BADGES" color={c.white} fontSize={15} uiTransform={{width:150,height:50}} uiBackground={panel} onMouseDown={()=>clientState.badgesOpen=true}/>
    <Button value="MISSIONS" color={c.white} fontSize={15} uiTransform={{width:150,height:50}} uiBackground={panel} onMouseDown={()=>clientState.missionTerminalOpen=true}/>
    <Button value="WORLD MAP" color={c.white} fontSize={15} uiTransform={{width:150,height:50}} uiBackground={panel} onMouseDown={()=>{showWorldMap=true;toggleMap()}}/>
    <Button value="HOW TO PLAY" color={c.white} fontSize={15} uiTransform={{width:150,height:50}} uiBackground={panel} onMouseDown={()=>clientState.controlsOpen=true}/>
   </UiEntity>
 </UiEntity>
}
let showWorldMap=false
function mapMarkers(width:number,height:number,indoor:boolean){
 const items=archiveMarkers().map(p=>({x:p.position.x,z:p.position.z,name:p.kind==='ram'?'DATA RAM':'MEMORY',color:p.kind==='ram'?c.cyan:c.amber}))
 if(!indoor){
  items.push({x:167.5,z:164.5,name:'SAFE LINE',color:c.white},{x:120,z:380,name:'BASE ISLAND',color:c.cyan})
  for(const district of Object.values(LOCATIONS))items.push({x:district.x,z:district.z,name:district.name.toUpperCase(),color:c.white})
  const id=clientState.missionAcceptedIndex
  if(id>=0&&GENERATED_MISSIONS[id]){
   const target=LOCATIONS[GENERATED_MISSIONS[id].place]
   items.push({x:target.x,z:target.z,name:'OBJECTIVE',color:c.red})
  }
 }
 const occupied:{left:number,top:number,w:number}[]=[]
 const priority=(name:string)=>name==='OBJECTIVE'?0:name==='MEMORY'||name==='DATA RAM'?2:1
 items.sort((a,b)=>priority(a.name)-priority(b.name))
 return items.map((item,i)=>{
  const x=(indoor?(item.x-52)/88:item.x/480)*width
  const y=(indoor?(156-item.z)/88:1-item.z/480)*height
  if(x<0||x>width||y<0||y>height)return null
  const w=Math.max(70,item.name.length*7.6+12)
  const left=clamp(x-w/2,2,width-w-2)
  const offsets=item.name==='OBJECTIVE'?[-52,-30,12]:item.name==='MEMORY'?[-31,10,-54,33]:item.name==='DATA RAM'?[10,-31,33,-54]:[-11,-35,13,-58,36]
  const top=offsets.map(offset=>clamp(y+offset,2,height-23)).find(t=>!occupied.some(a=>t<a.top+23&&t+23>a.top&&left<a.left+a.w+3&&left+w+3>a.left))
  if(top!==undefined)occupied.push({left,top,w})
  return <UiEntity key={item.name+i} uiTransform={{positionType:'absolute',position:{left:x-3,top:y-3},width:6,height:6,zIndex:4,pointerFilter:'none'}} uiBackground={{color:item.color}}>
    {top!==undefined&&<Label value={item.name} textAlign="middle-center" fontSize={clientState.isMobile?11:12} color={item.color} uiTransform={{positionType:'absolute',position:{left:left-x+3,top:top-y+3},width:w,height:21,pointerFilter:'none'}} uiBackground={mapInk}/>}
  </UiEntity>
 })
}

let recapKey='',recapStart=0
function missionCompleteBanner(){
 const m=getMatchState(),num=Math.max(1,m?.threatLevel??1)
 if(!(m?.announcement??'').includes(`MISSION ${num} COMPLETE`)){recapKey='';return null}
 if(!archiveSlides.length)return <Label value={`MISSION ${num} COMPLETE`} color={c.white} fontSize={32} uiTransform={{positionType:'absolute',position:{left:'50%',top:'40%'},margin:{left:-320},width:640,height:115,pointerFilter:'none'}} uiBackground={panel}/>
 const key=num+'-'+m?.round
 if(recapKey!==key){recapKey=key;recapStart=Date.now()}
 const index=Math.floor((Date.now()-recapStart)/1500)%archiveSlides.length
 return <UiEntity uiTransform={{positionType:'absolute',position:{left:'50%',top:'50%'},margin:{left:-370,top:-240},width:740,height:480,alignItems:'center',flexDirection:'column',justifyContent:'center',zIndex:80,pointerFilter:'none'}} uiBackground={panel}>
  <Label value={`MISSION ${num} COMPLETE   /   RECOVERED ARCHIVES   ${index+1} OF ${archiveSlides.length}`} fontSize={19} color={c.white} uiTransform={{width:680,height:52}}/>
  <UiEntity uiTransform={{width:660,height:371,overflow:'hidden',pointerFilter:'none'}}>
   <UiEntity uiTransform={{width:660,height:417,pointerFilter:'none'}} uiBackground={{texture:{src:archiveSlides[index]},textureMode:'stretch'}}/>
  </UiEntity>
 </UiEntity>
}


function stat(iconName:string,text:string,width:number,color=c.white){return <UiEntity uiTransform={{width,height:32,flexDirection:'row',alignItems:'center'}}>{icon(iconName,25)}<Label value={text} fontSize={14} color={color} uiTransform={{width:width-29,height:30,margin:{top:0,right:0,bottom:0,left:4}}}/></UiEntity>}
function matchInfo(){const m=getMatchState(),p=getLocalPlayerState();return <UiEntity uiTransform={{positionType:'absolute',position:clientState.isMobile?{right:18,top:18}:{right:24,top:20},width:clientState.isMobile?355:418,height:clientState.isMobile?37:42,padding:6,flexDirection:'row',justifyContent:'space-between',borderWidth:0,borderRadius:12}} uiBackground={panel}>{stat('players',`${m?.alivePlayers??0}`,74)}{stat('skull',`${p?.kills??0}`,68)}<Label value={`THREAT ${m?.threatLevel??0}`} fontSize={14} color={(m?.threatLevel??0)>0?c.red:c.white} uiTransform={{width:110,height:30}}/>{stat('clock',time(m?.endsAt??0),112)}</UiEntity>}
function survival(){const p=getLocalPlayerState();return <UiEntity uiTransform={{positionType:'absolute',position:clientState.isMobile?{right:245,top:62}:{right:18,top:78},width:clientState.isMobile?192:252,height:clientState.isMobile?76:104,padding:clientState.isMobile?'3px 4px 1px 4px':'14px 12px 8px 12px',flexDirection:'column'}} uiBackground={panel}>{bar('health','HEALTH',p?.hp??100,c.red)}{bar('shield','SHIELD',p?.shield??0,c.cyan)}{bar('stamina','STAMINA',p?.stamina??100,c.blue)}</UiEntity>}
const slots:WeaponId[]=['pulse-rifle','rail-pistol','scattergun']
function noScope(p:ReturnType<typeof getLocalPlayerState>){
 const id=gunId(p??undefined)
 return id==='empty'||gunBase(id)==='rail-pistol'
}
function ammo(){const p=getLocalPlayerState();const w=gunStats(p??undefined),art=gunArt(w.gunId),empty=w.gunId==='empty',mag=p?.[w.magazineField]??0,reserve=p?.[w.ammoField]??0,status=empty?'FIND GUN':mag>0?w.fireMode:reserve>0?'RELOAD':'FIND\nAMMO';return <UiEntity uiTransform={{positionType:'absolute',position:clientState.isMobile?{right:245,top:145}:{right:18,top:188},width:clientState.isMobile?192:252,height:clientState.isMobile?116:122,padding:'11px 10px',flexDirection:'column',borderWidth:0,borderRadius:12}} uiBackground={panel}><UiEntity uiTransform={{width:clientState.isMobile?172:232,height:48,flexDirection:'row',alignItems:'center'}}><UiEntity uiTransform={{width:clientState.isMobile?62:92,height:48,positionType:'relative'}}>{art?<UiEntity uiTransform={{positionType:'absolute',position:{left:clientState.isMobile?2:4,top:clientState.isMobile?9.5:3},width:clientState.isMobile?58:84,height:clientState.isMobile?29:42,pointerFilter:'none'}} uiBackground={{texture:{src:art},textureMode:'stretch'}}/>:null}</UiEntity><Label value={`${mag} | ${reserve}`} fontSize={clientState.isMobile?17:20} textAlign="middle-center" color={mag>0?c.white:c.red} uiTransform={{width:clientState.isMobile?62:82,height:40,margin:{top:0,right:0,bottom:0,left:1}}}/><Label value={w.name.toUpperCase()} fontSize={clientState.isMobile?9:10} textAlign="middle-center" color={c.muted} uiTransform={{width:clientState.isMobile?43:59,height:32}}/></UiEntity><UiEntity uiTransform={{width:clientState.isMobile?172:232,height:40,margin:{top:5,right:0,bottom:0,left:0},flexDirection:'row',alignItems:'center'}}><Label value={status} fontSize={12} color={mag>0?c.muted:c.amber} textAlign="middle-center" uiTransform={{width:clientState.isMobile?62:92,height:40}}/>{empty?null:<Button value="E  RELOAD" fontSize={12} color={c.white} uiTransform={{width:clientState.isMobile?94:128,height:30,margin:{top:3,right:0,bottom:0,left:8},borderWidth:0}} uiBackground={{color:c.red}} onMouseDown={reloadWeapon}/>}</UiEntity></UiEntity>}

function quickSlot(number:string,src:string,label:string,sub:string,selected:boolean,onClick?:()=>void){
 selected=selected|| (!!number&&clientState.quickPressed===Number(number)&&Date.now()<clientState.quickPressedUntil)
 const mobile=clientState.isMobile,weapon=!!number&&Number(number)<=3
 const width=weapon?(mobile?102:128):(mobile?84:106)
 return <UiEntity uiTransform={{width,height:mobile?62:72,margin:'0 2px',positionType:'relative',flexDirection:'column',alignItems:'center',justifyContent:'center',borderWidth:selected?4:2,borderColor:selected?c.amber:Color4.fromHexString('#747980ff'),pointerFilter:onClick?'block':'none'}} uiBackground={panel} onMouseDown={onClick}>
   {number?<Label value={number} fontSize={mobile?11:13} color={selected?c.amber:c.white} uiTransform={{positionType:'absolute',position:{left:5,top:3},width:16,height:16,pointerFilter:'none'}}/>:null}
   {weapon
    ? <UiEntity uiTransform={{width:mobile?70:86,height:mobile?35:43,pointerFilter:'none'}} uiBackground={src?{texture:{src},textureMode:'stretch'}:undefined}/>
    : assetIcon(src,mobile?35:43)}
   <Label value={label+'  '+sub} fontSize={mobile?9:11} color={selected?c.amber:c.white} uiTransform={{width:width-8,height:mobile?14:17,pointerFilter:'none'}}/>
 </UiEntity>
}
function quickbar(){
 const p=getLocalPlayerState(),mobile=clientState.isMobile
 return <UiEntity uiTransform={{positionType:'absolute',position:{left:'50%',bottom:mobile?8:24},margin:mobile?'0 0 0 -434px':'0 0 0 -538px',width:mobile?868:1076,height:mobile?78:92,alignItems:'center',justifyContent:'center',flexDirection:'row',borderWidth:2,borderColor:c.red,pointerFilter:'block',zIndex:100}} uiBackground={panel}>
  {slots.map((slot,i)=>{
   const w=gunStats(p??undefined,slot),id=w.gunId
   const label=id===slot?['RIFLE','PISTOL','SHOTGUN'][i]:id.toUpperCase()
   const amount=id==='empty'?'':`${p?.[w.magazineField]??0}/${p?.[w.ammoField]??0}`
   return quickSlot(String(i+1),gunArt(id),label,amount,p?.equippedWeapon===slot,()=>selectWeapon(slot))
  })}
  {quickSlot('4','Images/loot-bomb.png','BOMB',`${p?.bombs??0}`,false,()=>activateQuickItem(4))}
  {quickSlot('5','Images/loot-medkit.png','MEDKIT',`${p?.medkits??0}`,false,()=>activateQuickItem(5))}
  {quickSlot('6','Images/loot-water.png','WATER',`${p?.water??0}`,false,()=>activateQuickItem(6))}
  {quickSlot('7','Images/loot-shield.png','SHIELD',String(p?.shieldCells??0),false,()=>activateQuickItem(7))}
  {quickSlot('8','Images/ui/health.png','LIFE',String(p?.lifeCredits??0),false,()=>activateQuickItem(8))}
  {quickSlot('','Images/loot-petrol.png','PETROL',Math.floor(p?.petrol??0)+'m',false)}
 </UiEntity>
}
function crosshair(){return <UiEntity uiTransform={{positionType:'absolute',position:{left:'50%',top:'50%'},width:34,height:34,margin:{top:-17,right:0,bottom:0,left:-17},zIndex:30,pointerFilter:'none'}}><UiEntity uiTransform={{positionType:'absolute',position:{left:15,top:0},width:3,height:10}} uiBackground={{color:c.white}}/><UiEntity uiTransform={{positionType:'absolute',position:{left:15,bottom:0},width:3,height:10}} uiBackground={{color:c.white}}/><UiEntity uiTransform={{positionType:'absolute',position:{left:0,top:15},width:10,height:3}} uiBackground={{color:c.white}}/><UiEntity uiTransform={{positionType:'absolute',position:{right:0,top:15},width:10,height:3}} uiBackground={{color:c.white}}/></UiEntity>}
function inventory(){
 if(!clientState.inventoryOpen)return null
 const p=getLocalPlayerState()


 const value=(content:string,left:number,top:number,width:number,height:number,color=c.white,fontSize=17)=>
  <Label value={content} fontSize={fontSize} color={color} textAlign='middle-center' uiTransform={{positionType:'absolute',position:{left,top},width,height,zIndex:106,pointerFilter:'none'}}/>
 const hotspot=(id:string,left:number,top:number,width:number,height:number,action:()=>void)=>
  <UiEntity uiTransform={{positionType:'absolute',position:{left,top},width,height,zIndex:110,pointerFilter:'block'}} uiBackground={panel} onMouseEnter={()=>{clientState.hoveredMenuButton=id;playUiHoverSound()}} onMouseLeave={()=>{if(clientState.hoveredMenuButton===id)clientState.hoveredMenuButton=''}} onMouseDown={()=>{playUiSelectSound();action()}}><Label value={id==="gear-close"?"CLOSE":id==="gear-life"?"USE LIFE CREDIT":"USE"} fontSize={14} color={c.white} uiTransform={{width:"100%",height:"100%",pointerFilter:"none"}}/></UiEntity>
 return <UiEntity uiTransform={{positionType:'absolute',position:{left:'50%',top:'50%'},margin:{top:-288,right:0,bottom:0,left:-450},width:900,height:576,zIndex:100,pointerFilter:'block'}} uiBackground={{color:Color4.fromHexString('#00000000')}}>
  <UiEntity uiTransform={{positionType:'absolute',position:{left:0,top:0},width:'100%',height:'100%',pointerFilter:'none'}} uiBackground={terminalArt}/>
  {terminalHeader('GEAR STORAGE')}

  {slots.map((slot,i)=><UiEntity key={slot} uiTransform={{positionType:'absolute',position:{left:64+i*263,top:145},width:248,height:94,alignItems:'center',justifyContent:'center',pointerFilter:'none'}} uiBackground={panel}>
    {gunId(p??undefined,slot)==='empty'?null:<UiEntity uiTransform={{width:96,height:48}} uiBackground={{texture:{src:gunArt(gunId(p??undefined,slot))},textureMode:'stretch'}}/>}
    <Label value={gunStats(p??undefined,slot).name.toUpperCase()} color={c.white} fontSize={15} uiTransform={{width:115,height:60}}/>
  </UiEntity>)}
  {value('LOADED / RESERVE',67,250,160,26,c.muted,12)}
  {value('LOADED / RESERVE',330,250,160,26,c.muted,12)}
  {value('LOADED / RESERVE',596,250,160,26,c.muted,12)}
  {value('MEDKIT',75,353,149,26)}{value('SHIELD CELL',333,353,184,26)}{value('WATER',610,353,166,26)}
  {value('MEMORY PACKS',76,485,160,25,c.muted,14)}{value('DATA RAMS',296,485,137,25,c.muted,14)}{value('LIVES',500,485,110,25,c.muted,14)}
  {value(`${p?.magazineRifle??0} / ${p?.ammoRifle??0}`,248,250,78,26,Color4.fromHexString('#cf36ffff'))}
  {value(`${p?.magazinePistol??0} / ${p?.ammoPistol??0}`,510,250,78,26,Color4.fromHexString('#3dff7bff'))}
  {value(`${p?.magazineShotgun??0} / ${p?.ammoShotgun??0}`,779,250,78,26,Color4.fromHexString('#ffd226ff'))}
  {value(`${p?.medkits??0}`,234,353,42,26,c.white)}
  {value(`${p?.shieldCells??0}`,534,353,42,26,c.white)}
  {value(`${p?.water??0}`,809,353,42,26,c.white)}
  {value(`${clientState.memoryPacksCollected}`,246,485,35,25,c.cyan,16)}
  {value(`${clientState.dataRamsCollected}`,441,485,35,25,c.cyan,16)}
  {value(`${p?.lifeCredits??0}`,620,485,35,25,Color4.fromHexString('#df9bffff'),16)}
  {hotspot('gear-close',741,67,131,52,toggleInventory)}
  {hotspot('gear-medkit',75,394,220,44,()=>useInventoryItem('medkit'))}
  {hotspot('gear-shield',333,394,224,44,()=>useInventoryItem('shield-cell'))}
  {hotspot('gear-water',610,394,224,44,()=>useInventoryItem('water'))}
  {hotspot('gear-life',643,477,196,49,()=>useInventoryItem('life-credit'))}
 </UiEntity>
}
function terminalMissionId(place:string):MissionId{return place==='arena'?'reach-arena':place==='docks'?'reach-docks':'reach-city'}
function mobileTerminalPx(n:number){return clientState.isMobile?Math.round(n*0.60):n}
function missionPx(n:number){return clientState.isMobile?Math.round(n*0.63125):n}
function missionTerminal(){
 if(!clientState.missionTerminalOpen)return null
 const pageSize=8,totalPages=Math.ceil(GENERATED_MISSIONS.length/pageSize),page=Math.max(0,Math.min(totalPages-1,clientState.missionTerminalPage)),start=page*pageSize
 const visible=GENERATED_MISSIONS.slice(start,start+pageSize)
 const i=Math.max(0,Math.min(GENERATED_MISSIONS.length-1,clientState.missionTerminalSelected)),m=GENERATED_MISSIONS[i],loc=(LOCATIONS as any)[m.place],counts=enemyCounts(),accepted=clientState.missionAcceptedIndex===i
 const locked=!isMissionUnlocked(i,clientState.completedGeneratedMissions)
 const nextId=firstUnfinishedMission(clientState.completedGeneratedMissions)+1
 const completedCount=clientState.completedGeneratedMissions.size
 const eligibleMemory=Array.from({length:10},(_,n)=>n+1).find(id=>completedCount>=id*5&&!clientState.collectedMemoryIds.has(id))
 const missedRam=!clientState.collectedDataRamIds.has(1)
 const availableMemory=eligibleMemory?1:0,availableRam=m.ram+(m.id>1&&missedRam?1:0)
 const foundMemory=clientState.missionMemoryFound,foundRam=clientState.missionDataRamFound
 const enemiesDone=counts.mutants+counts.drones+counts.kings===0
 const completed=clientState.completedGeneratedMissions.has(m.id)
 // All coordinates use the same 1600x900 artwork coordinate space. Foreground PNG is rendered last.
 const p=(n:number)=>missionPx(n)
 const pos=(x:number,y:number,w:number,h:number,z=97)=>({positionType:'absolute' as const,position:{left:p(x),top:p(y)},width:p(w),height:p(h),zIndex:z})
 const transparent=Color4.fromHexString('#00000001')
 const clear=Color4.fromHexString('#00000001')
 return <UiEntity uiTransform={clientState.isMobile?{positionType:'absolute',position:{left:'50%',top:'50%'},margin:{top:-295,right:0,bottom:0,left:-505},width:1010,height:590,zIndex:95}:{positionType:'absolute',position:{left:'50%',top:'50%'},margin:{top:-450,right:0,bottom:0,left:-800},width:1600,height:900,zIndex:95}} uiBackground={{color:Color4.fromHexString('#00000000')}}>
   {/* Approved cinematic Mission Terminal artwork, with blank dynamic-data windows. */}
   <UiEntity uiTransform={{...pos(0,0,1600,900,96),pointerFilter:'none'}} uiBackground={{texture:{src:'Images/ui/exodus-mission.png'},textureMode:'stretch'}}/>
   <Label value={`${start+1}-${Math.min(start+pageSize,GENERATED_MISSIONS.length)} / ${GENERATED_MISSIONS.length}`} fontSize={13} color={c.cyan} textAlign='middle-center' uiTransform={pos(425,216,99,45,99)}/>
   <Label value={loc.name.toUpperCase()} fontSize={12} color={c.cyan} textAlign='middle-center' uiTransform={pos(1376,216,161,45,99)}/>
   <Label value={`PAGE ${page+1}/${totalPages}`} fontSize={16} color={c.cyan} textAlign='middle-center' uiTransform={pos(242,731,137,43,99)}/>
   {/* Full-width selectable rows; text is left-aligned, never squeezed into a centered button label. */}
   {visible.map((x,n)=>{const idx=start+n,rowLocked=idx>=nextId,done=clientState.completedGeneratedMissions.has(x.id),ram=x.ram+(x.id>1&&missedRam?1:0),selected=idx===i;const y=281+n*53;return <UiEntity uiTransform={{...pos(78,y,462,51,99),borderColor:selected?c.red:Color4.fromHexString('#00000000'),borderWidth:selected?2:0}} uiBackground={{color:selected?Color4.fromHexString('#6a0a1aaf'):Color4.fromHexString('#00000001')}} onMouseEnter={()=>playUiHoverSound()} onMouseDown={()=>{playUiSelectSound();clientState.missionTerminalSelected=idx}}>
     <Label value={rowLocked?'--':done?'✓':'◈'} fontSize={25} color={selected?c.amber:c.cyan} uiTransform={{positionType:'absolute',position:{left:p(9),top:p(10)},width:p(38),height:p(38),pointerFilter:'none'}}/>
     <Label value={`${String(x.id).padStart(3,'0')}  ${rowLocked?'LOCKED   ':''}${x.name.toUpperCase()}`} fontSize={rowLocked?13:16} color={rowLocked?Color4.fromHexString('#a1a7b4ff'):c.white} textAlign='middle-left' uiTransform={{positionType:'absolute',position:{left:p(59),top:p(4)},width:p(375),height:p(25),pointerFilter:'none'}}/>
     <Label value={`${(LOCATIONS as any)[x.place].name.toUpperCase()}  •  ${x.objective.toUpperCase()}  •  ${x.difficulty.toUpperCase()}  •  ${eligibleMemory?1:0} MP / ${ram} RAM`} fontSize={10} color={c.white} textAlign='middle-left' uiTransform={{positionType:'absolute',position:{left:p(59),top:p(28)},width:p(375),height:p(21),pointerFilter:'none'}}/>
     <Label value="❯" fontSize={24} color={c.cyan} uiTransform={{positionType:'absolute',position:{left:p(429),top:p(10)},width:p(25),height:p(35),pointerFilter:'none'}}/>
    </UiEntity>})}
   {/* Fully native controls, no hidden image hitboxes. */}
   <Button value="" fontSize={19} color={c.white} uiTransform={pos(78,724,157,59,101)} uiBackground={{color:clear}} onMouseDown={()=>{playUiSelectSound();clientState.missionTerminalPage=Math.max(0,page-1)}}/>
   <Button value="" fontSize={19} color={c.white} uiTransform={pos(394,724,155,59,101)} uiBackground={{color:clear}} onMouseDown={()=>{playUiSelectSound();clientState.missionTerminalPage=Math.min(totalPages-1,page+1)}}/>
   <Button value="" fontSize={20} color={c.white} uiTransform={pos(1400,116,161,52,101)} uiBackground={{color:clear}} onMouseDown={()=>{playUiSelectSound();clientState.missionTerminalOpen=false}}/>
   {/* Briefing, objectives, rewards are individually bounded by their artwork windows. */}
   <Label value={`${String(m.id).padStart(3,'0')} — ${m.name.toUpperCase()}\n${m.objective} • ${m.difficulty}\n${m.brief}`} fontSize={13} color={c.white} textAlign='middle-center' uiTransform={pos(606,285,383,113,99)}/>
   <Label value={`${accepted?'☑':'□'} Reach ${loc.name}\n${enemiesDone?'☑':'□'} ${m.objective}: clear required hostiles\n${availableMemory?`${foundMemory>=availableMemory?'☑':'□'} Memory Packs ${foundMemory}/${availableMemory}`:'— Memory Packs 0 available'}\n${availableRam?`${foundRam>=availableRam?'☑':'□'} Data RAMs ${foundRam}/${availableRam}`:'— Data RAMs 0 available'}\n${completed?'☑':'□'} Complete / extract`} fontSize={15} color={c.white} textAlign='middle-left' uiTransform={pos(616,443,370,122,99)}/>
   <Label value={`Find up to 6 kits   Scrap ×${m.materials}   Bombs ×${m.bombs}\nShield Cells ×${m.shieldCells}${m.lifeCredits?`   Life Credits ×${m.lifeCredits}`:''}\n${completed?'REPLAY: repeatable resources only':'Unique collectibles/badges never duplicate'}`} fontSize={15} color={c.amber} textAlign='middle-center' uiTransform={pos(613,620,374,79,99)}/>
   {locked?<UiEntity uiTransform={{...pos(592,716,408,69,101),borderWidth:2,borderColor:c.red,alignItems:'center',justifyContent:'center'}} uiBackground={{color:Color4.fromHexString('#120b11ff')}}>
     <Label value={`LOCKED   /   COMPLETE MISSION ${String(nextId).padStart(3,'0')}`} color={c.amber} fontSize={16} textAlign="middle-center" uiTransform={{width:p(401),height:p(60)}}/>
   </UiEntity>:<Button value="" fontSize={24} color={c.white} uiTransform={pos(592,716,408,69,101)} uiBackground={{color:clear}} onMouseEnter={()=>playUiHoverSound()} onMouseDown={()=>{playUiSelectSound();clientState.missionTerminalOpen=false;requestMission(terminalMissionId(m.place),i)}}/>}
   {/* The map and its live mission marker are in the right-side transparent panel. */}
   <UiEntity uiTransform={{...pos(1068,290,466,270,99),overflow:'hidden'}} uiBackground={{texture:{src:'Images/ui/sector-grid.png'},textureMode:'stretch'}}>
    <UiEntity uiTransform={{positionType:'absolute',position:{left:p(Math.max(0,Math.min(440,loc.x/480*466-13))),top:p(Math.max(0,Math.min(244,(1-loc.z/480)*270-13)))},width:p(26),height:p(26),borderColor:c.red,borderWidth:3,zIndex:4}} uiBackground={{color:Color4.fromHexString('#ff203080')}}/>
   </UiEntity>

   <Label value="Memory Packs unlock every 5 completed missions. Missed packs remain available. Data RAMs are unique; missed RAM 01 can be recovered. Missions, archives and badges track separately." fontSize={13} color={c.white} textAlign='middle-center' uiTransform={pos(1065,652,435,105,99)}/>

 </UiEntity>
}
// Trader Shop v181: functional local tabs and safe badge-for-badge draft workflow.
// IMPORTANT: remote settlement is disabled until authoritative ownership persistence exists.
type ShopDraft = { id:number; offer:number; want:number; created:number }
let shopDrafts:ShopDraft[]=[]
let shopOffer=-1
let shopWant=-1
let shopFeedback='Select an owned badge to offer, then select the badge you want.'
let shopPage=0
let shopSelecting: 'offer' | 'want' | null = null
let shopPickerPage=0
let shopPickerChoice=-1
function shop(){
 if(!clientState.shopOpen)return null
 const player:any=getLocalPlayerState(), earned=BADGES.filter(b=>badgeProgress(player,b)>=b[3]).length
 const owned=(i:number)=>badgeProgress(player,BADGES[i])>=BADGES[i][3]
 const tab=clientState.traderTab
 const tabs=[['browse','BROWSE BADGES'],['mine','MY BADGES'],['list','LIST A TRADE'],['listings','MY LISTINGS'],['requests','TRADE REQUESTS']] as const
 const cyan=Color4.fromHexString('#00E4FFFF'),red=Color4.fromHexString('#FF203CFF'),dark=Color4.fromHexString('#05121CEB')
 const S=clientState.isMobile?0.85:1
 const x=(n:number)=>n*S
 const btn=(label:string,left:number,top:number,width:number,height:number,action:()=>void,enabled=true)=><Button value={label} fontSize={Math.max(11,x(15))} color={enabled?c.white:c.muted} uiTransform={{positionType:'absolute',position:{left:x(left),top:x(top)},width:x(width),height:x(height),borderWidth:2,borderColor:enabled?cyan:c.muted,zIndex:127}} uiBackground={{color:enabled?Color4.fromHexString('#143449EE'):Color4.fromHexString('#17202BDD')}} onMouseEnter={()=>playUiHoverSound()} onMouseDown={()=>{if(!enabled)return;playUiSelectSound();action()}}/>
 const hit=(left:number,top:number,width:number,height:number,action:()=>void,enabled=true)=><Button value="" uiTransform={{positionType:'absolute',position:{left:x(left),top:x(top)},width:x(width),height:x(height),zIndex:135}} uiBackground={{color:Color4.fromHexString('#00000000')}} onMouseDown={()=>{if(!enabled)return;playUiSelectSound();action()}}/>
 const label=(value:string,left:number,top:number,width:number,height:number,size=17,color=c.white)=><Label value={value} fontSize={x(size)} color={color} textAlign='middle-center' uiTransform={{positionType:'absolute',position:{left:x(left),top:x(top)},width:x(width),height:x(height),zIndex:107,pointerFilter:'none'}}/>
 const badgeCard=(i:number,left:number,top:number,w=132,h=85,action?:()=>void)=>{const ok=owned(i),src=`Images/badges/badge-${String(i+1).padStart(2,'0')}${ok?'':'-locked'}.png`;return <UiEntity key={`shop-${tab}-${i}`} uiTransform={{positionType:'absolute',position:{left:x(left),top:x(top)},width:x(w),height:x(h),zIndex:104}} uiBackground={{texture:{src},textureMode:'stretch'}} onMouseEnter={()=>playUiHoverSound()} onMouseDown={()=>{clientState.traderSelectedBadge=i;action?.();playUiSelectSound()}}/>}

 const badges=tab==='mine'?BADGES.map((_,i)=>i).filter(owned):BADGES.map((_,i)=>i)
 const W=1400,H=860
 return <UiEntity uiTransform={{positionType:'absolute',position:{left:'50%',top:'50%'},margin:{top:-x(H/2),left:-x(W/2)},width:x(W),height:x(H),zIndex:95,pointerFilter:'block'}} uiBackground={{color:Color4.fromHexString('#00000000')}}>

  <UiEntity uiTransform={{positionType:'absolute',position:{left:0,top:0},width:x(W),height:x(H),zIndex:96,pointerFilter:'none'}} uiBackground={terminalArt}/>{label("TRADER SHOP",375,75,650,80,38)}
  <Button value="CLOSE" color={c.white} fontSize={17} uiTransform={{positionType:'absolute',position:{left:x(1165),top:x(99)},width:x(165),height:x(76),zIndex:130}} uiBackground={panel} onMouseDown={()=>{clientState.shopOpen=false;shopSelecting=null;playUiSelectSound()}}/>
  {tabs.map(([id,name],i)=><Button key={`trader-tab-${id}`} value={name} color={tab===id?c.amber:c.white} fontSize={15} uiTransform={{positionType:'absolute',position:{left:x(76+i*251),top:x(196)},width:x(245),height:x(62),zIndex:130}} uiBackground={panel} onMouseDown={()=>{clientState.traderTab=id;shopPage=0;shopSelecting=null;playUiSelectSound()}}/>)}
  {(tab==='listings'||tab==='requests')&&<UiEntity uiTransform={{positionType:'absolute',position:{left:x(82),top:x(327)},width:x(1235),height:x(420),zIndex:98,pointerFilter:'none'}} uiBackground={{color:Color4.fromHexString('#051522FA')}}/>}
  {tab!=='list'&&label(`${earned}/30 BADGES UNLOCKED`,130,266,455,33,19)}
  {tab!=='list'&&label(tab==='browse'?'BADGE COLLECTION — select to inspect':tab==='mine'?'YOUR EARNED BADGES':tab==='list'?'BADGE-FOR-BADGE OFFER DRAFT':tab==='listings'?'MY LOCAL DRAFT LISTINGS':'INCOMING & OUTGOING TRADE REQUESTS',680,266,600,33,15,cyan)}
  {(tab==='browse'||tab==='mine')&&<UiEntity uiTransform={{positionType:'absolute',position:{left:0,top:0},width:x(W),height:x(H),zIndex:100,pointerFilter:'none'}}>{badges.length===0?label('NO BADGES UNLOCKED YET — COMPLETE MISSIONS TO EARN BADGES',240,400,940,70,20):badges.map((i,j)=>badgeCard(i,(j<24?154.5+(j%8)*143:269+(j-24)*155),[351,451,552,659][Math.floor(j/8)],99,69))}</UiEntity>}
  {tab==='list'&&<UiEntity uiTransform={{positionType:'absolute',position:{left:0,top:0},width:x(W),height:x(H),zIndex:100,pointerFilter:'none'}}>
   {label('YOUR OFFER',130,337,320,48,21)}{label('REQUESTED BADGE',540,337,320,48,21)}
   {label('TRADE SUMMARY',945,337,358,48,21)}
   {label('OFFER',1030,388,228,33,14,c.muted)}{label('REQUEST',1030,477,228,33,14,c.muted)}
   {label('SELECT OWNED BADGE',135,632,310,46)}{label('SELECT WANTED BADGE',551,632,310,46)}{label('SAVE LOCAL DRAFT',938,635,335,48)}
   {label(shopFeedback,160,734,1080,40,16,c.amber)}
   {shopOffer>=0&&badgeCard(shopOffer,214,411,171,145)}
   {shopWant>=0&&badgeCard(shopWant,635,411,171,145)}
   {label(shopOffer>=0?BADGES[shopOffer][0]:'NO BADGE SELECTED',164,570,238,29,16,c.amber)}
   {label(shopWant>=0?BADGES[shopWant][0]:'NO BADGE SELECTED',586,570,238,29,16,c.amber)}
   {label(shopOffer>=0?BADGES[shopOffer][0]:'NONE',1015,431,252,37,18,c.amber)}
   {label(shopWant>=0?BADGES[shopWant][0]:'NONE',1015,516,252,37,18,c.amber)}
   {hit(135,632,310,46,()=>{shopSelecting='offer';shopPickerPage=0;shopPickerChoice=-1})}
   {hit(551,632,310,46,()=>{shopSelecting='want';shopPickerPage=0;shopPickerChoice=-1})}
   {hit(938,635,335,48,()=>{if(shopOffer<0||shopWant<0||shopOffer===shopWant||!owned(shopOffer)){shopFeedback='Select two different badges, including one you own.';return}if(shopDrafts.length>=10){shopFeedback='Maximum 10 local drafts.';return}shopDrafts.push({id:Date.now(),offer:shopOffer,want:shopWant,created:Date.now()});shopFeedback='Draft saved locally. NOT published to other players.';clientState.traderTab='listings'},shopOffer>=0&&shopWant>=0&&shopOffer!==shopWant&&owned(shopOffer))}
  </UiEntity>}
  {tab==='listings'&&<UiEntity uiTransform={{positionType:'absolute',position:{left:0,top:0},width:x(W),height:x(H),zIndex:100,pointerFilter:'none'}}>
   {shopDrafts.length===0?label('NO LOCAL TRADE DRAFTS — USE LIST A TRADE TO CREATE ONE',170,430,1050,70,20):shopDrafts.slice(0,10).map((d,i)=><UiEntity key={d.id} uiTransform={{positionType:'absolute',position:{left:x(90),top:x(305+i*40)},width:x(1210),height:x(38),borderWidth:1,borderColor:cyan,zIndex:104}} uiBackground={{color:dark}}>{label(`${BADGES[d.offer][0]}  ⇄  ${BADGES[d.want][0]}    •    LOCAL DRAFT ONLY`,20,3,940,38,16)}{btn('CANCEL',990,2,185,33,()=>{shopDrafts=shopDrafts.filter(t=>t.id!==d.id);shopFeedback='Local draft cancelled.'})}</UiEntity>)}
  </UiEntity>}
  {tab==='requests'&&<UiEntity uiTransform={{positionType:'absolute',position:{left:0,top:0},width:x(W),height:x(H),zIndex:100,pointerFilter:'none'}}>
   {label('RECEIVED REQUESTS',110,320,550,48,23,cyan)}
   {label('SENT REQUESTS',730,320,550,48,23,cyan)}
   {label('No requests received',120,418,530,55,20)}
   {label('No requests sent',740,418,530,55,20)}
   {label('Real requests require an authoritative multiplayer trading service.',120,590,1150,45,17,c.amber)}
  </UiEntity>}
  {tab!=='list'&&label('TRADING STATUS  /  IN-GAME BADGES ONLY',335,771,700,15,11,cyan)}
  {tab!=='list'&&label(tab==='listings'?shopFeedback:'LIVE PLAYER-TO-PLAYER TRANSFERS ARE NOT YET ENABLED — NO SIMULATED TRADES',155,786,1090,15,10,c.amber)}
  {tab==='list'&&shopSelecting!==null&&<UiEntity uiTransform={{positionType:'absolute',position:{left:0,top:0},width:x(W),height:x(H),zIndex:300}} uiBackground={{color:Color4.fromHexString('#000814BB')}}/>}
  {tab==='list'&&shopSelecting!==null&&<UiEntity uiTransform={{positionType:'absolute',position:{left:x(270),top:x(266)},width:x(860),height:x(474),zIndex:310}} uiBackground={panel}>{label("X",788,10,52,40,20)}
   {label(shopSelecting==='offer'?'SELECT YOUR OWNED BADGE':'SELECT THE BADGE YOU WANT',20,10,750,37,24,c.white)}
   {hit(788,10,52,40,()=>{shopSelecting=null})}
   {label(shopSelecting==='offer'?'COLOURED = UNLOCKED  •  GREY = LOCKED':'SELECT ANY BADGE  •  UNLOCKED BADGES ARE IN COLOUR',40,63,780,28,15,cyan)}
   {BADGES.map((_,i)=>i).slice(shopPickerPage*8,shopPickerPage*8+8).map((i,j)=>{
     const canPick=shopSelecting==='want'||owned(i)
     const isChosen=shopPickerChoice===i
     return <UiEntity key={`trade-picker-${i}`} uiTransform={{positionType:'absolute',position:{left:x(43+(j%4)*201),top:x(109+Math.floor(j/4)*137)},width:x(170),height:x(121),zIndex:148,borderWidth:isChosen?3:0,borderColor:c.amber}} uiBackground={{color:Color4.fromHexString('#00000000')}}>
       <UiEntity uiTransform={{positionType:'absolute',position:{left:x(29),top:x(4)},width:x(112),height:x(83),zIndex:149}} uiBackground={{texture:{src:`Images/badges/badge-${String(i+1).padStart(2,'0')}${owned(i)?'':'-locked'}.png`},textureMode:'stretch'}}/>
       <Label value={`${String(i+1).padStart(2,'0')}  ${BADGES[i][0]}${!owned(i)?'  LOCKED':''}`} fontSize={x(11)} color={canPick?c.white:c.muted} textAlign='middle-center' uiTransform={{positionType:'absolute',position:{left:0,top:x(88)},width:x(170),height:x(30),zIndex:150,pointerFilter:'none'}}/>
       <Button value="" uiTransform={{positionType:'absolute',position:{left:0,top:0},width:x(170),height:x(121),zIndex:151}} uiBackground={{color:Color4.fromHexString('#00000000')}} onMouseDown={()=>{playUiSelectSound();if(canPick)shopPickerChoice=i;else shopFeedback='That badge is locked. Only owned badges can be offered.'}}/>
     </UiEntity>
   })}
   {label('◀ PREV',44,403,145,47,15)}{hit(44,403,145,47,()=>{shopPickerPage=Math.max(0,shopPickerPage-1);shopPickerChoice=-1},shopPickerPage>0)}
   {label(`PAGE ${shopPickerPage+1}/4`,210,404,150,45,17)}
   {label('NEXT ▶',376,403,145,47,15)}{hit(376,403,145,47,()=>{shopPickerPage=Math.min(3,shopPickerPage+1);shopPickerChoice=-1},shopPickerPage<3)}
   {label('CONFIRM BADGE',555,403,255,47,15)}{hit(555,403,255,47,()=>{if(shopPickerChoice<0)return;if(shopSelecting==='offer'){if(!owned(shopPickerChoice))return;shopOffer=shopPickerChoice}else shopWant=shopPickerChoice;shopFeedback='Badge selected. Choose both badges to save a draft.';shopSelecting=null},shopPickerChoice>=0)}
  </UiEntity>}
 </UiEntity>
}

function build(){
 const m=clientState.isMobile,player=getLocalPlayerState(),p=Transform.getOrNull(engine.PlayerEntity)?.position
 const yard=p&&inYard(p.x,p.z),research=yard&&player?.researchLevel===1
 const expanded=research&&builder.preview
 const button=(name:string,click:()=>void,on=false)=><Button value={name} fontSize={11} color={on?c.amber:c.white} uiTransform={{width:59,height:26,margin:1,borderWidth:1,borderColor:on?c.amber:c.soft,borderRadius:3}} uiBackground={{color:c.soft}} onMouseDown={click}/>
 const choose=(k:'wall'|'platform'|'ramp'|'bench'|'chair'|'bed')=>button(k==='platform'?'FLOOR':k==='chair'?'CHAIR 2':k==='bed'?'BED 4':k==='bench'?'DESK':k.toUpperCase(),()=>selectBuild(k),builder.preview&&clientState.selectedBuild===k)
 return <UiEntity uiTransform={{positionType:'absolute',position:m?{right:14,top:247}:{right:24,bottom:16},width:252,height:(expanded?172:builder.preview?116:60)+(player?.jetpack?28:0),flexDirection:'column',alignItems:'center',zIndex:9}} uiBackground={panel}>
  <Label value={'KITS '+(player?.buildStock??0)+'   /   MISSION '+(player?.missionParts??0)+'/6   /   L'+(builder.level+1)} color={c.cyan} fontSize={11} uiTransform={{height:24,width:240}}/>
  <UiEntity uiTransform={{flexDirection:'row',height:28}}>{choose('wall')}{choose('ramp')}{choose('platform')}{button(m?'PLACE':'F PLACE',()=>deployBuild(),true)}</UiEntity>
  {builder.preview&&<UiEntity uiTransform={{flexDirection:'row',height:28}}>
   {button('TURN',()=>{builder.rotation=(builder.rotation+90)%360})}
   {button('LEVEL',()=>{builder.level=(builder.level+1)%storeys})}
   {button('UNDO',undoBuild)}
   {button('EXIT',()=>{builder.preview=false;builder.level=builder.rotation=0;clientState.selectedBuild='wall'})}
  </UiEntity>}
  {builder.preview&&<UiEntity uiTransform={{flexDirection:'row',height:28}}>
    {['FUTURE','NORMAL','DAMAGED'].map((label,i)=>button(label,()=>{builder.style=i},builder.style===i))}
    <Label value="1 KIT" fontSize={11} color={c.amber} uiTransform={{width:54,height:26}}/>
  </UiEntity>}
  {player?.jetpack&&<Button value={'JET   '+player.gas+'%   /   BOOST  •  DOUBLE JUMP'} fontSize={11} color={c.cyan} uiTransform={{width:238,height:26}} uiBackground={{color:c.soft}} onMouseDown={boost}/>}
  {expanded&&<UiEntity uiTransform={{flexDirection:'row',height:28}}>
   {choose('bench')}{choose('chair')}{choose('bed')}
   {button('MK II 10',()=>{void room.send('buildStructure',{style:0,kind:'forge',x:0,y:0,z:0,yaw:0})})}
  </UiEntity>}
  {expanded&&<Label value={'RESEARCH I   /   '+(player?.materials??0)+' SCRAP   /   DESK CRAFT'} fontSize={11} color={c.amber} uiTransform={{width:248,height:24}}/>}
 </UiEntity>
}
function controls(){const p=getLocalPlayerState(),pistol=noScope(p);return <UiEntity uiTransform={{positionType:'absolute',position:{right:20,top:337},width:220,height:112,padding:'2px 8px',flexDirection:'column',borderWidth:0,borderRadius:12}} uiBackground={panel}><Button value="HOW TO PLAY" fontSize={13} color={c.white} uiTransform={{width:204,height:40,margin:{top:4,right:0,bottom:0,left:0},borderWidth:0,borderRadius:8}} uiBackground={{color:Color4.fromHexString('#00000000')}} onMouseDown={()=>clientState.controlsOpen=!clientState.controlsOpen}/><Button value={clientState.scopeToggled?'EXIT SCOPE':'OPEN SCOPE'} fontSize={13} color={c.white} uiTransform={{width:204,height:40,margin:{top:14,right:0,bottom:0,left:0},borderWidth:0,borderRadius:8}} uiBackground={{color:Color4.fromHexString('#00000000')}} onMouseDown={()=>{if(pistol){clientState.notification='SCOPE NOT AVAILABLE FOR PISTOL — CHANGE GUN AND SELECT SCOPE AGAIN';clientState.notificationUntil=Date.now()+3500}else toggleScope()}}/></UiEntity>}
// v89: image-backed OPERATIONS tab. Accessible from Outpost spawn and in the field.
// The daily/weekly objective list is a preview until server-side progress and reset persistence are implemented.
let boardOpen=false,boardRequested=0
let operationsOpen = false
let operationsSection: 'daily' | 'weekly' = 'daily'
let soldierLoadoutOpen = false
let insiMenuOpen = false
let prestigePreviewHudOnly = false
let selectedPrestige = 0
function requestOps(action:string,id=''){
 if(clientState.localSolo){clientState.operationsFeedback=localOperationsAction(action,id);clientState.operationsData=localOperationsSnapshot();clientState.operationsClaimPending=false;return}
 if(!isServerAlive()){clientState.operationsFeedback='START LOCAL SOLO TO TEST RP, OR CONNECT TO THE MULTIPLAYER SERVER';clientState.operationsClaimPending=false;return}
 void room.send('operationsRequest',{action,id}).catch(()=>{clientState.operationsFeedback='NETWORK ERROR';clientState.operationsClaimPending=false})
}
const rankFiles=['recruit','private','corporal','sergeant','lieutenant','captain','major','colonel','general','exodus_commander']
const fallbackRanks:[string,number][]=[['RECRUIT',0],['PRIVATE',2700],['CORPORAL',6000],['SERGEANT',12000],['LIEUTENANT',22000],['CAPTAIN',36000],['MAJOR',55000],['COLONEL',80000],['GENERAL',110000],['EXODUS COMMANDER',150000]]
const rankRed=Color4.fromHexString('#00DFF0FF'), rankDark=Color4.fromHexString('#090F18F8'), rankGrey=Color4.fromHexString('#404650F2')
function rankScreen(){
 if(!clientState.ranksOpen)return null
 if(clientState.localSolo)clientState.operationsData=localOperationsSnapshot()
 const mobile=clientState.isMobile, scale=mobile?0.34:0.65, W=1672,H=941
 const data=clientState.operationsData,ranks=(data?.ranks||fallbackRanks) as [string,number][]
 const rp=Math.max(0,data?.rp||0),current=Math.max(0,Math.min(ranks.length-1,data?.rank||0))
 const selected=Math.max(0,Math.min(9,clientState.selectedRank)),next=ranks[Math.min(current+1,9)]
 const from=ranks[current][1],to=next[1],percent=current===9?100:Math.max(0,Math.min(100,(rp-from)/Math.max(1,to-from)*100))
 const ops=data?.ops||[], claimable=ops.filter((o:any)=>!o.claimed&&o.progress>=o.goal)
 const canClaim=claimable.length>0&&!clientState.operationsClaimPending
 const S=(n:number)=>n*scale
 const at=(x:number,y:number,w:number,h:number)=>({positionType:'absolute' as const,position:{left:S(x),top:S(y)},width:S(w),height:S(h)})
 const labelAt=(v:string,x:number,y:number,w:number,h:number,size:number,color=c.white)=><Label value={v} fontSize={Math.max(9,S(size))} color={color} textAlign='middle-center' uiTransform={{...at(x,y,w,h),pointerFilter:'none'}}/>
 const stats=[['TOTAL RP EARNED',rp.toLocaleString()],['OPERATIONS COMPLETED',String(ops.filter((o:any)=>o.claimed).length)],['ENEMIES ELIMINATED',String(data?.stats?.kills??0)],['MISSIONS COMPLETED',String(data?.stats?.missions??0)]]
 const xs=[138,420,700,980,1260]
 return <UiEntity uiTransform={{positionType:'absolute',position:{left:'50%',top:'50%'},margin:{top:-S(H/2),left:-S(W/2)},width:S(W),height:S(H),zIndex:205,pointerFilter:'block'}} uiBackground={{color:Color4.fromHexString('#00000000')}}>

  <UiEntity uiTransform={{positionType:'absolute',position:{left:0,top:0},width:'100%',height:'100%',pointerFilter:'none'}} uiBackground={terminalArt}/>{terminalHeader("SOLDIER RANKS")}
  {/* All gameplay elements remain native TypeScript UI and update at runtime. */}
  {labelAt(`CURRENT: ${ranks[current][0]}`,150,181,460,43,26,c.white)}
  {labelAt(`${rp.toLocaleString()} RP / NEXT: ${next[0]} (${to.toLocaleString()})`,650,181,520,43,23,c.amber)}
  <Button value={clientState.operationsClaimPending?'CLAIMING...':canClaim?`CLAIM RP (${claimable.length})`:'CLAIM RP'} fontSize={S(20)} color={canClaim?c.white:c.muted} uiTransform={{...at(1295,195,220,45),borderWidth:0}} uiBackground={panel} onMouseDown={()=>{if(!canClaim)return;clientState.operationsClaimPending=true;requestOps('claimAll');playUiSelectSound()}}/>
  <UiEntity uiTransform={{...at(136,247,1374,13),pointerFilter:'none'}} uiBackground={{color:Color4.fromHexString('#00000000')}}><UiEntity uiTransform={{width:`${percent}%`,height:'100%',pointerFilter:'none'}} uiBackground={{color:rankRed}}/></UiEntity>
  {labelAt(current===9?'MAXIMUM RANK ACHIEVED':`${Math.max(0,to-rp).toLocaleString()} RP UNTIL ${next[0]}`,590,266,480,22,18,c.muted)}

  {ranks.slice(0,10).map((r,i)=>{
    const x=xs[i%5],y=i<5?300:463,locked=rp<r[1],isCurrent=i===current
    return <UiEntity key={rankFiles[i]} uiTransform={{...at(x,y,254,139),borderWidth:0,pointerFilter:'block'}} uiBackground={panel} onMouseDown={()=>{clientState.selectedRank=i;playUiSelectSound()}}>
      {/* Grey card and badge until earned; earned ranks reveal full-color insignia. */}

      <UiEntity uiTransform={{positionType:'absolute',position:{left:S(64),top:S(-2)},width:S(126),height:S(88),pointerFilter:'none'}} uiBackground={{texture:{src:`Images/ui/soldier-ranks/${rankFiles[i]}${locked?'-locked':''}-icon.png`},textureMode:'stretch'}}/>
      <Label value={r[0]} fontSize={S(r[0].length>13?15:19)} color={locked?Color4.fromHexString('#A9AFB5FF'):c.white} textAlign='middle-center' uiTransform={{positionType:'absolute',position:{left:S(13),top:S(83)},width:S(228),height:S(22),pointerFilter:'none'}}/>
      <Label value={`${r[1].toLocaleString()} RP`} fontSize={S(19)} color={locked?Color4.fromHexString('#C0C4C8FF'):Color4.fromHexString('#45F0FFFF')} textAlign='middle-center' uiTransform={{positionType:'absolute',position:{left:S(13),top:S(105)},width:S(228),height:S(21),pointerFilter:'none'}}/>
      <UiEntity uiTransform={{positionType:'absolute',position:{left:S(10),bottom:S(-12)},width:S(234),height:S(18),pointerFilter:'none'}} uiBackground={{color:isCurrent?Color4.fromHexString('#00DFF0FF'):locked?Color4.fromHexString('#30343BFF'):Color4.fromHexString('#11672EFF')}}/>
      <Label value={isCurrent?'CURRENT RANK':locked?'🔒 LOCKED':'✓ UNLOCKED'} fontSize={S(15)} color={isCurrent?Color4.fromHexString('#06141CFF'):c.white} textAlign='middle-center' uiTransform={{positionType:'absolute',position:{left:S(10),top:S(128)},width:S(234),height:S(18),pointerFilter:'none'}}/>
    </UiEntity>
  })}
  {labelAt(`${ranks[selected][0]} • ${ranks[selected][1].toLocaleString()} RP REQUIRED • ${rp>=ranks[selected][1]?'UNLOCKED':'LOCKED'}`,230,647,1200,28,23,rp>=ranks[selected][1]?c.green:c.amber)}
  {stats.map(([name,value],i)=><UiEntity key={name} uiTransform={{...at([150,490,830,1170][i],749,330,76),flexDirection:'column',alignItems:'center',pointerFilter:'none'}}>
    <Label value={name} fontSize={S(15)} color={c.muted} textAlign='middle-center' uiTransform={{width:'100%',height:S(32),pointerFilter:'none'}}/>
    <Label value={value} fontSize={S(29)} color={c.white} textAlign='middle-center' uiTransform={{width:'100%',height:S(36),pointerFilter:'none'}}/>
  </UiEntity>)}
  {labelAt(clientState.operationsFeedback||'START LOCAL SOLO TO TEST RP, OR CONNECT TO THE MULTIPLAYER SERVER',300,852,1060,30,18,c.amber)}

  <UiEntity uiTransform={{...at(1390,70,160,75),pointerFilter:'block'}} uiBackground={panel} onMouseDown={()=>{clientState.ranksOpen=false;playUiSelectSound()}}><Label value="CLOSE" fontSize={S(20)} color={c.white} uiTransform={{width:"100%",height:"100%",pointerFilter:"none"}}/></UiEntity>
 </UiEntity>
}

// Phase 3 informational prestige screen. Equip/unequip requires cosmetic entities and
// persistent multiplayer synchronization; this screen intentionally does not fake them.
const prestigeRewards:[string,number,string][]=[
 ['RECRUIT',0,'Standard soldier'],['PRIVATE',2700,'Basic holographic insignia'],
 ['CORPORAL',6000,'Blue shoulder glow'],['SERGEANT',12000,'Sergeant: blue recon companion (no guns)'],
 ['LIEUTENANT',22000,'Blue soldier aura'],['CAPTAIN',36000,'Captain: cyan dual-gun support (2 guns)'],
 ['MAJOR',55000,'Red holographic insignia'],['COLONEL',80000,'Red aura and glowing footsteps'],
 ['GENERAL',110000,'General: red quad-gun support (4 guns)'],['EXODUS COMMANDER',150000,'Legendary insignia, 4-gun drone and aura']]
// NFT wallet-claim eligibility is separate from the unchanged gameplay reward progression.
const nftClaimMilestones:[string,number,string][]=[['LIEUTENANT',22000,'AURA NFT'],['GENERAL',110000,'COMPANION DRONE NFT'],['EXODUS COMMANDER',150000,'ORIGINAL INSIGNIA AI NFT']]
function soldierLoadoutScreen(){
 if(!soldierLoadoutOpen)return null
 if(clientState.localSolo)clientState.operationsData=localOperationsSnapshot()
 const rp=Math.max(0,clientState.operationsData?.rp||0),k=clientState.isMobile?0.62:1
 const x=(n:number)=>Math.round(n*k)
 const place=(left:number,top:number,width:number,height:number)=>({positionType:'absolute' as const,position:{left:x(left),top:x(top)},width:x(width),height:x(height)})
 const noBg={color:Color4.fromHexString('#00000000')}
 return <UiEntity uiTransform={{positionType:'absolute',position:{left:'50%',top:'50%'},margin:{top:-x(304),left:-x(540)},width:x(1080),height:x(608),zIndex:207,pointerFilter:'block'}} uiBackground={terminalArt}>{terminalHeader("SOLDIER LOADOUT")}




  <Label value={`YOUR RP: ${rp.toLocaleString()} • ${prestigePreviewActive()?'LOCAL VISUAL PREVIEW — NO RP OR UNLOCKS CHANGED':'COSMETIC REWARDS UNLOCK AT RANK MILESTONES'}`} fontSize={x(14)} color={c.cyan} textAlign='middle-center' uiTransform={{...place(110,128,860,20),pointerFilter:'none'}}/>
  <Label value='UTILITY: Aura halves incoming damage in local solo. Drone assists firing. NFT minting and multiplayer verification pending.' fontSize={x(11)} color={c.white} textAlign='middle-center' uiTransform={{...place(108,150,865,18),pointerFilter:'none'}}/>
  {['RANK','REQUIRED RP','REWARD','STATUS'].map((v,i)=><Label key={v} value={v} color={c.amber} fontSize={x(13)} uiTransform={{...place([94,301,485,815][i],210,[207,184,330,164][i],45),pointerFilter:'none'}} uiBackground={panel}/>)}
  {prestigeRewards.map(([rank,needed,reward],i)=>{const unlocked=rp>=needed;const top=265+i*23.15;return <UiEntity key={rank} uiTransform={{...place(94,top,885,23),pointerFilter:'block'}} uiBackground={{color:noBg.color}} onMouseDown={()=>{selectedPrestige=i;playUiSelectSound()}}>
   <Label value={rank} fontSize={x(11)} color={unlocked?c.white:c.muted} textAlign='middle-center' uiTransform={{...place(0,0,207,23),pointerFilter:'none'}}/>
   <Label value={`${needed.toLocaleString()} RP`} fontSize={x(11)} color={c.cyan} textAlign='middle-center' uiTransform={{...place(207,0,184,23),pointerFilter:'none'}}/>
   <Label value={reward} fontSize={x(10)} color={unlocked?c.white:c.muted} textAlign='middle-center' uiTransform={{...place(391,0,330,23),pointerFilter:'none'}}/>
   <Label value={unlocked?'UNLOCKED':'LOCKED'} fontSize={x(10)} color={unlocked?c.green:c.muted} textAlign='middle-center' uiTransform={{...place(721,0,164,23),pointerFilter:'none'}}/>
  </UiEntity>})}
  <Label value={`${prestigeRewards[selectedPrestige][0]}: ${prestigeRewards[selectedPrestige][2]} • ${rp>=prestigeRewards[selectedPrestige][1]?'UNLOCKED':'LOCKED — EARN MORE RP'}`} fontSize={x(12)} color={c.amber} textAlign='middle-center' uiTransform={{...place(130,494,820,19),pointerFilter:'none'}}/>
  {(['hologram','drone','aura'] as PrestigeSlot[]).map((slot,i)=>{const tier=slot==='hologram'?(selectedPrestige>=9?2:selectedPrestige>=6?1:0):slot==='drone'?(selectedPrestige>=9?3:selectedPrestige>=8?2:selectedPrestige>=5?1:0):(selectedPrestige>=9?3:selectedPrestige>=7?2:selectedPrestige>=4?1:0);const preview=prestigePreviewActive()&&clientState.localSolo,available=preview||rp>=prestigeRequirement(slot,tier),equipped=prestigeTier(slot)===tier;return <UiEntity key={slot} uiTransform={{...place(125+i*276,531,263,45),pointerFilter:'block'}} uiBackground={panel} onMouseDown={()=>{if(available){if(preview)prestigePreviewEquip(slot,equipped?-1:tier);else prestigeSet(slot,equipped?-1:tier);playUiSelectSound()}}}>
   <Label value={`${slot.toUpperCase()}: ${equipped?'UNEQUIP':preview?'PREVIEW':available?'EQUIP':'LOCKED'}`} fontSize={x(13)} color={available?c.white:c.muted} textAlign='middle-center' uiTransform={{width:'100%',height:'100%',pointerFilter:'none'}}/>
  </UiEntity>})}
  <UiEntity uiTransform={{...place(923,56,91,52),pointerFilter:'block'}} uiBackground={panel} onMouseDown={()=>{prestigePreviewDisable();prestigePreviewHudOnly=false;soldierLoadoutOpen=false;playUiSelectSound()}}><Label value="CLOSE" fontSize={x(12)} color={c.white} uiTransform={{width:"100%",height:"100%",pointerFilter:"none"}}/></UiEntity>

 </UiEntity>
}

// Insi remote terminal access is a prestige utility, not an NFT mint or preview feature.
function insiRemotePanel(){
 if(!clientState.joined || !(prestigeInsiAvailable() || (prestigePreviewActive() && prestigeTier('hologram') >= 2))){insiMenuOpen=false;return null}
 const actions:[string,()=>void][]=[
  ['MISSION TERMINAL',()=>{clientState.missionTerminalOpen=true}],
  ['BADGE ACHIEVEMENTS',()=>{clientState.badgesOpen=true}],
  ['TRADER SHOP',()=>{clientState.shopOpen=true}],
  ['GARAGE STORAGE',()=>{clientState.inventoryOpen=true}], // Existing GEAR AND STORAGE terminal
  ['SQUAD OPERATIONS',()=>{clientState.squadOpen=true}]
 ]
 return <UiEntity uiTransform={{positionType:'absolute',position:clientState.isMobile?{left:18,top:66}:{left:16,top:193},margin:{top:0,right:0,bottom:0,left:0},width:340,height:insiMenuOpen?358:58,zIndex:205,flexDirection:'column',alignItems:'center',pointerFilter:'block'}}>
  {insiMenuOpen&&<UiEntity uiTransform={{width:340,height:294,padding:20,flexDirection:'column',borderColor:rankRed,borderWidth:0}} uiBackground={panel}>
   <Label value='INSI  /  REMOTE OUTPOST ACCESS' fontSize={16} color={c.cyan} uiTransform={{width:310,height:40}}/>
   {actions.map(([name,open])=><Button key={name} value={name} fontSize={13} color={c.white} uiTransform={{width:310,height:43,margin:{top:2,right:0,bottom:2,left:0}}} uiBackground={{color:c.soft}} onMouseDown={()=>{insiMenuOpen=false;open();playUiSelectSound()}}/>)}
  </UiEntity>}
  <UiEntity uiTransform={{width:300,height:56,pointerFilter:'block',positionType:'relative'}} uiBackground={{texture:{src:'Images/ui/talk-to-insi-banner.png'},textureMode:'stretch'}} onMouseDown={()=>{insiMenuOpen=!insiMenuOpen;playUiSelectSound()}}><Label value={insiMenuOpen?'CLOSE INSI':'TALK TO INSI'} fontSize={17} color={c.white} textAlign='middle-center' uiTransform={{width:300,height:56,pointerFilter:'none'}}/></UiEntity>
 </UiEntity>
}
function operationsHud(){
 const mobile=clientState.isMobile,right=mobile?12:20,top=mobile?282:451,width=mobile?164:220,height=mobile?54:70
 if(clientState.localSolo)clientState.operationsData=localOperationsSnapshot()
 const data=clientState.operationsData,ops=(data?.ops||[]).filter((o:any)=>o.type===operationsSection)
 const menuW=mobile?240:325,menuH=mobile?228:228
 return <UiEntity uiTransform={{positionType:'absolute',position:{right,top},width:menuW,height:operationsOpen?height+menuH+6:height,zIndex:64,pointerFilter:'none',flexDirection:'column',alignItems:'flex-end'}}>
  <UiEntity uiTransform={{width,height,pointerFilter:'block'}} uiBackground={panel} onMouseDown={()=>{operationsOpen=!operationsOpen;if(operationsOpen)requestOps('refresh');playUiSelectSound()}}><Label value="OPERATIONS" fontSize={mobile?16:21} color={c.white} uiTransform={{width:"100%",height:"100%",pointerFilter:"none"}}/></UiEntity>
  {operationsOpen&&<UiEntity uiTransform={{width:menuW,height:menuH,margin:{top:5,right:0,bottom:0,left:0},pointerFilter:'block',flexDirection:'column',padding:6}} uiBackground={panel}>
   {(['daily','weekly','ranks','loadout','squad','board'] as const).map((section,i)=><UiEntity key={section} uiTransform={{width:'100%',height:menuH/6-5,pointerFilter:'block',padding:5,margin:{top:1,right:0,bottom:1,left:0},borderColor:rankRed,borderWidth:0}} uiBackground={panel} onMouseDown={()=>{playUiSelectSound();operationsOpen=false;boardOpen=section==='board';if(section==='board'){
      operationsTasksOpen=false;soldierLoadoutOpen=false;clientState.ranksOpen=false
      boardRequested=Date.now();clientState.globalBoard=clientState.localSolo?false:null
      if(!clientState.localSolo)void room.send('operationsRequest',{action:'board',id:''})
    }else if(section==='squad'){operationsTasksOpen=false;soldierLoadoutOpen=false;clientState.ranksOpen=false;clientState.squadOpen=true}else if(section==='ranks'){prestigePreviewDisable();soldierLoadoutOpen=false;operationsTasksOpen=false;clientState.ranksOpen=true;clientState.selectedRank=data?.rank||0;requestOps('refresh')}else if(section==='loadout'){clientState.ranksOpen=false;operationsTasksOpen=false;soldierLoadoutOpen=true;requestOps('refresh')}else{prestigePreviewDisable();soldierLoadoutOpen=false;clientState.ranksOpen=false;operationsSection=section;operationsTasksOpen=true;requestOps('refresh')}}}><Label value={section==='board'?'GLOBAL LEADERBOARD':section==='squad'?'SQUAD OPERATIONS':section==='ranks'?'SOLDIER RANKS':section==='loadout'?'SOLDIER LOADOUT':section.toUpperCase()+' OPERATIONS'} fontSize={mobile?12:15} color={c.white} uiTransform={{width:'100%',height:'100%',pointerFilter:'none'}}/></UiEntity>)}
  </UiEntity>}
  {boardOpen&&<UiEntity uiTransform={{positionType:'absolute',position:{right:0,top:mobile?-260:-390},width:mobile?385:520,height:mobile?330:440,pointerFilter:'block',flexDirection:'column',alignItems:'center',padding:mobile?18:30}} uiBackground={panel}>
    <Label value="GLOBAL  /  RANK POINTS" fontSize={mobile?15:20} color={c.white} uiTransform={{width:'96%',height:'10%'}}/>
    <Label value={clientState.globalBoard?.me?'YOU  #'+clientState.globalBoard.me.rank+'   '+clientState.globalBoard.me.rp+' RP   '+clientState.globalBoard.me.kills+' KILLS   '+clientState.globalBoard.me.missions+' MISSIONS':clientState.globalBoard===null&&Date.now()-boardRequested<8000?'Loading standings...':'Online wallet session required'} fontSize={mobile?11:14} color={c.cyan} uiTransform={{width:'97%',height:'9%'}}/>
    {(clientState.globalBoard?.top??[]).map((r:any,i:number)=><Label key={'board'+i} value={(i+1)+'   '+r.tag+'    '+r.rp+' RP    '+r.kills+' K    '+r.missions+' M'} fontSize={mobile?11:14} color={c.white} uiTransform={{width:'96%',height:'6.6%'}}/>)}
    <Button value="CLOSE" fontSize={14} color={c.white} uiBackground={panel} uiTransform={{width:120,height:'11%'}} onMouseDown={()=>{boardOpen=false}}/>
  </UiEntity>}
  {operationsTasksOpen&&(operationsSection==='daily'||operationsSection==='weekly')&&
    <UiEntity uiTransform={{positionType:'absolute',position:{right:0,top:mobile?-240:-360},width:mobile?520:720,height:mobile?344:480,pointerFilter:'block'}}
      uiBackground={{texture:{src:'Images/ui/exodus-terminal.png'},textureMode:'stretch'}}>
      <Label value={operationsSection.toUpperCase()+' OPERATIONS'} fontSize={mobile?21:29} color={c.white} uiTransform={{positionType:'absolute',position:{left:'20%',top:'6%'},width:'60%',height:'10%'}}/>
      <Label value={data?(operationsSection==='daily'?data.dailyKey:data.weeklyKey):'START LOCAL SOLO'} fontSize={mobile?12:15} color={c.white} uiTransform={{positionType:'absolute',position:{left:'20%',top:'16%'},width:'60%',height:'7%'}}/>
      <Button value="CLOSE" fontSize={mobile?12:15} color={c.white} uiBackground={panel} uiTransform={{positionType:'absolute',position:{right:'4%',top:'7%'},width:'15%',height:'10%'}} onMouseDown={()=>{operationsTasksOpen=false;playUiSelectSound()}}/>
      <UiEntity uiTransform={{positionType:'absolute',position:{left:'5%',top:'26%'},width:'90%',height:'62%',flexDirection:'column'}}>
       {ops.map((o:any,i:number)=>{
         const ready=!o.claimed&&o.progress>=o.goal
         return <UiEntity key={o.id} uiTransform={{width:'100%',height:`${100/Math.max(ops.length,4)}%`,flexDirection:'row',alignItems:'center'}} uiBackground={{color:Color4.fromHexString(i%2?'#14161aff':'#25272aff')}}>
           <Label value={o.name} fontSize={mobile?11:15} color={c.white} textAlign="middle-left" uiTransform={{width:'49%',height:'100%',padding:5}}/>
           <Label value={`${o.progress}/${o.goal}   +${o.rp} RP`} fontSize={mobile?11:14} color={c.amber} uiTransform={{width:'30%',height:'100%'}}/>
           <Button value={o.claimed?'CLAIMED':ready?'CLAIM':'LOCKED'} color={ready?c.white:c.muted} fontSize={mobile?11:14} uiTransform={{width:'20%',height:'85%'}} uiBackground={panel} onMouseDown={()=>{if(ready)requestOps('claim',o.id)}}/>
         </UiEntity>
       })}
      </UiEntity>
      <Label value={clientState.localSolo?'LOCAL SOLO  /  RP RESETS ON RESTART':(clientState.operationsFeedback||'COMPLETE OBJECTIVES TO EARN RP')} color={c.muted} fontSize={mobile?10:13} uiTransform={{positionType:'absolute',position:{left:'5%',top:'89%'},width:'90%',height:'7%'}}/>
    </UiEntity>}

 </UiEntity>
}
let operationsTasksOpen=false

function controlsOverlay(){
 if(!clientState.controlsOpen)return null
 const mobile=clientState.isMobile
 const W=mobile?960:1100,H=mobile?620:716
 const inset=Math.round(W*.082),top=Math.round(H*.115)
 const col=Math.floor((W-inset*2-48)/2)
 const box=(x:number,y:number,w:number,h:number)=>({
  positionType:'absolute' as const,position:{left:x,top:y},width:w,height:h,pointerFilter:'none' as const
 })
 const guide=[
  ['01   CHOOSE YOUR MODE','In Co-op, face mutants and drones alone\nor with friends. In PvP, compete against\nother players. Select ENTER EXODUS.'],
  ['02   START AT THE OUTPOST','Open MISSIONS and accept a mission.\nFollow the marker to find a weapon.\nPick up supplies as you explore.'],
  ['03   FOLLOW THE OBJECTIVES','Open the map to find your destination.\nComplete the tasks on your mission panel.\nLook for Memory Packs and Data RAMs.'],
  ['04   EARN REWARDS','Track badges and squad goals in Operations.\nEarn 30 badges to unlock the exclusive\nExodus Soldier uniform.']
 ]
 const controls=mobile?[
  ['MOVE','Use the joystick to move. Drag the screen\nto look around. Tap the minimap to open\nthe full map.'],
  ['COLLECT SUPPLIES','Move close to an item and tap the pickup\nprompt. Check your ammo and supplies\nin the bottom bar.'],
  ['USE THE BOTTOM BAR','Tap a weapon to equip it. Use the fire\ncontrol in combat. Tap RELOAD on the\nselected weapon panel.'],
  ['RECOVER','Tap the medkit, water, shield or life slot\nto use an item. Check health, shield and\nstamina on the right.']
 ]:[
  ['MOVE AND LOOK','WASD   Move       Shift   Sprint\nSpace   Jump       Mouse   Look around\nScroll forward for first-person view.'],
  ['INTERACT AND EXPLORE','Walk near items to collect them automatically.\nTap slots 4–8 for bomb, medkit, water, shield or life.\nClick the minimap for the full map.\nPress F to place the selected structure.'],
  ['COMBAT','1 / 2 / 3   Equip a weapon slot\nLeft click   Fire       E   Reload       4   Bomb\nReplace guns at 0/0. Dry fire to discard.'],
  ['USE SUPPLIES','Click a slot in the bottom bar to use it.\n5   Medkit     6   Water     7   Shield     8   Life\nWatch your health, shield and stamina.']
 ]
 const row=Math.floor((H-2*top-76)/4)
 const column=(items:string[][],x:number,tint:Color4)=>items.map(([title,body],i)=>{
  const y=top+74+i*row
  return <UiEntity key={title} uiTransform={box(x,y,col,row)}>
   <Label value={title} color={tint} fontSize={mobile?15:17} textAlign="middle-left" uiTransform={box(0,0,col,26)}/>
   <Label value={body} color={c.white} fontSize={mobile?14:16} textAlign="middle-left" uiTransform={box(0,26,col,row-31)}/>
  </UiEntity>
 })
 return <UiEntity uiTransform={{positionType:'absolute',position:{left:'50%',top:'50%'},margin:{top:-H/2,left:-W/2},width:W,height:H,zIndex:201,pointerFilter:'block'}} uiBackground={panel}>
  <Label value="PROJECT EXODUS   /   HOW TO PLAY" fontSize={mobile?22:26} color={c.white} textAlign="middle-center" uiTransform={box(inset+110,top,W-2*inset-220,42)}/>
  <Button value="CLOSE" fontSize={14} color={c.white} uiTransform={{...box(W-inset-102,top+3,102,36),pointerFilter:'block',zIndex:203}} uiBackground={{color:c.red}} onMouseDown={()=>clientState.controlsOpen=false}/>
  <UiEntity uiTransform={box(inset,top+55,W-2*inset,2)} uiBackground={{color:c.red}}/>
  <UiEntity uiTransform={box(W/2,top+76,1,4*row-10)} uiBackground={{color:c.muted}}/>
  {column(guide,inset,c.amber)}
  {column(controls,inset+col+48,c.cyan)}
 </UiEntity>
}

function welcomeScreen(){
 if(!clientState.welcomeOpen)return null
 const progress=clientState.welcomeLoadingUntil>0?Math.min(100,Math.max(0,Math.floor((10000-(clientState.welcomeLoadingUntil-Date.now()))/100))):0
 // The image has only an EMPTY decorative frame: no baked-in fill or percentage.
 // Coordinates are matched to the approved 1672x941 image, stretched full screen.
 return <UiEntity uiTransform={{positionType:'absolute',position:{left:0,top:0},width:'100%',height:'100%',zIndex:190,pointerFilter:'block'}} uiBackground={{texture:{src:'Images/ui/exodus-welcome-initializing.png'},textureMode:'stretch'}}>
   <UiEntity uiTransform={{positionType:'absolute',position:{left:'24.7%',top:'58.5%'},width:`${42.0*progress/100}%`,height:'2.35%',zIndex:191,pointerFilter:'none'}} uiBackground={{color:Color4.fromHexString('#ff2828ff')}}/>
 </UiEntity>
}

// Exact approved full-screen artwork; transparent interactive regions match its visible controls.
// All coordinates use the 1672x941 artwork and scale uniformly in landscape.
// Keep the highlighted choice local until Enter Exodus starts deployment.
let menuSelectedMode: GameMode = 'coop-bots'
let modeSettingsOpen = false
let modeSettingsTab: 'gameplay' | 'audio' | 'video' | 'controls' | 'hud' = 'gameplay'
let settingsCrosshair = true
let settingsMinimap = true
let draftCrosshair = true
let draftMinimap = true
// Display a short confirmation even on touch screens without hover.
let feedbackId='', pressedId='', remaining=0
let pendingClick:(()=>void)|undefined
let glowClock=0
const percent=(v:number)=>`${v}%` as `${number}%`
function menuGlow(id:string,w:number,h:number,z:number,accent:Color4,selected:boolean,hover:boolean,down:boolean){
 const elim=id.startsWith('elim-'),enter=id==='enter-exodus',story=id.startsWith('story-'),button=enter||story||id.startsWith('elim-'),cut=elim?6:story?15:button?20:32
 const active=selected||enter||story||(id.startsWith('elim-')&&(hover||down))
 const alpha=down?1:hover&&active ? .98 : selected ? .85 : button ? .62 : .44
 const tint=Color4.create(accent.r,accent.g,accent.b,active?alpha:.22)
 const rect=(x:number,y:number,width:number,height:number,layer:number)=>({
  positionType:'absolute' as const,position:{left:percent(x*100/w),top:percent(y*100/h)},
  width:percent(width*100/w),height:percent(height*100/h),zIndex:layer,pointerFilter:'none' as const
 })
 // Travel at constant speed around the metal frame, including its clipped corners.
 const points=[[cut,0],[w-cut,0],[w,cut],[w,h-cut],[w-cut,h],[cut,h],[0,h-cut],[0,cut],[cut,0]]
 const perimeter=2*(w+h-4*cut)+4*cut*Math.SQRT2
 function spark(offset:number,tail:number){
  let distance=((glowClock/(button?2.6:3.8)+offset+1)%1)*perimeter-tail*10
  if(distance<0)distance+=perimeter
  for(let i=1;i<points.length;i++){
   const [x,y]=points[i-1],dx=points[i][0]-x,dy=points[i][1]-y,len=Math.hypot(dx,dy)
   if(distance>len){distance-=len;continue}
   const size=(elim?34:story?32:button?45:65)*(hover||down?1.23:1)-tail*6
   const color=tail?Color4.create(accent.r,accent.g,accent.b,.9-tail*.16):Color4.White()
   return <UiEntity key={id+'-'+offset+'-'+tail} uiTransform={rect(x+dx*distance/len-size/2,y+dy*distance/len-size/2,size,size,z+5-tail)}
    uiBackground={{texture:{src:'Images/ui/exodus-rim-spark.png',wrapMode:'clamp'},textureMode:'stretch',color}}/>
  }
  return null
 }
 return <UiEntity uiTransform={rect(0,0,w,h,z)}>
   <UiEntity uiTransform={elim?rect(-12,-12,w+24,h+24,z):story?rect(-w*.02,-h*.16,w*1.04,h*1.32,z):rect(-14,-14,w+28,h+28,z)} uiBackground={{texture:{src:elim?'Images/ui/elimination-rim.png':button?'Images/ui/exodus-enter-rim.png':'Images/ui/exodus-mode-rim.png',wrapMode:'clamp'},textureMode:'stretch',color:down?c.white:tint}}/>
   {active&&[0,.5].map(offset=>[4,3,2,1,0].map(tail=>spark(offset,tail)))}
 </UiEntity>
}
function updateMenuFeedback(dt:number){
 if(!clientState.welcomeOpen&&!clientState.cinematicActive)glowClock=(glowClock+Math.min(dt,.08))%49.4
 if(!pressedId)return
 remaining-=dt
 if(remaining>0)return
 const action=pendingClick
 pendingClick=undefined
 pressedId=''
 action?.()
}
function feedbackButton(id:string,left:number,top:number,width:number,height:number,zIndex:number,action:()=>void,mode?:GameMode){
 const selected=!!mode&&menuSelectedMode===mode
 const down=pressedId===id,hover=feedbackId===id
 const elimColors:Record<string,string>={'elim-continue':'#51ff83ff','elim-restart':'#ff3838ff','elim-outpost':'#30dfffff','elim-spectate':'#ffffffff'}
 const accent=Color4.fromHexString(elimColors[id]??(id.startsWith('story-')&&id.includes('data-ram')?'#35e5ffff':(mode||(id==='enter-exodus'?menuSelectedMode:undefined))==='pvp'?'#35caffff':'#ff3838ff'))
 const show=(!mode&&!elimColors[id])||selected||hover||down
 const pct=(v:number)=>`${v}%` as `${number}%`
 return <UiEntity key={id} uiTransform={{positionType:'absolute',position:{left:pct(left),top:pct(top)},width:pct(width),height:pct(height),zIndex,pointerFilter:'block'}}
   uiBackground={{color:Color4.fromHexString('#00000001')}}
   onMouseEnter={()=>{if(!clientState.isMobile&&feedbackId!==id){feedbackId=id;playUiHoverSound()}}}
   onMouseLeave={()=>{if(feedbackId===id)feedbackId=''}}
   onMouseDown={()=>{
     if(pendingClick)return
     playUiSelectSound()
     feedbackId='';pressedId=id;remaining=.12
     if(mode)action()
     else pendingClick=action
   }}>
   {show&&menuGlow(id,width*(elimColors[id]?7.4:16.72),height*(elimColors[id]?7.4:9.41),zIndex+1,accent,selected,hover,down)}
  </UiEntity>
}
function artHotspot(x:number,y:number,w:number,h:number,action:()=>void,mode?:GameMode){
 return feedbackButton(mode||'enter-exodus',x/16.72,y/9.41,w/16.72,h/9.41,142,action,mode)
}
function settingsHotspot(x:number,y:number,w:number,h:number,action:()=>void){
 return <Button value="" fontSize={1} color={Color4.fromHexString('#ffffff00')}
 uiTransform={{positionType:'absolute',position:{left:`${x/16.72}%`,top:`${y/9.41}%`},width:`${w/16.72}%`,height:`${h/9.41}%`,zIndex:188,pointerFilter:'block',borderWidth:0}}
 uiBackground={{color:Color4.fromHexString('#00000001')}} onMouseDown={()=>{playUiSelectSound();action()}}/>
}
function settingsMenu(){
 if(!modeSettingsOpen)return null
 const tabs: Array<['gameplay'|'audio'|'video'|'controls'|'hud',string]>=[['gameplay','GAMEPLAY'],['audio','AUDIO'],['video','VIDEO'],['controls','CONTROLS'],['hud','UI / HUD']]
 const info=modeSettingsTab==='audio'?'AUDIO\\n\\nVolume and music controls are managed by the Decentraland client.':modeSettingsTab==='video'?'VIDEO\\n\\nGraphics quality and FPS are managed by the Decentraland client.':modeSettingsTab==='controls'?'CONTROLS\\n\\nPC: WASD Move  |  Shift Sprint  |  Space Jump\\nLeft Click Shoot  |  1-3 Weapons  |  4 Bomb\\n5 Medkit  |  6 Water  |  E Interact / Use / Reload  |  F Build\\n\\nMobile: Touch joystick, fire and item controls.':''
 return <UiEntity uiTransform={{positionType:'absolute',position:{left:0,top:0},width:'100%',height:'100%',zIndex:180,pointerFilter:'block'}} uiBackground={{texture:{src:'Images/ui/exodus-settings-approved.png'},textureMode:'stretch'}}>
  {tabs.map((t,i)=><UiEntity key={i} uiTransform={{positionType:'absolute',position:{left:'9%',top:`${(204+i*106)/9.41}%`},width:'16.5%',height:'8.3%',borderWidth:modeSettingsTab===t[0]?3:0,borderColor:c.red,pointerFilter:'none'}}/>)}
  <Label value={modeSettingsTab==='gameplay'?'GAMEPLAY':modeSettingsTab==='hud'?'UI / HUD':modeSettingsTab.toUpperCase()} fontSize={clientState.isMobile?21:32} color={c.red} uiTransform={{positionType:'absolute',position:{left:'33%',top:'34%'},width:'53%',height:'7%',pointerFilter:'none'}}/>
  {(modeSettingsTab==='gameplay'||modeSettingsTab==='hud')?<UiEntity uiTransform={{width:'100%',height:'100%',pointerFilter:'none'}}>
   <Button value={`CROSSHAIR  ${draftCrosshair?'ON':'OFF'}`} fontSize={clientState.isMobile?13:22} color={c.white} uiTransform={{positionType:'absolute',position:{left:'34%',top:'45%'},width:'48%',height:'9%',borderWidth:2,borderColor:c.red,pointerFilter:'block'}} uiBackground={{color:Color4.fromHexString('#24272eff')}} onMouseDown={()=>draftCrosshair=!draftCrosshair}/>
   <Button value={`MINIMAP  ${draftMinimap?'ON':'OFF'}`} fontSize={clientState.isMobile?13:22} color={c.white} uiTransform={{positionType:'absolute',position:{left:'34%',top:'58%'},width:'48%',height:'9%',borderWidth:2,borderColor:c.red,pointerFilter:'block'}} uiBackground={{color:Color4.fromHexString('#24272eff')}} onMouseDown={()=>draftMinimap=!draftMinimap}/>
  </UiEntity>:<Label value={info} fontSize={clientState.isMobile?13:21} color={c.white} textAlign="middle-center" uiTransform={{positionType:'absolute',position:{left:'32%',top:'43%'},width:'54%',height:'29%',pointerFilter:'none'}}/>}
  {tabs.map((t,i)=>settingsHotspot(150,204+i*106,275,78,()=>modeSettingsTab=t[0]))}
  {settingsHotspot(1420,80,125,105,()=>{modeSettingsOpen=false})}
  {settingsHotspot(835,777,285,73,()=>{draftCrosshair=true;draftMinimap=true})}
  {settingsHotspot(1150,777,340,73,()=>{settingsCrosshair=draftCrosshair;settingsMinimap=draftMinimap;modeSettingsOpen=false})}
 </UiEntity>
}
function lobby(){
 if(clientState.welcomeOpen||clientState.joining||clientState.joined||clientState.cinematicActive)return null
 return <UiEntity uiTransform={{positionType:'absolute',position:{left:0,top:0},width:'100%',height:'100%',zIndex:120,pointerFilter:'block'}} uiBackground={{texture:{src:clientState.isMobile?'Images/ui/exodus-modes-mobile-landscape.png':'Images/ui/exodus-modes-pc.png'},textureMode:'stretch'}}>

  {artHotspot(356,183,500,640,()=>{menuSelectedMode='coop-bots'},'coop-bots')}
  {artHotspot(875,183,480,640,()=>{menuSelectedMode='pvp'},'pvp')}
  {clientState.connectionError&&<Label value={clientState.connectionError} fontSize={22} textAlign="middle-center" color={Color4.White()} uiTransform={{positionType:'absolute',position:{left:0,top:'97%'},width:'100%',height:'3%',zIndex:150,pointerFilter:'none'}}/>}
  {artHotspot(530,835,624,76,()=>requestJoin(menuSelectedMode))}
 </UiEntity>
}

// Each third of the status atlas contains a complete plate and its own icon.
function statusPlate(row:0|1|2,title:string,progress:number){
 const mobile=clientState.isMobile,enemy=row===0
 const w=mobile?252:enemy?342:414,h=Math.round(w/4.5)
 const pct=Math.max(0,Math.min(100,Math.round(progress*100)))
 const accent=enemy?c.red:row===1?c.cyan:c.amber
 return <UiEntity uiTransform={{positionType:'absolute',position:enemy?{left:'50%',top:'58%'}:{left:'50%',bottom:mobile?82:118},margin:{left:-w/2,top:0,right:0,bottom:0},width:w,height:h,overflow:'hidden',pointerFilter:'none',zIndex:35}}>
   <UiEntity uiTransform={{positionType:'absolute',position:{left:0,top:-row*h},width:w,height:h*3,pointerFilter:'none'}} uiBackground={{texture:{src:'Images/ui/exodus-status.png'},textureMode:'stretch'}}/>
   <Label value={title} fontSize={enemy?(mobile?10:14):(mobile?11:15)} color={c.white} textAlign="middle-left" uiTransform={{positionType:'absolute',position:{left:'24%',top:'15%'},width:enemy?'48%':'59%',height:'39%',pointerFilter:'none'}}/>
   <Label value={enemy?clientState.enemyTargetHp+'/'+clientState.enemyTargetMaxHp:pct+'%'} textAlign="middle-right" fontSize={mobile?10:14} color={accent} uiTransform={{positionType:'absolute',position:{left:enemy?'72%':'81%',top:'15%'},width:enemy?'23%':'14%',height:'39%',pointerFilter:'none'}}/>
   <UiEntity uiTransform={{positionType:'absolute',position:{left:'24%',top:'59%'},width:'71%',height:'14%',pointerFilter:'none'}} uiBackground={{color:enemy?Color4.fromHexString('#17090cff'):c.soft}}>
     {enemy&&clientState.enemyHitLoss>0?<UiEntity uiTransform={{positionType:'absolute',position:{left:0,top:0},width:`${Math.min(100,(progress+clientState.enemyHitLoss/Math.max(1,clientState.enemyTargetMaxHp))*100)}%`,height:'100%',pointerFilter:'none'}} uiBackground={{color:Color4.fromHexString('#ffca70ff')}}/>:null}
     <UiEntity uiTransform={{width:`${enemy?Math.min(100,Math.max(0,progress*100)):pct}%`,height:'100%',pointerFilter:'none'}} uiBackground={{color:accent}}/>
   </UiEntity>
 </UiEntity>
}
function enemyTarget(){
 return clientState.enemyTargetName?statusPlate(0,clientState.enemyTargetName,clientState.enemyTargetHp/Math.max(1,clientState.enemyTargetMaxHp)):null
}
function droneAlert(){if(!clientState.droneAlert)return null;return <Label value={clientState.droneAlert} fontSize={18} color={c.red} uiTransform={{positionType:'absolute',position:{left:'50%',top:130},margin:{top:0,right:0,bottom:0,left:-250},width:500,height:46,padding:10,borderColor:c.red,borderWidth:2}} uiBackground={panel}/>}
function damageIndicator(){const d=clientState.damageDirection;if(!d)return null;if(d==='LEFT')return <Label value="▲ LEFT" fontSize={24} color={c.red} uiTransform={{positionType:'absolute',position:{left:35,top:480},width:110,height:42,pointerFilter:'none'}}/>;if(d==='RIGHT')return <Label value="RIGHT ▲" fontSize={24} color={c.red} uiTransform={{positionType:'absolute',position:{right:35,top:480},width:110,height:42,pointerFilter:'none'}}/>;return <Label value={`▲ ${d}`} fontSize={24} color={c.red} uiTransform={{positionType:'absolute',position:d==='FRONT'?{left:'50%',top:115}:{left:'50%',bottom:120},margin:{top:0,right:0,bottom:0,left:-55},width:110,height:42,pointerFilter:'none'}}/>}
function note(){if(clientState.insideOutpost||clientState.welcomeOpen||clientState.cinematicActive||(!clientState.joined&&!clientState.joining))return null;const m=getMatchState(),counts=enemyCounts(),i=Math.max(0,Math.min(GENERATED_MISSIONS.length-1,clientState.missionAcceptedIndex>=0?clientState.missionAcceptedIndex:0)),gm=GENERATED_MISSIONS[i],missionSummary=`${gm.name} — M ${counts.mutants} • D ${counts.drones} • K ${counts.kings} • RAM ${clientState.missionDataRamFound}/${gm.ram} • MP ${clientState.missionMemoryFound}/${gm.memory}`,text=clientState.notification||(clientState.joining?'Deployment selected - preparing loadout':missionSummary);if(!text)return null;return <Label value={text} fontSize={14} color={c.white} uiTransform={{positionType:'absolute',position:{left:'50%',top:78},margin:{top:0,right:0,bottom:0,left:-250},width:500,height:38,padding:8}} uiBackground={panel}/>}
function mobile(){
 if(!clientState.isMobile||clientState.missionTerminalOpen||clientState.badgesOpen||clientState.dataStoryOpen||clientState.memoryStoryOpen||clientState.mapOpen)return null
 return build()
}

function deathView(){
 const w=steelHud.hudWidth(clientState.isMobile?540:690),compact=w<560
 const inner=w*.84,iconSize=compact?34:48
 const source=deathShot.source.toUpperCase(),remaining=Math.max(0,1-deathShot.progress)
 const line=inner-iconSize-12
 const font=Math.min(compact?18:23,Math.max(12,Math.floor(line/(Math.max(1,source.length)*.72))))
 return <UiEntity uiTransform={{positionType:'absolute',width:'100%',height:'100%',alignItems:'center',justifyContent:'flex-end',flexDirection:'column',padding:{bottom:clientState.isMobile?14:44},pointerFilter:'block',zIndex:170}}>
  <UiEntity uiTransform={{width:w,height:compact?198:188,flexDirection:'column',justifyContent:'center',alignItems:'center'}} uiBackground={steelHud.steel}>
   <UiEntity uiTransform={{width:inner,height:52,flexDirection:'row',alignItems:'center',justifyContent:'space-between'}}>
    <UiEntity uiTransform={{width:iconSize,height:iconSize}} uiBackground={{texture:{src:'Images/ui/skull.png'},textureMode:'stretch',color:steelHud.red}}/>
    <UiEntity uiTransform={{width:line,height:52,flexDirection:'column',justifyContent:'center',alignItems:'flex-start'}}>
     <Label value="ELIMINATED BY" fontSize={12} color={steelHud.red} uiTransform={{height:18}}/>
     <Label value={source} fontSize={font} color={steelHud.white} uiTransform={{height:30}}/>
    </UiEntity>
   </UiEntity>
   {steelHud.caption(deathShot.hint,inner,compact?52:36,compact?13:16,steelHud.gold)}
   <UiEntity uiTransform={{width:inner,height:48,alignItems:'center',flexDirection:'row',justifyContent:'space-between'}}>
    {steelHud.meter(inner-(compact?152:202),remaining,steelHud.red)}
    {steelHud.steelAction('SKIP DEATH CAM',compact?140:180,44,skipDeathCam)}
   </UiEntity>
  </UiEntity>
 </UiEntity>
}
function elimination(){
  const p=getLocalPlayerState()
  if(!p||p.alive||clientState.eliminationDismissed)return null
  if(deathShot.active)return deathView()
  const size=clientState.isMobile?610:740
  // Button bounds measured on the square elimination artwork.
  const hotspot=(id:string,top:number,action:()=>void)=>feedbackButton(id,9.4,top,81.2,10,152,()=>{
    if(getLocalPlayerState()?.alive===false&&!clientState.eliminationDismissed)action()
  })
  return <UiEntity uiTransform={{positionType:'absolute',position:{left:0,top:0},width:'100%',height:'100%',alignItems:'center',justifyContent:'center',zIndex:150,pointerFilter:'block'}} uiBackground={{color:Color4.fromHexString('#04060985')}}>
    <UiEntity uiTransform={{width:size,height:size,zIndex:151}} uiBackground={{texture:{src:'Images/ui/exodus-elimination.png'},textureMode:'stretch'}}>
      <Label value={deathHint(p.deathCause)} fontSize={clientState.isMobile?14:17} color={c.amber} uiTransform={{positionType:'absolute',position:{left:0,top:size+6},width:size,height:38}} uiBackground={panel}/>
      {hotspot('elim-continue',40.5,()=>requestRespawn('continue'))}
      {hotspot('elim-restart',52.2,()=>requestRespawn('rejoin'))}
      {hotspot('elim-outpost',63.6,()=>requestRespawn('outpost'))}
      {hotspot('elim-spectate',75,()=>clientState.eliminationDismissed=true)}
    </UiEntity>

  </UiEntity>
}

const BADGES=[
['FIRST STEPS','Complete your first Project Exodus mission.','missionsCompleted',1],
['SCAVENGER','Loot 50 items. Every individual pickup counts.','lootCollected',50],
['SUPPLIER','Deliver supplies to the Outpost through supply objectives.','suppliesDelivered',10],
['CLEAN SWEEP','Complete a mission after eliminating every required enemy.','cleanSweeps',1],
['OUTPOST HERO','Complete the Outpost objective / defense mission.','outpostDefenses',1],
['PLANT RUNNER','Complete the Plant objective.','missionType',3],
['DOCKS DEALER','Complete the Docks objective.','missionType',4],
['ARENA CHAMPION','Complete the Arena objective.','missionType',5],
['EXPLORER','Discover all 8 named Project Exodus locations.','locations',8],
['LOOT MASTER','Collect all rare loot rewards: find 5 legendary/rare loot drops.','legendaryLoot',5],
['DRONE HUNTER','Eliminate 50 Drones.','droneKills',50],
['MUTANT SLAYER','Eliminate 50 Mutants.','mutantKills',50],
['SHARPSHOOTER','Land 100 confirmed headshots on hostile targets.','headshots',100],
['SURVIVOR','Use 100 medkits.','medkitsUsed',100],
['EXPLOSIVE EXPERT','Use 50 bombs or explosives during combat.','explosivesUsed',50],
['AMMO COLLECTOR','Pick up a total of 500 ammunition rounds.','ammoRoundsCollected',500],
['GEAR MASTER','Collect every gear type at least once.','gearTypes',8],
['EXPLORER','Discover all 8 named Project Exodus locations.','locations',8],
['LOOT CHAMPION','Collect at least one rare / legendary loot reward.','legendaryLoot',1],
['MISSION MASTER','Complete all 10 Project Exodus mission types.','missionTypes',10],
['LEGENDARY LOOTER','Find 5 legendary loot rewards. A legendary reward is discovered every 25th pickup.','legendaryLoot',5],
['GEAR COLLECTOR','Collect 100 weapon/ammunition gear pickups.','weaponsCollected',100],
['SCOUT MASTER','Discover all 8 named locations on the Project Exodus map.','locations',8],
['LOOT LEGEND','Collect 500 individual loot pickups.','lootCollected',500],
['MISSION SPECIALIST','Complete all 10 unique mission types at least once.','missionTypes',10],
['SPEED RUNNER','Complete a mission in under 5 minutes.','speedRuns',1],
['NIGHT OPS','Complete a mission during the night cycle.','nightMissions',1],
['LONE WOLF','Complete 10 solo missions.','soloMissions',10],
['TEAM PLAYER','Complete 10 co-op missions with other survivors.','coopMissions',10],
['EXODUS ELITE','Unlock all 29 previous Project Exodus badges.','all',29]
] as const
function bitCount(n:number){let c=0;for(let v=n>>>0;v;v>>>=1)c+=v&1;return c}
function badgeProgress(p:any,b:any): number{if(!p)return 0;if(b[2]==='all')return BADGES.slice(0,29).filter(x=>badgeProgress(p,x)>=x[3]).length;if(b[2]==='locations')return bitCount(Number(p.locationsDiscovered??0));if(b[2]==='missionTypes')return bitCount(Number(p.missionTypesMask??0)&1023);if(b[2]==='gearTypes')return bitCount(Number(p.gearTypesMask??0)&255);if(b[2]==='missionType')return (Number(p.missionTypesMask??0)&(1<<(Number(b[3])-1)))?Number(b[3]):0;return Math.max(0,Number(p[b[2]]??0))}
function badgeCollection(){
 if(!clientState.badgesOpen)return null
 const p:any=getLocalPlayerState(),earned=BADGES.filter(b=>badgeProgress(p,b)>=b[3]).length,sel=BADGES[Math.max(0,Math.min(29,clientState.selectedBadge))],prog=badgeProgress(p,sel),unlocked=prog>=sel[3]
 const mobileBadgeScale=clientState.isMobile?.58:1
 const cols=6,cellW=149*mobileBadgeScale,cellH=132*mobileBadgeScale,startX=72*mobileBadgeScale,startY=164*mobileBadgeScale
 const selectedPct=Math.max(0,Math.min(100,Math.round(prog/Math.max(1,Number(sel[3]))*100)))
 return <UiEntity uiTransform={clientState.isMobile?{positionType:'absolute',position:{left:'50%',top:'50%'},margin:{top:-278,right:0,bottom:0,left:-412},width:824,height:557,zIndex:100,pointerFilter:'block'}:{positionType:'absolute',position:{left:'50%',top:'50%'},margin:{top:-480,right:0,bottom:0,left:-710},width:mobileTerminalPx(1420),height:mobileTerminalPx(960),zIndex:100,pointerFilter:'block'}} uiBackground={{color:Color4.fromHexString('#00000000')}}>

   <UiEntity uiTransform={{positionType:'absolute',position:{left:0,top:0},width:'100%',height:'100%',zIndex:101,pointerFilter:'none'}} uiBackground={terminalArt}/>
   <Label value="PROJECT EXODUS — ACHIEVEMENT DATABASE" fontSize={clientState.isMobile?15:24} color={c.white} uiTransform={{positionType:'absolute',position:{left:mobileTerminalPx(232),top:mobileTerminalPx(61)},width:mobileTerminalPx(820),height:mobileTerminalPx(42),zIndex:103}}/>
   <Label value={`${earned}/30`} fontSize={22} color={c.white} uiTransform={{positionType:'absolute',position:{left:mobileTerminalPx(1105),top:mobileTerminalPx(61)},width:mobileTerminalPx(105),height:mobileTerminalPx(42),zIndex:103}}/>
   <Button value="CLOSE" fontSize={16} color={c.white} uiTransform={{positionType:'absolute',position:clientState.isMobile?{right:mobileTerminalPx(34),top:mobileTerminalPx(42)}:{left:mobileTerminalPx(1230),top:mobileTerminalPx(55)},width:mobileTerminalPx(135),height:mobileTerminalPx(94),zIndex:112}} uiBackground={{color:clientState.isMobile?c.red:Color4.fromHexString('#00000001')}} onMouseEnter={()=>playUiHoverSound()} onMouseDown={()=>{playUiSelectSound();clientState.badgesOpen=false}}/>
   {BADGES.map((b,i)=>{const col=i%cols,row=Math.floor(i/cols),x=startX+col*cellW,y=startY+row*cellH,v=badgeProgress(p,b),goal=Math.max(1,Number(b[3])),pct=Math.max(0,Math.min(100,Math.round(v/goal*100))),ok=v>=goal,hover=clientState.hoveredMenuButton===`badge-old-${i}`,src=`Images/badges/badge-${String(i+1).padStart(2,'0')}${ok?'':'-locked'}.png`;return <UiEntity key={i} uiTransform={{positionType:'absolute',position:{left:x,top:y},width:118*mobileBadgeScale,height:116*mobileBadgeScale,zIndex:103}} uiBackground={panel}><UiEntity uiTransform={{positionType:'absolute',position:{left:14*mobileBadgeScale,top:2*mobileBadgeScale},width:90*mobileBadgeScale,height:82*mobileBadgeScale,pointerFilter:'none'}} uiBackground={{texture:{src},textureMode:'stretch'}}/><UiEntity uiTransform={{positionType:'absolute',position:{left:8*mobileBadgeScale,top:82*mobileBadgeScale},width:102*mobileBadgeScale,height:6*mobileBadgeScale,pointerFilter:'none'}} uiBackground={{color:Color4.fromHexString('#34393eff')}}><UiEntity uiTransform={{width:`${pct}%`,height:6,pointerFilter:'none'}} uiBackground={{color:ok?c.green:c.red}}/></UiEntity><Label value={`${String(i+1).padStart(2,'0')}  ${pct}%  ${Math.min(v,goal)}/${goal}`} fontSize={7} color={hover||i===clientState.selectedBadge?c.amber:c.white} uiTransform={{positionType:'absolute',position:{left:3*mobileBadgeScale,top:91*mobileBadgeScale},width:112*mobileBadgeScale,height:14*mobileBadgeScale,pointerFilter:'none'}}/><Button value="" uiTransform={{positionType:'absolute',position:{left:0,top:0},width:118*mobileBadgeScale,height:116*mobileBadgeScale,zIndex:112}} uiBackground={{color:Color4.fromHexString('#00000001')}} onMouseEnter={()=>{clientState.hoveredMenuButton=`badge-old-${i}`;playUiHoverSound()}} onMouseLeave={()=>{if(clientState.hoveredMenuButton===`badge-old-${i}`)clientState.hoveredMenuButton=''}} onMouseDown={()=>{playUiSelectSound();clientState.selectedBadge=i}}/></UiEntity>})}
   <Label value={unlocked?'◇ 3D HOLOGRAM — UNLOCKED ◇':'◇ 3D HOLOGRAM — LOCKED ◇'} fontSize={clientState.isMobile?10:12} color={unlocked?c.cyan:c.muted} textAlign="middle-center" uiTransform={{positionType:'absolute',position:{left:mobileTerminalPx(1044),top:mobileTerminalPx(207)},width:mobileTerminalPx(318),height:mobileTerminalPx(22),zIndex:103}}/>
   <UiEntity uiTransform={{positionType:'absolute',position:{left:mobileTerminalPx(1074),top:mobileTerminalPx(236)},width:mobileTerminalPx(255),height:mobileTerminalPx(255),zIndex:103,pointerFilter:'none'}} uiBackground={{texture:{src:`Images/badges/badge-${String(clientState.selectedBadge+1).padStart(2,'0')}${unlocked?'':'-locked'}.png`},textureMode:'stretch'}}/>
   <Label value={`${String(clientState.selectedBadge+1).padStart(2,'0')} — ${sel[0]}`} fontSize={clientState.isMobile?12:15} color={unlocked?c.cyan:c.white} textAlign="middle-center" uiTransform={{positionType:'absolute',position:{left:mobileTerminalPx(1046),top:mobileTerminalPx(525)},width:mobileTerminalPx(316),height:mobileTerminalPx(40),zIndex:103}}/>
   <Label value={`OBJECTIVE\n${sel[1]}`} fontSize={clientState.isMobile?11:12} color={c.white} textAlign="middle-center" uiTransform={{positionType:'absolute',position:{left:mobileTerminalPx(1048),top:mobileTerminalPx(574)},width:mobileTerminalPx(312),height:mobileTerminalPx(70),zIndex:103}}/>
   <Label value={`PROGRESS   ${Math.min(prog,Number(sel[3]))} / ${sel[3]}   (${selectedPct}%)`} fontSize={clientState.isMobile?11:12} color={c.white} textAlign="middle-center" uiTransform={{positionType:'absolute',position:{left:mobileTerminalPx(1048),top:mobileTerminalPx(661)},width:mobileTerminalPx(312),height:mobileTerminalPx(20),zIndex:103}}/>
   <UiEntity uiTransform={{positionType:'absolute',position:{left:mobileTerminalPx(1048),top:mobileTerminalPx(696)},width:mobileTerminalPx(312),height:mobileTerminalPx(10),zIndex:103}} uiBackground={{color:Color4.fromHexString('#34393eff')}}><UiEntity uiTransform={{width:`${selectedPct}%`,height:mobileTerminalPx(10)}} uiBackground={{color:unlocked?c.green:c.red}}/></UiEntity>
   <Label value={unlocked?'BADGE UNLOCKED\nCampaign achievement completed.':'Complete the objective above to unlock this badge.'} fontSize={clientState.isMobile?11:9} color={c.white} textAlign="middle-center" uiTransform={{positionType:'absolute',position:{left:mobileTerminalPx(1048),top:mobileTerminalPx(733)},width:mobileTerminalPx(312),height:mobileTerminalPx(52),zIndex:103}}/>
 </UiEntity>
}
function scopeOverlay(){if(aimingIn()||!clientState.scopeToggled)return null;const p=getLocalPlayerState();if(noScope(p))return null;return <UiEntity uiTransform={{positionType:'absolute',position:{left:0,top:0},width:'100%',height:'100%',zIndex:90,pointerFilter:'none'}} uiBackground={{texture:{src:'Images/scope-overlay.png'},textureMode:'stretch'}}><Label value="5x ZOOM" fontSize={18} color={c.red} uiTransform={{positionType:'absolute',position:{right:70,top:52},width:130,height:34}}/><Button value="EXIT SCOPE" fontSize={16} color={c.white} uiTransform={{positionType:'absolute',position:{right:45,bottom:45},width:180,height:48,borderColor:c.line,borderWidth:2,pointerFilter:'block'}} uiBackground={{color:c.red}} onMouseDown={toggleScope}/></UiEntity>}


function memoryPickup(){
 if(!clientState.memoryPickupActive)return null
 const memory=clientState.memoryPickupKind==='memory'
 const progress=clientState.memoryPickupProgress
 return statusPlate(memory?2:1,(memory?'MEMORY PACK':'DATA RAM')+'  '+Math.min(10,Math.floor(progress*10))+'/10s',progress)
}

function storyPage(src:string,advance:()=>void){
 // Embedded button bounds on the 1600 x 900 artwork, including off-center pages.
 const page=src.match(/memory-pack-(\d\d-\d\d)\.jpg$/)?.[1]
 const bounds:Record<string,number[]>={
  '09-01':[656,836,286,52],'09-02':[695,846,210,42],'09-03':[684,834,232,44],
  '09-04':[654,836,290,48],'09-05':[682,832,236,50],
  '10-01':[682,836,236,48],'10-02':[662,840,270,46],'10-03':[1264,810,262,48],
  '10-04':[598,830,404,50],'10-05':[658,826,284,52]
 }
 const [x,y,w,h]=page&&page!=='01-01'?(bounds[page]??[628,826,342,50]):[624.8,809.1,350.4,63.9]
 return <UiEntity uiTransform={{positionType:'absolute',position:{left:0,top:0},width:'100%',height:'100%',alignItems:'center',justifyContent:'center',zIndex:250,pointerFilter:'block'}} uiBackground={{color:Color4.fromHexString('#000000f4')}}>
  <UiEntity uiTransform={{width:clientState.isMobile?'92%':1600,height:clientState.isMobile?'92%':900,positionType:'relative',pointerFilter:'block'}} uiBackground={{texture:{src},textureMode:'stretch'}}>
    {feedbackButton('story-'+src,x/16,y/9,w/16,h/9,252,advance)}
  </UiEntity>
 </UiEntity>
}
function memoryStoryPopup(){
 if(!clientState.memoryStoryOpen)return null
 const index=Math.max(1,clientState.memoryStoryIndex)
  const memoryPackPages:Record<number,string[]>={
  1:['Images/story/memory-packs/memory-pack-01-01.jpg','Images/story/memory-packs/memory-pack-01-02.jpg','Images/story/memory-packs/memory-pack-01-03.jpg','Images/story/memory-packs/memory-pack-01-04.jpg','Images/story/memory-packs/memory-pack-01-05.jpg','Images/story/memory-packs/memory-pack-01-06.jpg'],
  2:['Images/story/memory-packs/memory-pack-02-01.jpg','Images/story/memory-packs/memory-pack-02-02.jpg','Images/story/memory-packs/memory-pack-02-03.jpg','Images/story/memory-packs/memory-pack-02-04.jpg','Images/story/memory-packs/memory-pack-02-05.jpg','Images/story/memory-packs/memory-pack-02-06.jpg'],
  3:['Images/story/memory-packs/memory-pack-03-01.jpg','Images/story/memory-packs/memory-pack-03-02.jpg','Images/story/memory-packs/memory-pack-03-03.jpg','Images/story/memory-packs/memory-pack-03-04.jpg','Images/story/memory-packs/memory-pack-03-05.jpg','Images/story/memory-packs/memory-pack-03-06.jpg','Images/story/memory-packs/memory-pack-03-07.jpg'],
  4:['Images/story/memory-packs/memory-pack-04-01.jpg','Images/story/memory-packs/memory-pack-04-02.jpg','Images/story/memory-packs/memory-pack-04-03.jpg','Images/story/memory-packs/memory-pack-04-04.jpg','Images/story/memory-packs/memory-pack-04-05.jpg','Images/story/memory-packs/memory-pack-04-06.jpg'],
  5:['Images/story/memory-packs/memory-pack-05-01.jpg','Images/story/memory-packs/memory-pack-05-02.jpg','Images/story/memory-packs/memory-pack-05-03.jpg','Images/story/memory-packs/memory-pack-05-04.jpg','Images/story/memory-packs/memory-pack-05-05.jpg','Images/story/memory-packs/memory-pack-05-06.jpg'],
  6:['Images/story/memory-packs/memory-pack-06-01.jpg','Images/story/memory-packs/memory-pack-06-02.jpg','Images/story/memory-packs/memory-pack-06-03.jpg','Images/story/memory-packs/memory-pack-06-04.jpg','Images/story/memory-packs/memory-pack-06-05.jpg','Images/story/memory-packs/memory-pack-06-06.jpg'],
  7:['Images/story/memory-packs/memory-pack-07-01.jpg','Images/story/memory-packs/memory-pack-07-02.jpg','Images/story/memory-packs/memory-pack-07-03.jpg','Images/story/memory-packs/memory-pack-07-04.jpg','Images/story/memory-packs/memory-pack-07-05.jpg','Images/story/memory-packs/memory-pack-07-06.jpg'],
  8:['Images/story/memory-packs/memory-pack-08-01.jpg','Images/story/memory-packs/memory-pack-08-02.jpg','Images/story/memory-packs/memory-pack-08-03.jpg','Images/story/memory-packs/memory-pack-08-04.jpg','Images/story/memory-packs/memory-pack-08-05.jpg','Images/story/memory-packs/memory-pack-08-06.jpg'],
  9:['Images/story/memory-packs/memory-pack-09-01.jpg','Images/story/memory-packs/memory-pack-09-02.jpg','Images/story/memory-packs/memory-pack-09-03.jpg','Images/story/memory-packs/memory-pack-09-04.jpg','Images/story/memory-packs/memory-pack-09-05.jpg'],
  10:['Images/story/memory-packs/memory-pack-10-01.jpg','Images/story/memory-packs/memory-pack-10-02.jpg','Images/story/memory-packs/memory-pack-10-03.jpg','Images/story/memory-packs/memory-pack-10-04.jpg','Images/story/memory-packs/memory-pack-10-05.jpg'],
 }
 const pages=memoryPackPages[index]??[]
 const page=Math.min(clientState.memoryStoryPage,Math.max(0,pages.length-1)),hasNext=page<pages.length-1
 return storyPage(pages[page],()=>{
   if(hasNext)clientState.memoryStoryPage++
   else{clientState.memoryStoryOpen=false;clientState.memoryStoryPage=0;setStoryMusic(false)}
 })
}

function cinematicOverlay(){if(!clientState.cinematicActive)return null;return <UiEntity uiTransform={{positionType:'absolute',position:{left:0,top:0},width:'100%',height:'100%',zIndex:200,pointerFilter:'block'}} uiBackground={{color:Color4.fromHexString('#00000001')}}><Button value="[ F ]  SKIP CINEMATIC" fontSize={20} color={c.white} uiTransform={{positionType:'absolute',position:clientState.isMobile?{right:245,bottom:34}:{right:52,bottom:48},width:300,height:60,borderColor:c.red,borderWidth:2,zIndex:203}} uiBackground={{color:Color4.fromHexString('#080b0edd')}} onMouseDown={finishIntroCinematic}/></UiEntity>}
function dataStoryPopup(){
 if(!clientState.dataStoryOpen)return null
 const index=Math.max(1,clientState.dataStoryIndex)
 const dataRamPages:Record<number,string[]>={
 1:['Images/story/data-rams/data-ram-01-01.jpg','Images/story/data-rams/data-ram-01-02.jpg'],
 2:['Images/story/data-rams/data-ram-02-01.jpg'],3:['Images/story/data-rams/data-ram-03-01.jpg'],4:['Images/story/data-rams/data-ram-04-01.jpg'],
 5:['Images/story/data-rams/data-ram-05-01.jpg'],6:['Images/story/data-rams/data-ram-06-01.jpg'],7:['Images/story/data-rams/data-ram-07-01.jpg'],
 8:['Images/story/data-rams/data-ram-08-01.jpg'],9:['Images/story/data-rams/data-ram-09-01.jpg'],
 10:['Images/story/data-rams/data-ram-10-01.jpg','Images/story/data-rams/data-ram-10-02.jpg','Images/story/data-rams/data-ram-10-03.jpg'],
 11:['Images/story/data-rams/data-ram-11-01.jpg'],12:['Images/story/data-rams/data-ram-12-01.jpg','Images/story/data-rams/data-ram-12-02.jpg'],
 13:['Images/story/data-rams/data-ram-13-01.jpg','Images/story/data-rams/data-ram-13-02.jpg','Images/story/data-rams/data-ram-13-03.jpg'],
 14:['Images/story/data-rams/data-ram-14-01.jpg','Images/story/data-rams/data-ram-14-02.jpg','Images/story/data-rams/data-ram-14-03.jpg','Images/story/data-rams/data-ram-14-04.jpg']
 }
 const pages=dataRamPages[index]??[]
 const page=Math.min(clientState.dataStoryPage,Math.max(0,pages.length-1)),hasNext=page<pages.length-1
 return storyPage(pages[page],()=>{
   if(hasNext)clientState.dataStoryPage++
   else{clientState.dataStoryOpen=false;clientState.dataStoryPage=0;setStoryMusic(false)}
 })
}

function soldierGuideDialog(){
 if(!guideState.open||clientState.welcomeOpen||clientState.cinematicActive)return null
 const p=Math.max(0,Math.min(4,guideState.step))
 const white=Color4.fromHexString('#f3f7ffff')
 const red=Color4.fromHexString('#ff5367ff')
 const messages=[
 'Welcome to Exodus Soldier. We hope you have received all the information, but here is a quick recap.',
 'Select a Mission. Recover Data RAMs and Memory Packs to uncover the truth behind the Blackout. Terminals are in all four corners of the Outpost, so explore them.',
 'Trace your performance and obtain exclusive badges. Obtain the 30th Badge to fully join the squad and receive your exclusive uniform.',
 'Soldier, check your OPERATIONS menu for Daily, Weekly and Squad Operations. Complete objectives, earn rewards and work with your squad to rise through the ranks.',
 'Do not wait, Soldier! Go to the Mission Terminal and pick your mission. Explore the four corners of the Outpost!'
 ]
 const titles=['WELCOME TO EXODUS SOLDIER','SELECT A MISSION','TRACE YOUR PERFORMANCE','CHECK YOUR OPERATIONS','START YOUR MISSION']
 const art=['Images/ui/exodus-guide-speech-step-1.png','Images/ui/exodus-guide-speech-step-2.png','Images/ui/exodus-guide-speech-step-3.png','Images/ui/exodus-guide-speech-step-4.png','Images/ui/exodus-guide-speech-step-5.png']
 return <UiEntity uiTransform={{positionType:'absolute',position:{left:0,top:0},width:'100%',height:'100%',zIndex:200,pointerFilter:'none'}}>
  <UiEntity uiTransform={{positionType:'absolute',position:{left:'21%',top:'59%'},width:'58%',height:'39%',zIndex:210,pointerFilter:'none'}} uiBackground={{texture:{src:art[p]},textureMode:'stretch'}}>
   {/* Shared portrait covers the baked ID on each 1568 x 578 briefing panel. */}
   <UiEntity uiTransform={{positionType:'absolute',position:{left:'3.76%',top:'10.38%'},width:'31.5%',height:'77.16%',pointerFilter:'none',zIndex:211}} uiBackground={{texture:{src:'Images/ui/exodus-guide-onyx-id.png'},textureMode:'stretch'}}/>
   <UiEntity uiTransform={{positionType:'absolute',position:{left:'65.5%',top:'76%'},width:'14%',height:'18%',pointerFilter:'block',zIndex:220}} onMouseDown={()=>guideClose()}/>
   <UiEntity uiTransform={{positionType:'absolute',position:{left:'81.5%',top:'76%'},width:'16%',height:'18%',pointerFilter:'block',zIndex:221}} onMouseDown={()=>guideNext()}/>
  </UiEntity>
  {p>=2&&<UiEntity uiTransform={{positionType:'absolute',position:{left:'33%',top:'33%'},width:'34%',height:'24%',zIndex:208,pointerFilter:'none'}} uiBackground={{texture:{src:p===2?'Images/ui/exodus-guide-badge-hologram-v54.png':'Images/ui/exodus-guide-mission-hologram-v54.png'},textureMode:'stretch'}}/>}
 </UiEntity>
}

function mobilePanelClose(){return null}

function mobilePanelFrames(){return null} // Mobile HUD uses its original clean panels without decorative red overlays
function mobileRightStackFrame(){return null}


function versionLabel(){return <Label value="v1" fontSize={16} color={c.white} uiTransform={{positionType:'absolute',position:{right:18,bottom:14},width:40,height:28,zIndex:165,pointerFilter:'none'}}/>}

function mobileWallpaper(){return <UiEntity uiTransform={{positionType:'absolute',position:{left:0,top:0},width:'100%',height:'100%',pointerFilter:'none',zIndex:1}} uiBackground={{texture:{src:'Images/ui/exodus-mobile-popup-wallpaper.jpg'},textureMode:'stretch'}}/>}
function squadPanel(){
 if(!clientState.squadOpen)return null
 const W=clientState.isMobile?780:1100,H=W*2/3, sx=W/1536,sy=H/1024
 const P=(x:number,y:number,w:number,h:number)=>({positionType:'absolute' as const,position:{left:x*sx,top:y*sy},width:w*sx,height:h*sy,zIndex:193})
 const send=(action:string,target='')=>{
  if(clientState.localSolo||!isServerAlive()){clientState.squadFeedback='ONLINE CO-OP SERVER REQUIRED';return}
  clientState.squadFeedback=`SENDING ${action.toUpperCase()}...`
  void room.send('squadAction',{action,target,capacity:clientState.squadSelectedCapacity}).catch(()=>{clientState.squadFeedback='NETWORK ERROR: CHECK CONNECTION'})
 }
 const id=clientState.squadId
 const leader=!!id&&clientState.squadLeader===id
 const cap=id?clientState.squadCapacity:clientState.squadSelectedCapacity
 const people=clientState.squadMemberNames
 const missionIndex=clientState.missionAcceptedIndex>=0?clientState.missionAcceptedIndex:clientState.missionTerminalSelected
 const selectedMission=GENERATED_MISSIONS[Math.max(0,Math.min(GENERATED_MISSIONS.length-1,missionIndex))]
 const squadMissionTitle=clientState.squadOperation||selectedMission.name
 const squadMissionReward=clientState.squadOperation?'SQUAD REWARD DETERMINED BY SERVER':`${selectedMission.materials} SCRAP • ${selectedMission.bombs} BOMBS • ${selectedMission.shieldCells} SHIELD CELLS`
 const invitees=clientState.squadPlayers.filter(p=>!clientState.squadMembers.includes(p.id)).slice(0,2)
 const clear=Color4.fromHexString('#00000001')
 const cyan=Color4.fromHexString('#58edffff')
 const gold=Color4.fromHexString('#ffc044ff')
 const dim=Color4.fromHexString('#96b2c6ff')
 const interactive=(key:string,x:number,y:number,w:number,h:number,fn:()=>void,disabled=false,selected=false)=>
  <UiEntity key={key} uiTransform={{...P(x,y,w,h),pointerFilter:'block',borderColor:selected?cyan:Color4.fromHexString('#00000000'),borderWidth:selected?3:0}} uiBackground={panel} onMouseEnter={()=>{clientState.hoveredMenuButton=`squad-${key}`;playUiHoverSound()}} onMouseLeave={()=>{if(clientState.hoveredMenuButton===`squad-${key}`)clientState.hoveredMenuButton=''}} onMouseDown={()=>{if(!disabled){playUiSelectSound();fn()}}}>
   <Label value={key.startsWith('size-')?key.slice(5)+' PLAYERS':({create:'CREATE SQUAD',directory:'FIND SQUADS',invite:'INVITE PLAYER',members:'MEMBERS',leave:'LEAVE SQUAD',start:'START OPERATION',close:'CLOSE'} as Record<string,string>)[key]} fontSize={clientState.isMobile?11:15} color={disabled?dim:selected?gold:c.white} uiTransform={{width:'100%',height:'100%',pointerFilter:'none'}}/>
  </UiEntity>
 const liveLabel=(key:string,value:string,x:number,y:number,w:number,h:number,size:number,color=cyan)=><Label key={key} value={value} fontSize={size} color={color} textAlign='middle-center' uiTransform={{...P(x,y,w,h),pointerFilter:'none'}}/>
 return <UiEntity uiTransform={{positionType:'absolute',position:{left:'50%',top:'50%'},margin:{top:-H/2,left:-W/2},width:W,height:H,zIndex:190,pointerFilter:'block'}} uiBackground={{color:Color4.fromHexString('#00000000')}}>
  <UiEntity uiTransform={{...P(0,0,1536,1024),zIndex:191,pointerFilter:'none'}} uiBackground={terminalArt}/>{liveLabel("title","SQUAD OPERATIONS",350,72,850,110,30,c.white)}{liveLabel("team","TEAM SIZE",527,281,240,49,14,c.amber)}
  {interactive('close',1261,100,205,68,()=>clientState.squadOpen=false)}
  {interactive('create',88,319,396,77,()=>send('create'),!!id)}
  {interactive('directory',88,412,396,77,()=>send('directory'))}
  {interactive('invite',88,501,396,77,()=>leader?send('directory'):(clientState.squadFeedback='ONLY THE SQUAD LEADER CAN INVITE'),!leader)}
  {interactive('members',88,588,396,77,()=>clientState.squadFeedback=id?people.join(' / '):'NO ACTIVE SQUAD')}
  {interactive('leave',88,684,396,77,()=>send('leave'),!id)}
  {[2,3,4].map((n,i)=>interactive(`size-${n}`,780+i*226,281,204,49,()=>{if(!id)clientState.squadSelectedCapacity=n;else clientState.squadFeedback='SQUAD SIZE IS LOCKED AFTER CREATION'},!!id,cap===n))}
  {liveLabel('squad-info',id?`${clientState.squadName}  |  ${clientState.squadMembers.length}/${cap} SOLDIERS`:'',710,339,690,35,13)}
  {[0,1,2,3].map(i=>{
   const memberId=clientState.squadMembers[i]
   const memberName=people[i]||''
   const enabled=i<cap
   const x=575+i*224
   return <UiEntity key={`member-${i}`} uiTransform={{...P(x,406,174,142),pointerFilter:'none',overflow:'hidden',borderWidth:2,borderColor:c.red}} uiBackground={memberId?{avatarTexture:{userId:memberId}}:{color:clear}}/>
  })}
  {[0,1,2,3].map(i=>{
   const memberId=clientState.squadMembers[i]
   const name=people[i]||''
   const enabled=i<cap
   const x=565+i*224
   return <UiEntity key={`details-${i}`}>
    {liveLabel(`name-${i}`,name?name.slice(0,16):enabled?'EMPTY SLOT':'LOCKED',x,561,187,29,12,name?Color4.White():dim)}
    {liveLabel(`role-${i}`,memberId?(memberId===clientState.squadLeader?'SQUAD LEADER':'SQUAD MEMBER'):enabled?'AWAITING PLAYER':'NOT AVAILABLE',x,600,187,25,10,i===0?gold:cyan)}
   </UiEntity>
  })}
  {liveLabel('mission',clientState.squadOperation?`${squadMissionTitle}  (${clientState.squadProgress} PROGRESS)`:squadMissionTitle,654,721,363,36,18,Color4.White())}
  {liveLabel('reward',squadMissionReward,654,756,363,25,12,dim)}
  {interactive('start',1054,718,393,70,()=>send('start'),!leader||clientState.squadMembers.length<2)}
  {liveLabel('status',clientState.squadFeedback||(!isServerAlive()?'ONLINE CO-OP SERVER REQUIRED':'COMMAND LINK READY'),248,863,1075,53,19,clientState.squadFeedback?gold:cyan)}
  {!!clientState.squadInvite&&<UiEntity uiTransform={{...P(240,805,950,48),flexDirection:'row',zIndex:198}} uiBackground={{color:Color4.fromHexString('#101c2aef')}}>
   <Label value={`INVITE FROM ${clientState.squadInvite.name}`} fontSize={14} color={Color4.White()} uiTransform={{width:460,height:36}}/>
   <Button value='ACCEPT' fontSize={14} color={Color4.White()} uiTransform={{width:150,height:36}} uiBackground={{color:Color4.fromHexString('#187943ff')}} onMouseDown={()=>send('accept')}/>
   <Button value='DECLINE' fontSize={14} color={Color4.White()} uiTransform={{width:150,height:36}} uiBackground={{color:Color4.fromHexString('#982637ff')}} onMouseDown={()=>send('decline')}/>
  </UiEntity>}
  {!id&&clientState.squadDirectory.slice(0,3).map((s,i)=><Button key={`directory-${i}`} value={`${s.name} (${s.count}/${s.capacity||4}) JOIN`} fontSize={13} color={Color4.White()} uiTransform={{...P(580+i*280,806,265,40),zIndex:198}} uiBackground={{color:Color4.fromHexString('#173e56ff')}} onMouseDown={()=>send('join',s.id)}/>)}
  {leader&&invitees.map((p,i)=><Button key={`invite-${i}`} value={`INVITE ${p.name}`} fontSize={13} color={Color4.White()} uiTransform={{...P(580+i*280,806,265,40),zIndex:198}} uiBackground={{color:Color4.fromHexString('#173e56ff')}} onMouseDown={()=>send('invite',p.id)}/>)}
 </UiEntity>
}

function fieldHelp(){
 return <Button value="HOW TO PLAY" fontSize={13} color={c.white} uiTransform={{positionType:'absolute',position:{left:18,top:66},width:163,height:42,zIndex:18}} uiBackground={panel} onMouseDown={()=>clientState.controlsOpen=true}/>
}
function hud(){if(clientState.welcomeOpen)return <UiEntity uiTransform={{width:'100%',height:'100%',pointerFilter:'none'}}>{welcomeScreen()}</UiEntity>;if(clientState.cinematicActive)return <UiEntity uiTransform={{width:'100%',height:'100%',pointerFilter:'none'}}>{cinematicOverlay()}</UiEntity>;if(clientState.joining)return <UiEntity uiTransform={{width:'100%',height:'100%',justifyContent:'center',alignItems:'center',pointerFilter:'block'}} uiBackground={{color:Color4.create(0,0,0,.65)}}><Label value={clientState.joinAttempts?'Synchronizing with game server...':'Connecting to game server...'} fontSize={26} color={Color4.White()}/></UiEntity>;if(!clientState.joined)return <UiEntity uiTransform={{width:'100%',height:'100%',pointerFilter:'none'}}>{lobby()}{soldierGuideDialog()}</UiEntity>;if(deathShot.active)return deathView();if(taxiActive())return <UiEntity uiTransform={{width:'100%',height:'100%',pointerFilter:'none'}}>{minimap()}{survival()}{taxiHUD()}{note()}</UiEntity>;if(clientState.outpostLobbyOpen)return outpostLobby(terminalMissionId);const active=!clientState.insideOutpost;return <UiEntity uiTransform={{width:'100%',height:'100%',pointerFilter:'none'}}>{active&&clientState.isMobile&&fieldHelp()}{!active&&lobbyPanel()}{active&&compass()}{active&&bridgePrompt()}{minimap()}{active&&mission()}{active&&matchInfo()}{active&&mobilePanelFrames()}{active&&mobileRightStackFrame()}{active&&survival()}{active&&ammo()}{active&&quickbar()}{active&&!clientState.isMobile&&controls()}{active&&!clientState.aiming&&crosshair()}{!clientState.cinematicActive&&operationsHud()}{controlsOverlay()}{badgeCollection()}{memoryPickup()}{memoryStoryPopup()}{dataStoryPopup()}{missionCompleteBanner()}{active&&!clientState.isMobile&&build()}{active&&mobile()}{active&&enemyTarget()}{active&&droneAlert()}{active&&damageIndicator()}{inventory()}{shop()}{missionTerminal()}{squadPanel()}{insiRemotePanel()}{rankScreen()}{soldierLoadoutScreen()}{fullMap()}{note()}{elimination()}{scopeOverlay()}{versionLabel()}{mobilePanelClose()}{soldierGuideDialog()}</UiEntity>}
export function setupUi(){setupOutpostLobby();engine.addSystem(updateMenuFeedback);ReactEcsRenderer.setUiRenderer(hud,{virtualWidth:1920,virtualHeight:1080,screenInset:'device'})}
