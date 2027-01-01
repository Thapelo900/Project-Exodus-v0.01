import { engine, Entity, VisibilityComponent, AudioSource } from '@dcl/sdk/ecs'
import { Deployment } from '../shared/schemas'
import { deploymentQuery } from '../shared/deployment'
import { room } from '../shared/messages'
import { clientState, notify } from './state'

type Listing={id:string,host:string,index:number,players:number}
export const coopSessions={
  current:'main', rooms:[] as Listing[], choosing:false, pending:false, error:''
}
export const inSession=deploymentQuery(()=>coopSessions.current)
let sentAt=0
function fail(message:string){
  coopSessions.pending=false
  coopSessions.error=message
  notify(message,3)
}
function request(action:'start'|'join',index:number,id:string){
  if(coopSessions.pending)return
  if(clientState.localSolo)return fail('Connect to the server to play Co-op.')
  coopSessions.pending=true
  coopSessions.error=''
  sentAt=Date.now()
  void room.send('sessionRequest',{action,index,id}).catch(()=>fail('Unable to reach the mission server.'))
}
export function startCoopSession(index:number){request('start',index,'')}
export function joinCoopSession(id:string){request('join',-1,id)}

export function setupSessions(){
  const hidden=new Map<Entity,number>()
  room.onMessage('sessionDirectory',data=>{
    try{
      const result=JSON.parse(data.payload)
      if(typeof result.current!=='string'||!Array.isArray(result.rooms))return
      coopSessions.current=result.current
      coopSessions.rooms=result.rooms
      coopSessions.choosing=!!result.choosing
      if(result.error)return fail(result.error)
      if(result.confirmed){
        coopSessions.pending=false
        coopSessions.error=''
        clientState.selectedMode='coop-bots'
        notify('Co-op mission ready',3)
      }
    }catch{/* Retry on next directory broadcast */}
  })
  engine.addSystem(()=>{
    if(coopSessions.pending&&Date.now()-sentAt>10000)fail('Session request timed out. Try again.')
    for(const [entity,tag] of engine.getEntitiesWith(Deployment)){
      if(tag.id!==coopSessions.current){
        if(hidden.has(entity))continue
        const audio=AudioSource.getMutableOrNull(entity)
        hidden.set(entity,audio?.volume??1)
        if(audio)audio.volume=0
        VisibilityComponent.createOrReplace(entity,{visible:false})
      }else if(hidden.has(entity)){
        VisibilityComponent.deleteFrom(entity)
        const audio=AudioSource.getMutableOrNull(entity)
        if(audio)audio.volume=hidden.get(entity)!
        hidden.delete(entity)
      }
    }
    for(const e of hidden.keys())if(!Deployment.has(e))hidden.delete(e)
  })
}
