import type { GunId } from '../shared/arsenal'

// Asset paths stay explicit so publish audits can verify all three views.
export const gunVisuals = {
  viper:   {fps:'assets/Models/FPS/FPS_Viper.glb',   world:'assets/Models/AvatarViper.glb',   icon:'Images/ui/onyx-viper.png',   muzzle:[0,.078,.48]},
  spectre: {fps:'assets/Models/FPS/FPS_Spectre.glb', world:'assets/Models/AvatarSpectre.glb', icon:'Images/ui/onyx-spectre.png', muzzle:[0,.078,.895]},
  nova:    {fps:'assets/Models/FPS/FPS_Nova.glb',    world:'assets/Models/AvatarNova.glb',    icon:'Images/ui/onyx-nova.png',    muzzle:[0,.0754,.68]},
  talon:   {fps:'assets/Models/FPS/FPS_Talon.glb',   world:'assets/Models/AvatarTalon.glb',   icon:'Images/ui/onyx-talon.png',   muzzle:[0,.07,.285]},
  arc:     {fps:'assets/Models/FPS/FPS_Arc.glb',     world:'assets/Models/AvatarArc.glb',     icon:'Images/ui/onyx-arc.png',     muzzle:[0,.078,.67]}
}
export function hasGunVisual(id:string):id is keyof typeof gunVisuals {
  return Object.prototype.hasOwnProperty.call(gunVisuals,id)
}
export function gunArt(id:GunId){
  if(hasGunVisual(id))return gunVisuals[id].icon
  return id==='empty'?'':id==='pulse-rifle'?'Images/ui/onyx-rifle.png':id==='rail-pistol'?'Images/ui/onyx-pistol.png':'Images/ui/onyx-shotgun.png'
}

// Authored directly from each FPS shell before its glove geometry is added.
// Grip origin, local +Z barrel and metres match the five expansion models.
export const worldGuns = {
  ...gunVisuals,
  'pulse-rifle': {world:'assets/Models/AvatarRifle.glb',muzzle:[0,.078,.606]},
  'rail-pistol': {world:'assets/Models/AvatarPistol.glb',muzzle:[0,.07,.21]},
  scattergun: {world:'assets/Models/AvatarShotgun.glb',muzzle:[0,.0754,.68]}
} as const
