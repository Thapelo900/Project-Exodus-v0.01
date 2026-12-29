const fs=require('node:fs'),assert=require('node:assert/strict'),ts=require('typescript')
const source=fs.readFileSync('src/client/enemyHealth.ts','utf8'),out={}
Function('exports',ts.transpile(source,{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}))(out)
const target=new out.TargetVitals()
const a={botId:'one',displayName:'King Mutant',hp:360,maxHp:360,active:true}
const b={...a,botId:'two'}
assert.equal(target.read(a,undefined,0).hp,360)
target.confirm('one',316,100)
assert.equal(target.read(b,a,200).hp,316)
assert.equal(target.read(b,a,350).hp,360)
assert.equal(target.read(undefined,a,360).hp,316)
target.confirm('one',272,400)
target.confirm('one',316,450)
assert.equal(target.read(a,a,460).hp,272)
a.hp=150
assert.equal(target.read(a,a,510).hp,150)
assert.equal(target.read(undefined,a,1400),undefined)
target.confirm('one',0,1450)
assert.equal(target.read(a,a,1460).hp,0)
a.active=false
assert.equal(target.read(undefined,a,1850),undefined)
target.reset()
assert.equal(target.read(b,undefined,1900).hp,360)
console.log('Enemy health, duplicate names, recoil, target switching, out-of-order hits, kill and reset passed')
