const fs=require('fs'),{PNG}=require('pngjs')
// Procedural HUD sprites: distance to the eight edges of a bevelled frame.
function glow(name,w,h,cut){
 const im=new PNG({width:w,height:h})
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const u=Math.min(x+.5,w-x-.5),v=Math.min(y+.5,h-y-.5)
  const d=Math.max(14-u,14-v,(28+cut-u-v)/Math.SQRT2)
  const a=Math.exp(-d*d/65)*.54+Math.exp(-d*d/8)*.68
  const i=(y*w+x)*4
  im.data.fill(255,i,i+3)
  im.data[i+3]=Math.min(255,Math.round(a*255))
 }
 fs.writeFileSync('Images/ui/'+name+'.png',PNG.sync.write(im))
}
glow('exodus-mode-rim',528,668,32)
glow('exodus-enter-rim',652,104,20)
const im=new PNG({width:96,height:96})
for(let y=0;y<96;y++)for(let x=0;x<96;x++){
 const a=x-47.5,b=y-47.5,d=a*a+b*b,i=(y*96+x)*4
 im.data.fill(255,i,i+3)
 im.data[i+3]=Math.min(255,Math.round(190*Math.exp(-d/265)+255*Math.exp(-d/22)+120*Math.exp(-a*a/540-b*b/2)+100*Math.exp(-b*b/410-a*a/2)))
}
fs.writeFileSync('Images/ui/exodus-rim-spark.png',PNG.sync.write(im))
