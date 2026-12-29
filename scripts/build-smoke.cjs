const fs=require('fs'),{PNG}=require('pngjs')
const p=new PNG({width:128,height:128})
let seed=38
function rand(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
const clouds=Array.from({length:46},()=>{const a=rand()*6.283,r=rand()*.66;return [r*Math.cos(a),r*Math.sin(a),.08+rand()*.25]})
for(let y=0;y<128;y++)for(let x=0;x<128;x++){
 const u=(x-63.5)/64,v=(y-63.5)/64
 let n=0
 for(const [cx,cy,r] of clouds)n+=Math.exp(-((u-cx)**2+(v-cy)**2)/(r*r))
 const c=Math.floor(150+Math.min(95,n*12)+rand()*9)
 const a=Math.min(1,n*.27)*Math.max(0,1-u*u-v*v)**1.35
 p.data.set([c,c,c,Math.round(a*210)],(128*y+x)*4)
}
fs.writeFileSync('Images/ui/combat-smoke.png',PNG.sync.write(p))
