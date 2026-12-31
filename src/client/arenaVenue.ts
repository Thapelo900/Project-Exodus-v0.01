import {ColliderLayer, GltfContainer, Transform, engine} from '@dcl/sdk/ecs'
import {Vector3} from '@dcl/sdk/math'

// The seating, avenues and perimeter lights remain part of the Metro layout.
// The shell uses an authored collision proxy that omits signs and lighting.
export function setupArenaVenue(){
  const venue=engine.addEntity()
  Transform.create(venue,{position:Vector3.create(240,0,80)})
  GltfContainer.create(venue,{
    src:'assets/Models/Metro/ArenaVenue.glb',
    visibleMeshesCollisionMask:0,
    invisibleMeshesCollisionMask:ColliderLayer.CL_PHYSICS|ColliderLayer.CL_POINTER
  })
}

