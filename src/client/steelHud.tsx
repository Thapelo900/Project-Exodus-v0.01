import ReactEcs,{UiEntity,Label,Button} from '@dcl/sdk/react-ecs'
import {engine,UiCanvasInformation} from '@dcl/sdk/ecs'
import {Color4} from '@dcl/sdk/math'

export const steel={texture:{src:'Images/ui/exodus-steel-heavy.png'},textureMode:'stretch' as const}
export const white=Color4.White(),red=Color4.fromHexString('#ff4141ff'),gold=Color4.fromHexString('#ffc34aff')
export const silver=Color4.fromHexString('#bac5ceff'),track=Color4.fromHexString('#34383eff')
export function hudWidth(limit:number){
 const canvas=UiCanvasInformation.getOrNull(engine.RootEntity)
 return Math.min(limit,(canvas?.width||limit+24)-24)
}
export function caption(value:string,width:number,height:number,fontSize:number,color=white){
 return <Label value={value} color={color} fontSize={fontSize} uiTransform={{width,height,pointerFilter:'none'}}/>
}
export function meter(width:number,ratio:number,color:Color4){
 const count=12,cell=(width-2*(count-1))/count
 return <UiEntity uiTransform={{width,height:6,flexDirection:'row',justifyContent:'space-between',pointerFilter:'none'}}>
  {Array.from({length:count},(_,i)=><UiEntity key={i} uiTransform={{width:cell,height:6}} uiBackground={{color:i<Math.ceil(ratio*count)?color:track}}/>)}
 </UiEntity>
}
export function steelAction(value:string,width:number,height:number,action:()=>void){
 return <Button value={value} color={white} fontSize={width<110?13:15} uiTransform={{width,height}} uiBackground={steel} onMouseDown={action}/>
}
