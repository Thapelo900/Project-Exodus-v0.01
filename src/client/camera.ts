import { CameraMode, CameraModeArea, CameraType, PointerLock, Transform, engine } from '@dcl/sdk/ecs'
import { isInsideOutpost } from '../shared/config'
import { clientState } from './state'

// The SDK restores the player's preferred view when the override is removed.
export function setupFirstPersonEnforcement(dead:()=>boolean) {
  const lockArea = engine.addEntity()
  Transform.create(lockArea, { position: { x: 240, y: 0, z: 240 } })
  let previousInside = true
  let archiveWasOpen=false
  engine.addSystem(() => {
    const player = Transform.getOrNull(engine.PlayerEntity)
    if (!player) return
    const inside = isInsideOutpost(player.position)
    clientState.insideOutpost = inside
    if (inside !== previousInside) {
      if (inside) CameraModeArea.deleteFrom(lockArea)
      else CameraModeArea.create(lockArea, {
        area: { x: 480, y: 1024, z: 480 },
        mode: CameraType.CT_FIRST_PERSON
      })
    }
    const archiveOpen=dead()||clientState.memoryStoryOpen||clientState.dataStoryOpen||clientState.controlsOpen||clientState.mapOpen||clientState.inventoryOpen
    if (inside !== previousInside || archiveWasOpen!==archiveOpen) {
      archiveWasOpen=archiveOpen
      previousInside = inside
      clientState.scopeToggled = false
      PointerLock.createOrReplace(engine.CameraEntity, { isPointerLocked: !inside && !archiveOpen && !clientState.mapOpen })
    }
    if(dead())return
    if (!inside || clientState.isMobile) {
      const wanted = inside && clientState.mobileThirdPerson ? CameraType.CT_THIRD_PERSON : CameraType.CT_FIRST_PERSON
      if (CameraMode.getOrNull(engine.CameraEntity)?.mode !== wanted) CameraMode.createOrReplace(engine.CameraEntity, { mode: wanted })
    }
  })
}

export function setMobileThirdPerson(enabled: boolean) {
  clientState.mobileThirdPerson = enabled
  CameraMode.createOrReplace(engine.CameraEntity, { mode: clientState.insideOutpost && enabled ? CameraType.CT_THIRD_PERSON : CameraType.CT_FIRST_PERSON })
}

export function isFirstPersonCamera() {
  return CameraMode.getOrNull(engine.CameraEntity)?.mode !== CameraType.CT_THIRD_PERSON
}
