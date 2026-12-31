import { isWeaponId, WEAPONS, type WeaponDefinition, type WeaponId } from './config'

// The original three weapon IDs remain slot identifiers on the input protocol.
// A replacement changes the gun, never the keys used for that slot's ammo.
export const newGuns = {
  viper:   {name:'Viper SMG',damage:14,range:45,fireDelayMs:100,magazine:36,fireMode:'AUTO'},
  spectre: {name:'Spectre',damage:96,range:155,fireDelayMs:1150,magazine:5,fireMode:'BOLT'},
  nova:    {name:'Nova Auto',damage:37,range:24,fireDelayMs:330,magazine:10,fireMode:'AUTO'},
  talon:   {name:'Talon',damage:58,range:65,fireDelayMs:530,magazine:9,fireMode:'SEMI'},
  arc:     {name:'Arc Rifle',damage:32,range:88,fireDelayMs:220,magazine:24,fireMode:'AUTO'}
} as const
type Special = keyof typeof newGuns
export type GunId = WeaponId | Special | 'empty'
const slots: WeaponId[] = ['pulse-rifle','rail-pistol','scattergun']
const fields = {'pulse-rifle':'gunRifle','rail-pistol':'gunPistol',scattergun:'gunShotgun'} as const
type Guns = {equippedWeapon:string,gunRifle?:string,gunPistol?:string,gunShotgun?:string}
type Inventory = Guns & Record<WeaponDefinition['ammoField'] | WeaponDefinition['magazineField'],number>
type Mutable = Inventory & {playerId:string,workshopGun:string}
const isSpecial = (id:string):id is Special => Object.prototype.hasOwnProperty.call(newGuns,id)
export const emptyInventory = {
  gunRifle:'empty',gunPistol:'empty',gunShotgun:'empty',
  ammoRifle:0,ammoPistol:0,ammoShotgun:0,magazineRifle:0,magazinePistol:0,magazineShotgun:0,
  medkits:0,shieldCells:0,water:0,bombs:0,workshopGun:''
} as const
export const starterGuns = {gunRifle:'pulse-rifle',gunPistol:'rail-pistol',gunShotgun:'scattergun'}
// Only used when constructing a brand-new inventory.
export const welcomeKit={...emptyInventory,...starterGuns,
 magazineRifle:WEAPONS['pulse-rifle'].magazine,magazinePistol:WEAPONS['rail-pistol'].magazine,
 magazineShotgun:WEAPONS.scattergun.magazine}
function selected(p?:Guns):WeaponId {
  return p && isWeaponId(p.equippedWeapon) ? p.equippedWeapon : 'pulse-rifle'
}
export function gunId(p?:Guns,slot=selected(p)):GunId {
  const id=p?.[fields[slot]]
  return id && (isSpecial(id)||isWeaponId(id)||id==='empty') ? id : slot
}
export function gunBase(id:GunId):WeaponId {
  if(isWeaponId(id))return id
  return id==='nova'?'scattergun':id==='talon'?'rail-pistol':'pulse-rifle'
}
export function gunStats(p?:Guns,slot=selected(p)):WeaponDefinition & {gunId:GunId} {
  const gun=gunId(p,slot)
  const profile=gun==='empty'?{name:'Empty',magazine:0,damage:0,fireMode:'-'}:isSpecial(gun)?newGuns[gun]:WEAPONS[gun]
  const {ammoField,magazineField}=WEAPONS[slot]
  return {...WEAPONS[slot],...profile,id:slot,ammoField,magazineField,gunId:gun}
}
function replacement(p:Inventory,kind:string) {
  const id=kind.slice(4)
  if(!isSpecial(id)&&!isWeaponId(id))return
  const empty=(s:WeaponId)=>p[WEAPONS[s].magazineField]===0 && p[WEAPONS[s].ammoField]===0
  const duplicate=slots.find(s=>gunId(p,s)===id)
  if(duplicate)return empty(duplicate)?duplicate:undefined
  const slot=selected(p)
  return empty(slot)?slot:slots.find(s=>gunId(p,s)==='empty')??slots.find(empty)
}
function ammoSlot(p:Inventory,kind:string){
  const id=kind.slice(5)
  const target=id==='rifle'?'pulse-rifle':id==='pistol'?'rail-pistol':id==='shotgun'?'scattergun':isSpecial(id)?id:undefined
  return slots.find(s=>gunId(p,s)===target)
}
export function gunEligible(p:Inventory|undefined,kind:string){
  if(kind.startsWith('gun-'))return !!p && !!replacement(p,kind)
  if(kind.startsWith('ammo-'))return !!p && !!ammoSlot(p,kind)
  return true
}
const dry=new Map<string,{slot:WeaponId,at:number,count:number}>()
export function clearDry(playerId:string){dry.delete(playerId)}
export function dryFire(p:Mutable,now:number){
  const w=gunStats(p)
  if(w.gunId==='empty')return 'Empty slot - find a gun'
  if(p[w.magazineField]>0 || p[w.ammoField]>0){
    clearDry(p.playerId)
    return 'Magazine empty - reload'
  }
  const prev=dry.get(p.playerId)
  const repeat=prev && prev.slot===w.id && now-prev.at<2500
  const count=repeat ? prev.count+(now-prev.at>=100?1:0) : 1
  if(count<3){
    if(!repeat||prev.count!==count)dry.set(p.playerId,{slot:w.id,at:now,count})
    return 'No ammo - fire '+(3-count)+' more to discard '+w.name
  }
  clearDry(p.playerId)
  p[fields[w.id]]='empty'
  if(p.workshopGun===w.id)p.workshopGun=''
  return w.name+' discarded - find a gun'
}
export function grantGunLoot(p:Mutable,kind:string,amount:number){
  if(kind.startsWith('ammo-')){
    const s=ammoSlot(p,kind)
    if(!s)return false
    p[WEAPONS[s].ammoField]+=amount
    if(selected(p)===s)clearDry(p.playerId)
    return true
  }
  if(!kind.startsWith('gun-'))return false
  const slot=replacement(p,kind)
  if(!slot)return false
  p[fields[slot]]=kind.slice(4)
  const w=gunStats(p,slot)
  p[w.magazineField]=w.magazine
  p[w.ammoField]=0
  if(p.workshopGun===slot)p.workshopGun=''
  p.equippedWeapon=slot
  clearDry(p.playerId)
  return true
}
