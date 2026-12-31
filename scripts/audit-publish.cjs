const fs = require('node:fs')
const {getPublishableFiles} = require('../node_modules/@dcl/sdk-commands/dist/logic/project-files')
const crypto = require('node:crypto')
async function report() {
  const rules = fs.readFileSync('.dclignore','utf8')
  const list = async text => (await getPublishableFiles({fs:{readFile:async()=>text}},process.cwd())).map(x=>x.replaceAll('\\','/'))
  const previous = await list(rules.split('# Local recovery')[0])
  const current = await list(rules)
  const size = files => files.reduce((n,file)=>n+fs.statSync(file).size,0)
  const scene = JSON.parse(fs.readFileSync('scene.json'))
  const hashes = new Map()
  for (const file of current) {
    const hash = crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex')
    if (hashes.has(hash)) console.log('Duplicate',file,hashes.get(hash))
    hashes.set(hash,file)
  }
  console.log('Before',previous.length,size(previous),'Current',current.length,size(current),'Unique bytes',size([...hashes.values()]))
  if (process.argv.includes('--manifest')) fs.writeFileSync('.publish-list.json',JSON.stringify(current))
  const source = fs.readdirSync('src',{recursive:true}).filter(p=>/\.tsx?$/.test(p)).map(p=>'src/'+p)
  const refs = [scene.main,scene.display.navmapThumbnail,'main.crdt',...[...source,'assets/scene/main.composite','main.crdt'].flatMap(f=>fs.readFileSync(f,'latin1').match(/(?:assets|images|videos)\/[\w .\/-]+?\.(?:glb|jpg|jpeg|png|mp4|mp3|wav)/gi)||[])]
  // The HUD constructs these names at runtime.
  for (let n=0; n<8; n++) refs.push('Images/ui/player-arrow-'+n+'.png')
  const ui=fs.readFileSync('src/client/ui.tsx','utf8')
  const ranks=ui.match(/const rankFiles\s*=\s*\[([^\]]+)\]/)?.[1].match(/[a-z_]+/g)
  if (ranks?.length !== 10) throw Error('Check the rank icon list')
  for (const suffix of ['', '-locked']) {
    for (const rank of ranks) refs.push('Images/ui/soldier-ranks/'+rank+suffix+'-icon.png')
    for (let n=1; n<=30; n++) refs.push('Images/badges/badge-'+String(n).padStart(2,'0')+suffix+'.png')
  }
  for (const terminal of ['MissionDesk','GearDesk','TraderDesk','BadgeDesk','Arrival']) refs.push('assets/Models/Metro/'+terminal+'.glb')
  for (const file of fs.readdirSync('assets/Models/Metro/Interiors')) {
    if (file.endsWith('.glb')) refs.push('assets/Models/Metro/Interiors/'+file)
  }
  for (const asset of ['Taxi','Blaze','ArenaVenue','Network','Rover','Courier']) refs.push('assets/Models/Metro/'+asset+'.glb')
  for (const name of ['Viper','Spectre','Nova','Talon','Arc']) {
    refs.push('assets/Models/FPS/FPS_'+name+'.glb','assets/Models/Avatar'+name+'.glb','Images/ui/onyx-'+name.toLowerCase()+'.png')
  }
  for (const fx of ['viper-shot','spectre-shot','nova-shot','talon-shot','arc-shot','metal-hit','mutant-hit']) refs.push('assets/Audio/User/'+fx+'.mp3')
  for(const mesh of ['AvatarRifle','AvatarShotgun','AvatarPistol','DriverPull']) refs.push('assets/Models/'+mesh+'.glb')
  const names = new Set(current.map(s=>s.toLowerCase()))
  const missing = [...new Set(refs.filter(x=>!names.has(x.toLowerCase())))]
  console.log('Missing required paths',missing)
  if (missing.length) process.exitCode=1
}
report()
