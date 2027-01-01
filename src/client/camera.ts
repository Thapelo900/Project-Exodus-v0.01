import { CameraMode, CameraModeArea, CameraType, PointerLock, Transform, engine } from '@dcl/sdk/ecs'
import { isInsideOutpost } from '../shared/config'
import { clientState } from './state'

// The SDK restores the player's preferred view when the override is removed.
export function setupFirstPersonEnforcement(dead:()=>boolean,riding:()=>boolean=()=>false,entering:()=>boolean=()=>false) {
  let lockArea:ReturnType<typeof engine.addEntity>|undefined
  let mismatch=0
  function release(){
    if(lockArea!==undefined){
      CameraModeArea.deleteFrom(lockArea)
      engine.removeEntity(lockArea)
      lockArea=undefined
    }
    mismatch=0
  }
  let previousThird:boolean|undefined
  let previousInside:boolean|undefined
  let archiveWasOpen=false
  engine.addSystem((dt) => {
    const player = Transform.getOrNull(engine.PlayerEntity)
    if (!player) return
    const inside = isInsideOutpost(player.position)
    clientState.insideOutpost = inside
    if (riding() || dead() || clientState.cinematicActive) {
      release()
      previousInside=undefined
      return
    }
    const third=inside||entering()
    const wanted=third ? CameraType.CT_THIRD_PERSON : CameraType.CT_FIRST_PERSON
    const reported=CameraMode.getOrNull(engine.CameraEntity)?.mode
    mismatch=!entering() && (reported!==wanted || (!third && !cameraAtPlayer())) ? mismatch+dt : 0
    // Let Explorer process the old area's exit before entering the next one.
    // CameraMode is renderer feedback. Never write the requested mode into it.
    if (lockArea!==undefined && (third!==previousThird || mismatch>1.25)) {
      release()
    } else if (lockArea===undefined) {
      lockArea=engine.addEntity()
      Transform.create(lockArea,{position:{...player.position}})
      CameraModeArea.create(lockArea,{area:{x:16,y:16,z:16},mode:wanted})
    } else {
      const center=Transform.get(lockArea).position
      const p=player.position
      if(Math.max(Math.abs(p.x-center.x),Math.abs(p.y-center.y),Math.abs(p.z-center.z))>3){
        Transform.getMutable(lockArea).position={...p}
      }
    }
    previousThird=third
    clientState.mobileThirdPerson=third
    const archiveOpen=clientState.outpostLobbyOpen||clientState.memoryStoryOpen||clientState.dataStoryOpen||clientState.controlsOpen||clientState.mapOpen||clientState.inventoryOpen||clientState.shopOpen||clientState.missionTerminalOpen||clientState.badgesOpen||clientState.welcomeOpen
    if (inside !== previousInside || archiveWasOpen!==archiveOpen) {
      archiveWasOpen=archiveOpen
      previousInside = inside
      clientState.scopeToggled = false
      PointerLock.createOrReplace(engine.CameraEntity, { isPointerLocked: !clientState.isMobile && !archiveOpen })
    }
  })
}

export function setMobileThirdPerson(_enabled: boolean) {
  clientState.mobileThirdPerson = clientState.insideOutpost
}

let lastAligned=0
function cameraAtPlayer() {
  const player=Transform.getOrNull(engine.PlayerEntity)?.position
  const camera=Transform.getOrNull(engine.CameraEntity)?.position
  if (!player || !camera || CameraMode.getOrNull(engine.CameraEntity)?.mode===CameraType.CT_THIRD_PERSON) {
    lastAligned=0
    return false
  }
  // Explorer can publish camera and player transforms on adjacent frames.
  // Never enter FPS on a distant camera, but tolerate a brief sprint offset.
  const distance=Math.hypot(camera.x-player.x,camera.z-player.z)
  const height=Math.abs(camera.y-player.y)
  const now=Date.now()
  if(distance<.65 && height<2.6){
    lastAligned=now
    return true
  }
  return lastAligned>0 && now-lastAligned<140 && distance<1.55 && height<2.6
}

export function isFirstPersonCamera() {
  const mode=CameraMode.getOrNull(engine.CameraEntity)?.mode
  return !clientState.insideOutpost && mode!==CameraType.CT_THIRD_PERSON && cameraAtPlayer()
}
