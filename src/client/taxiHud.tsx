import ReactEcs,{UiEntity} from '@dcl/sdk/react-ecs'
import {cabControls,exitTaxi} from './taxiDrive'
import {clientState} from './state'
import {steel,white,red,gold,silver,track,caption,meter,hudWidth,steelAction} from './steelHud'

function pedal(label:string,axis:'steer'|'throttle',value:number,width:number){
 const pressed=cabControls[axis]===value
 return <UiEntity uiTransform={{width,height:54,justifyContent:'center',alignItems:'center'}} uiBackground={steel}
  onMouseDown={()=>{cabControls[axis]=value}} onMouseUp={()=>{if(cabControls[axis]===value)cabControls[axis]=0}}>
  {caption(label,width-10,38,14,pressed?gold:white)}
 </UiEntity>
}
function gauge(label:string,value:string,ratio:number,width:number,low=false){
 const accent=low?red:gold
 return <UiEntity uiTransform={{width,height:66,flexDirection:'column',alignItems:'center'}}>
  {caption(label,width,20,width<100?11:13,low?red:silver)}
  {caption(value,width,34,width<100?17:23,low?red:white)}
  {meter(width-12,ratio,label.startsWith('FUEL')?accent:red)}
 </UiEntity>
}
export function taxiHUD(){
 const driving=cabControls.phase==='drive',passenger=cabControls.passenger,mobile=clientState.isMobile
 const w=hudWidth(mobile?460:680),compact=mobile||w<560
 const inner=w*.85,exitW=compact?Math.min(92,inner*.31):116
 const gaugeW=(inner-exitW-(compact?0:162)-12)/2
 const fuel=Math.max(0,Math.floor(cabControls.fuel)),name=cabControls.name.toUpperCase()
 const status:Record<string,string>={claim:'ACCESSING',approach:'APPROACHING',opening:'OPENING DOOR',boarding:'BOARDING',exit:'EXITING'}
 return <UiEntity uiTransform={{positionType:'absolute',position:{bottom:mobile?12:32},width:'100%',alignItems:'center',flexDirection:'column',pointerFilter:'none'}}>
  <UiEntity uiBackground={steel} uiTransform={{width:w,height:driving?104:82,alignItems:'center',justifyContent:'center'}}>
   <UiEntity uiTransform={{width:inner,alignItems:'center',justifyContent:'space-between',flexDirection:'row'}}>
    {driving&&passenger&&caption('PASSENGER   '+cabControls.count+'/4',inner-exitW,48,compact?13:18,gold)}
    {!passenger&&(driving?gauge(name+'  '+cabControls.count+'/4',cabControls.speed+' KM/H',cabControls.speed/43.2,gaugeW):caption(((compact?'':name+'   /   ')+(status[cabControls.phase]||'VEHICLE')),inner-exitW,42,16,silver))}
    {driving&&!passenger&&gauge(fuel?'FUEL RANGE':'FUEL EMPTY',fuel?fuel+' m':'REFUEL',fuel/600,gaugeW,fuel<60)}
    {driving&&!passenger&&!compact&&<UiEntity uiTransform={{width:154,height:56,flexDirection:'column',alignItems:'center',borderWidth:{left:1,right:0,top:0,bottom:0},borderColor:track}}>
     {caption('W / S    DRIVE',150,28,15,silver)}
     {caption('A / D    STEER',150,28,15,silver)}
    </UiEntity>}
    {steelAction(driving?(mobile?'EXIT':'E   EXIT'):'CANCEL',exitW,50,exitTaxi)}
   </UiEntity>
  </UiEntity>
  {driving&&!passenger&&mobile&&<UiEntity uiTransform={{width:w,height:58,flexDirection:'row',justifyContent:'space-between',alignItems:'center'}}>
   {pedal('LEFT','steer',-1,w*.24)}{pedal('RIGHT','steer',1,w*.24)}
   {pedal('REV','throttle',-1,w*.24)}{pedal('GAS','throttle',1,w*.24)}
  </UiEntity>}
 </UiEntity>
}
