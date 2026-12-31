type Vitals={botId:string,displayName:string,hp:number,maxHp:number,active:boolean}
type Hit={botId:string,hp:number,at:number,loss:number}

// BotState and the shooter's damage acknowledgement travel independently.
// Health only decreases during the lifetime of a server bot ID.
export class TargetVitals {
 private hit?:Hit
 reset(){this.hit=undefined}
 confirm(botId:string,hp:number,now:number,loss=0){
  if(!botId||!Number.isFinite(hp))return
  if(this.hit?.botId===botId&&this.hit.hp<=hp)return
  this.hit={botId,hp:Math.max(0,hp),at:now,loss}
  return true
 }
 recentId(now:number){
  if(this.hit&&now-this.hit.at>=900)this.reset()
  return this.hit?.botId
 }
 read(aimed:Vitals|undefined,recent:Vitals|undefined,now:number){
  const id=this.recentId(now)
  const last=id&&recent?.botId===id?recent:undefined
  // Keep the struck target briefly through recoil, then follow deliberate aim changes.
  const bot=last&&this.hit&&now-this.hit.at<220?last:aimed??last
  if(!bot||bot.maxHp<=0)return
  const hp=bot.active?Math.max(0,Math.min(bot.maxHp,bot.hp,this.hit?.botId===bot.botId?this.hit.hp:Infinity)):0
  if(!hp&&(!last||last!==bot||!this.hit||now-this.hit.at>=350))return
  const loss=this.hit?.botId===bot.botId && now-this.hit.at<320 ? this.hit.loss : 0
  return {name:bot.displayName.toUpperCase(),hp,maxHp:bot.maxHp,loss}
 }
}
