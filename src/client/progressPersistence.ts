import { engine } from '@dcl/sdk/ecs'
import { getPlayer } from '@dcl/sdk/src/players'
import { room } from '../shared/messages'
import { clientState } from './state'

let lastPayload=''
let elapsed=0
let installed=false
let activeOwner=''

function accountId(){
  const p:any=getPlayer()
  return String(p?.userId??'').toLowerCase()
}

export function campaignProgressPayload(){
  const owner=accountId()
  return JSON.stringify({
    owner,
    completedGeneratedMissions:[...clientState.completedGeneratedMissions].sort((a,b)=>a-b),
    collectedMemoryIds:[...clientState.collectedMemoryIds].sort((a,b)=>a-b),
    collectedDataRamIds:[...clientState.collectedDataRamIds].sort((a,b)=>a-b),
    missionAcceptedIndex:clientState.missionAcceptedIndex,
    missionMemoryFound:clientState.missionMemoryFound,
    missionDataRamFound:clientState.missionDataRamFound
  })
}

export function saveCampaignProgress(force=false){
  if(clientState.localSolo || !clientState.joined)return
  const owner=accountId()
  if(!owner||owner!==activeOwner)return
  activeOwner=owner
  const payload=campaignProgressPayload()
  if(!force&&payload===lastPayload)return
  lastPayload=payload
  void room.send('saveProgress',{payload})
}

export function setupCampaignPersistence(){
  if(installed)return
  installed=true
  room.onMessage('progressLoaded',(data)=>{
    try{
      const p=JSON.parse(data.payload||'{}')
      const owner=accountId()
      // Never apply another account's campaign/badge-driving progress.
      if(!owner || !p.owner || String(p.owner).toLowerCase()!==owner){
        console.error('[CLIENT] Campaign progress rejected: account owner missing or mismatched')
        return
      }
      activeOwner=owner
      clientState.completedGeneratedMissions=new Set(Array.isArray(p.completedGeneratedMissions)?p.completedGeneratedMissions.map(Number):[])
      clientState.collectedMemoryIds=new Set(Array.isArray(p.collectedMemoryIds)?p.collectedMemoryIds.map(Number):[])
      clientState.collectedDataRamIds=new Set(Array.isArray(p.collectedDataRamIds)?p.collectedDataRamIds.map(Number):[])
      clientState.memoryPacksCollected=clientState.collectedMemoryIds.size
      clientState.dataRamsCollected=clientState.collectedDataRamIds.size
      const previousMission=clientState.missionAcceptedIndex
      clientState.missionAcceptedIndex=Math.max(-1,Math.min(99,Number(p.missionAcceptedIndex??-1)))
      if(previousMission!==clientState.missionAcceptedIndex)clientState.missionTerminalSelected=Math.max(0,clientState.missionAcceptedIndex)
      clientState.missionMemoryFound=Math.max(0,Number(p.missionMemoryFound??0))
      clientState.missionDataRamFound=Math.max(0,Number(p.missionDataRamFound??0))
      lastPayload=campaignProgressPayload()
    }catch(e){console.error('[CLIENT] Could not restore campaign progress',e)}
  })
  engine.addSystem((dt)=>{
    const owner=accountId()
    if(activeOwner && owner && owner!==activeOwner){
      lastPayload=''
      activeOwner=''
      // Do not carry the previous account's archive state into a new login.
      clientState.completedGeneratedMissions=new Set()
      clientState.collectedMemoryIds=new Set()
      clientState.collectedDataRamIds=new Set()
      clientState.memoryPacksCollected=0
      clientState.dataRamsCollected=0
      clientState.missionAcceptedIndex=-1
      clientState.missionMemoryFound=0
      clientState.missionDataRamFound=0
    }
    elapsed+=dt
    if(elapsed<8)return
    elapsed=0
    saveCampaignProgress(false)
  })
}
