const ts=require('typescript'),fs=require('fs'),assert=require('node:assert/strict')
const modules={'@dcl/sdk/math':{Vector3:{create:(x,y,z)=>({x,y,z})}}}
function load(name){
 if(!modules[name]){
  const out=ts.transpileModule(fs.readFileSync('src/shared/'+name+'.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText
  const exports=modules[name]={}
  Function('require','exports',out)(load,exports)
 }
 return modules[name]
}
const a=load('./arsenal'), {WEAPONS}=load('./config')
const starter=()=>({...a.starterGuns,playerId:'test',workshopGun:'',equippedWeapon:'pulse-rifle',
 ammoRifle:1,ammoShotgun:1,ammoPistol:1,magazineRifle:1,magazinePistol:1,magazineShotgun:1})
for(const w of Object.values(WEAPONS))for(const [id,profile] of Object.entries(a.newGuns)){
 const p=starter(), kind='gun-'+id
 p.equippedWeapon=w.id
 assert.equal(a.gunId({equippedWeapon:w.id}),w.id)
 assert.equal(a.gunEligible(p,kind),false)
 p[w.magazineField]=0
 assert.equal(a.grantGunLoot(p,kind,1),false)
 for(let i=0;i<3;i++)a.dryFire(p,500*i)
 assert.equal(a.gunId(p),w.id)
 p[w.ammoField]=0
 assert.equal(a.gunEligible(p,'ammo-'+id),false)
 assert(a.grantGunLoot(p,kind,1))
 assert.equal(a.gunId(p),id)
 assert.equal(p[w.magazineField],profile.magazine)
 assert.equal(a.gunStats(p).damage,profile.damage)
 assert.equal(a.grantGunLoot(p,kind,1),false)
 assert.equal(a.grantGunLoot(p,'ammo-'+({'pulse-rifle':'rifle',scattergun:'shotgun','rail-pistol':'pistol'})[w.id],42),false)
 assert(a.grantGunLoot(p,'ammo-'+id,13))
 assert.equal(p[w.ammoField],13)
 p[w.magazineField]=0
 p[w.ammoField]=0
 for(const t of [100,500,4000,4500])a.dryFire(p,t)
 assert.equal(a.gunId(p),id)
 a.dryFire(p,5000)
 assert.equal(a.gunId(p),'empty')
 assert(!a.grantGunLoot(p,'ammo-'+id,99))
 p.equippedWeapon=w.id==='pulse-rifle'?'scattergun':'pulse-rifle'
 assert(a.grantGunLoot(p,kind,1))
 assert.equal(p.equippedWeapon,w.id)
}
console.log('Passed 15 gun/slot combinations, loaded & reserve protection, legacy fallback, matching ammo, discard timing and replacement')
