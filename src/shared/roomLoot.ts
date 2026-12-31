import { city } from './metroLayout'
import { interiorFor } from './metroInteriors'

// The central walk lane is clear in every furnished variant, including after rotation.
const supplies = ['ammo-rifle','ammo-pistol','ammo-shotgun','shield-cell','medkit','water','bomb'] as const
type Supply = typeof supplies[number]
type Point = {x:number,y:number,z:number}
const models=['viper','spectre','nova','talon','arc','pulse-rifle','rail-pistol','scattergun'] as const
type Model=typeof models[number]
type Cache = Point & {building:number,floor:number,kind:Supply|'petrol'|`gun-${Model}`|`ammo-${Model}`}
export const reservePacks:Record<string,number>={'ammo-viper':36,'ammo-spectre':6,'ammo-nova':10,'ammo-talon':12,'ammo-arc':24}
function ammoFor(id:Model):Cache['kind']{
  return id==='pulse-rifle'?'ammo-rifle':id==='rail-pistol'?'ammo-pistol':id==='scattergun'?'ammo-shotgun':`ammo-${id}`
}

let tower=0
export const roomLoot:Cache[]=[]
city.forEach((p,building)=>{
  const room=interiorFor(p)
  if(!room)return
  const a=p.yaw*Math.PI/180
  const lane=room.floors===1?0:1.4
  const first:Record<string,Supply>={Hospital:'medkit',BeachBar:'water',Mall:'water',Watchtower:'ammo-rifle',Warehouse:'ammo-shotgun',Refinery:'shield-cell',Kiosk:'water'}
  const floors=[0]
  if(room.floors>=8)floors.push(Math.floor(room.floors/2))
  if(room.floors>1)floors.push(room.floors-1)
  const special = room.floors>=8 ? models[tower++%models.length] : undefined
  for(const floor of floors){
    const kind:Cache['kind']=special&&floor>0 ?
      (floor===room.floors-1?`gun-${special}`:ammoFor(special)) : floor===0?(first[p.kind]??supplies[building%supplies.length]):
      (floor===room.floors-1?supplies[building%4]:supplies[4+building%3])
    roomLoot.push({building,floor,kind,x:p.x+lane*Math.cos(a),z:p.z-lane*Math.sin(a),
      y:p.y+floor*p.h/room.floors+.3})
  }
})

// Additional outdoor drops on checked clear sites, separate from bridge tutorial slots.
const pairs:[Model,number,number,number,number][]=[
  ['viper',248,192,216,208],['talon',236,76,244,76],['spectre',136,292,128,276],
  ['arc',268,376,280,376],['nova',392,284,380,284],['viper',360,108,384,136],['talon',324,388,320,380],
  ['pulse-rifle',264,224,232,240],['rail-pistol',256,60,256,112],['scattergun',136,272,112,260],
  ['pulse-rifle',296,388,268,412],['scattergun',400,268,392,264],['rail-pistol',392,136,364,84],
  ['pulse-rifle',320,372,316,396]
]
export const supplySpawns=roomLoot.slice()
pairs.forEach(([name,x,z,a,b],i)=>{
  supplySpawns.push({building:-1,floor:i*2,x,z,y:1.35,kind:`gun-${name}`},
    {building:-1,floor:i*2+1,x:a,z:b,y:1.35,kind:ammoFor(name)})
})

// Two independent fuel caches per combat island. Keep the ids distinct from room and weapon drops.
const fuelSites=[
  [264,208],[216,224],[236,84],[264,76],[136,280],[124,268],[264,404],[256,404],
  [392,304],[384,264],[356,96],[376,136],[324,396],[316,388]
]
fuelSites.forEach(([x,z],floor)=>supplySpawns.push({building:-3,floor,x,z,y:1.35,kind:'petrol'}))

// Indoor pickups use a shorter reach, shared by prediction and authoritative collection.
export function withinPickupFloor(id:string,player:Point,item:Point){
  if(!id.startsWith('room-'))return Math.abs(player.y-item.y)<=4
  return Math.abs(player.y-item.y)<=1.65 && Math.hypot(player.x-item.x,player.z-item.z)<=1.25
}

// Checked curbside pairs. Append to keep the existing pickup IDs stable.
const roadside:number[][]=[[210, 178, 213, 178, 122], [202, 206, 202, 209, 127], [250, 178, 253, 178, 122], [222, 246, 222, 249, 133], [242, 206, 242, 209, 127], [262, 246, 262, 249, 133], [282, 186, 282, 189, 124], [222, 50, 222, 53, 119], [222, 80, 222, 83, 117], [250, 62, 253, 62, 148], [222, 110, 222, 113, 156], [262, 90, 262, 93, 179], [113, 266, 113, 269, 168], [81, 298, 84, 298, 151], [113, 306, 113, 309, 174], [240, 386, 243, 386, 153], [272, 374, 272, 377, 152], [272, 414, 272, 417, 158], [300, 386, 303, 386, 153], [389, 255, 389, 258, 134], [357, 287, 360, 287, 139], [389, 295, 389, 298, 140], [417, 287, 420, 287, 139], [386, 77, 386, 80, 117], [354, 109, 357, 109, 117], [386, 117, 386, 120, 117], [414, 109, 417, 109, 117], [92, 370, 92, 373, 151], [92, 400, 92, 403, 156], [152, 370, 152, 373, 151], [120, 412, 123, 412, 200], [152, 400, 152, 403, 156], [330, 386, 333, 386, 153]]
roadside.forEach(([x,z,a,b,h],i)=>{
  const name=models[i%models.length],y=h/100+.24
  supplySpawns.push({building:-4,floor:i*2,x,z,y,kind:`gun-${name}`},
    {building:-4,floor:i*2+1,x:a,z:b,y,kind:ammoFor(name)})
})
