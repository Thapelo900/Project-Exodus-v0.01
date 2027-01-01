const fs=require('node:fs')
const ts=require('typescript')
const assert=require('node:assert/strict')
const compile=(src,jsx=false)=>ts.transpileModule(src,{fileName:jsx?'test.tsx':'test.ts',compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,jsx:ts.JsxEmit.React}}).outputText
let mode=1,now=1000
const poses=[{position:{x:0,y:0,z:0}},{position:{x:0,y:1.7,z:0}}]
const ecs={CameraType:{CT_FIRST_PERSON:1,CT_THIRD_PERSON:3},CameraMode:{getOrNull:()=>({mode})},Transform:{getOrNull:i=>poses[i]},engine:{PlayerEntity:0,CameraEntity:1}}
const clientState={insideOutpost:false,isMobile:false}
const camera={}
new Function('require','exports','Date',compile(fs.readFileSync('src/client/camera.ts','utf8')))(id=>id.endsWith('ecs')?ecs:{clientState},camera,{now:()=>now})
const fps=camera.isFirstPersonCamera
assert(fps())
poses[0].position.x=1.05
now+=50
assert(fps())
now+=110
assert(!fps())
poses[1].position.x=1.05
assert(fps())
mode=3
assert(!fps())
mode=1
clientState.insideOutpost=true
assert(!fps())
clientState.insideOutpost=false
poses[0].position.x=5
assert(!fps())
const ui=fs.readFileSync('src/client/ui.tsx','utf8')
const source=ui.slice(ui.indexOf('function quickSlot('),ui.indexOf('function crosshair()'))
const player={petrol:360.83}
const env={React:{createElement:(type,props,...children)=>({type,...props,children:children.flat()})},UiEntity:'box',Label:'text',panel:{},c:{},Color4:{fromHexString:v=>v},clientState,assetIcon:src=>src,gunStats:(_,slot)=>({gunId:slot}),gunArt:id=>id,getLocalPlayerState:()=>player,slots:['pulse-rifle','rail-pistol','scattergun']}
const quickbar=new Function(...Object.keys(env),compile(source,true)+';return quickbar')(...Object.values(env))
for(const mobile of [false,true]){
 clientState.isMobile=mobile
 for(const amount of [0,360.83,560.83,600]){
  player.petrol=amount
  const bar=quickbar()
  assert.equal(bar.children.length,9)
  assert.equal(bar.children.filter(slot=>slot.onMouseDown).length,8)
  const petrol=bar.children[8]
  assert.equal(petrol.children[1],'Images/loot-petrol.png')
  assert.equal(petrol.children[2].value,'PETROL  '+Math.floor(amount)+'m')
  assert(bar.children.reduce((width,slot)=>width+slot.uiTransform.width+4,0)<=bar.uiTransform.width-4)
 }
}
console.log('Passed FPS camera lag, third-person transitions, and mobile/desktop petrol quickbar checks')
