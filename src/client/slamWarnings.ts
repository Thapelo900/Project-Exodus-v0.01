import { inSession } from './sessions'
import { engine, Entity, Material, MaterialTransparencyMode, MeshRenderer, Transform } from '@dcl/sdk/ecs'
import { Color4, Quaternion, Vector3 } from '@dcl/sdk/math'
import { BotState } from '../shared/schemas'
import { mutantFootY, SLAM_RADIUS } from '../shared/enemyMotion'

export function setupSlamWarnings(){
 const warnings=new Map<Entity,Entity>()
 engine.addSystem(()=>{
  for(const [enemy,bot] of inSession(BotState)){
   if(!bot.active||bot.aiState!=='slam'||warnings.has(enemy))continue
   const x=bot.lastKnownX,z=bot.lastKnownZ,marker=engine.addEntity()
   const diameter=SLAM_RADIUS*2
   Transform.create(marker,{position:Vector3.create(x,mutantFootY({x,z},true)+.045,z),
    rotation:Quaternion.fromEulerDegrees(90,0,0),scale:Vector3.create(diameter,diameter,1)})
   MeshRenderer.setPlane(marker)
   const texture=Material.Texture.Common({src:'Images/ui/king-slam.png'})
   Material.setPbrMaterial(marker,{texture,emissiveTexture:texture,emissiveColor:Color4.White(),
    emissiveIntensity:2,transparencyMode:MaterialTransparencyMode.MTM_ALPHA_BLEND,castShadows:false})
   warnings.set(enemy,marker)
  }
  for(const [enemy,marker] of warnings){
   const bot=BotState.getOrNull(enemy)
   if(!bot?.active||bot.aiState!=='slam'){engine.removeEntity(marker);warnings.delete(enemy)}
  }
 })
}
