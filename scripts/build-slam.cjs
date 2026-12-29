const {PNG}=require('pngjs'),fs=require('fs')
const p=new PNG({width:256,height:256})
for(let y=0;y<256;y++)for(let x=0;x<256;x++){
 const u=x-127.5,v=y-127.5,r=Math.hypot(u,v),a=Math.atan2(v,u)
 const ring=r>121||Math.abs(r-95)<1.5||Math.abs(r-22)<2
 const segments=r>108&&r<118&&Math.cos(24*a)>.04
 const cross=Math.min(Math.abs(u),Math.abs(v))<2&&r<52
 const bright=ring||segments||cross
 p.data.set([255,bright?65:8,bright?18:5,r>127?0:bright?255:55],4*(y*256+x))
}
fs.writeFileSync('Images/ui/king-slam.png',PNG.sync.write(p))
