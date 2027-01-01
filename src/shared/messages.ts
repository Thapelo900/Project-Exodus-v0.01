import { Schemas } from '@dcl/sdk/ecs'
import { registerMessages } from '@dcl/sdk/network'

export const ExodusMessages = {
  sessionRequest: Schemas.Map({ action:Schemas.String, id:Schemas.String, index:Schemas.Int }),
  sessionDirectory: Schemas.Map({ payload:Schemas.String }),
  taxiControl:Schemas.Map({id:Schemas.Int,action:Schemas.String,x:Schemas.Float,z:Schemas.Float,yaw:Schemas.Float}),
  joinMatch: Schemas.Map({ sceneSession: Schemas.String, mode: Schemas.String, displayName: Schemas.String, difficulty: Schemas.String }),
  leaveMatch: Schemas.Map({ reason: Schemas.String }),
  fireWeapon: Schemas.Map({ sequence:Schemas.Int, directionX: Schemas.Float, directionY: Schemas.Float, directionZ: Schemas.Float }),
  weaponFired: Schemas.Map({sequence:Schemas.Int,id:Schemas.Int,playerId:Schemas.String,weapon:Schemas.String,gun:Schemas.String,origin:Schemas.Vector3,direction:Schemas.Vector3}),
  enemyHealth: Schemas.Map({ botId:Schemas.String, hp:Schemas.Int, loss:Schemas.Int, metal:Schemas.Boolean }),
  roundImpact: Schemas.Map({id:Schemas.Int,position:Schemas.Vector3,direction:Schemas.Vector3,variant:Schemas.String,part:Schemas.String,critical:Schemas.Boolean,sever:Schemas.Boolean,body:Schemas.Vector3,yaw:Schemas.Float}),
  throwBomb: Schemas.Map({ directionX: Schemas.Float, directionY: Schemas.Float, directionZ: Schemas.Float }),
  boost: Schemas.Map({ request:Schemas.Int }),
  buildStructure: Schemas.Map({ style:Schemas.Int, kind: Schemas.String, x: Schemas.Float, y: Schemas.Float, z: Schemas.Float, yaw: Schemas.Float }),
  selectWeapon: Schemas.Map({ weapon: Schemas.String }),
  reloadWeapon: Schemas.Map({ weapon: Schemas.String }),
  collectLoot: Schemas.Map({ lootId: Schemas.String }),
  useItem: Schemas.Map({ item: Schemas.String }),
  operationsRequest: Schemas.Map({ action: Schemas.String, id: Schemas.String }),
  globalBoard: Schemas.Map({payload:Schemas.String}),
  prestigeSync: Schemas.Map({payload:Schemas.String}),
  operationsState: Schemas.Map({ payload: Schemas.String }),
  squadAction: Schemas.Map({ action: Schemas.String, target: Schemas.String, capacity: Schemas.Int }),
  prestigeEquip: Schemas.Map({ slot: Schemas.String, tier: Schemas.Int }),
  squadStatus: Schemas.Map({ payload: Schemas.String }),
  squadDirectory: Schemas.Map({ payload: Schemas.String }),
  squadInvite: Schemas.Map({ payload: Schemas.String }),
  requestMission: Schemas.Map({ index:Schemas.Int, missionId: Schemas.String }),
  completeMission: Schemas.Map({ missionId: Schemas.String }),
  buySupply: Schemas.Map({ item: Schemas.String }),
  respawnPlayer: Schemas.Map({ choice: Schemas.String }),
  saveProgress: Schemas.Map({ payload: Schemas.String }),
  progressLoaded: Schemas.Map({ payload: Schemas.String }),
  serverEvent: Schemas.Map({ kind: Schemas.String, text: Schemas.String }),
  actionResult: Schemas.Map({ action: Schemas.String, ok: Schemas.Boolean, detail: Schemas.String })
}

export const room = registerMessages(ExodusMessages)
