// Procedural emissive trims in the lobby's 1672 x 941 design coordinates.
const fs=require('fs'),zlib=require('zlib')
function uint(n){const b=Buffer.alloc(4);b.writeUInt32BE(n>>>0);return b}
function chunk(type,data){
 const b=Buffer.concat([Buffer.from(type),data])
 let crc=-1
 for(const byte of b){crc^=byte;for(let i=0;i<8;i++)crc=(crc>>>1)^((crc&1)?0xedb88320:0)}
 return Buffer.concat([uint(data.length),b,uint(~crc)])
}
function trim(name,w,h,c,rgb,header=false){
 const W=2*(w+12),H=2*(h+12),data=Buffer.alloc((W*4+1)*H)
 for(let j=0;j<H;j++)for(let i=0;i<W;i++){
  const x=(i+.5)/2-6,y=(j+.5)/2-6
  const a=Math.min(x,w-x),b=Math.min(y,h-y)
  const d=header?Math.hypot(Math.max(0,5-a),y-h+2):Math.abs(Math.min(a,b,(a+b-c)*Math.SQRT1_2))
  const light=Math.exp(-d*d/11),core=Math.exp(-d*d/1.1)
  const flare=Math.exp(-((x-w*.26)**2+(y-h)**2*8)/170)+Math.exp(-((x-w*.74)**2+y*y*8)/170)
  const energy=Math.min(1,core*(a<c+7?.7:.24)+flare*.7)
  const offset=j*(W*4+1)+1+i*4
  rgb.forEach((v,k)=>data[offset+k]=v+(255-v)*energy)
  data[offset+3]=255*Math.min(1,core+.46*light+.28*flare)
 }
 fs.writeFileSync('Images/ui/lobby-'+name+'.png',Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),chunk('IHDR',Buffer.concat([uint(W),uint(H),Buffer.from([8,6,0,0,0])])),chunk('IDAT',zlib.deflateSync(data,{level:9})),chunk('IEND',Buffer.alloc(0))]))
}
const gold=[255,166,14],ice=[12,226,255],red=[255,34,39]
for(const [name,w,h,c] of [['gun',417,74,9],['slot',185,73,8],['mission',414,44,8]]){
 trim(name,w,h,c,ice);trim(name+'-on',w,h,c,gold)
}
trim('item',132,100,8,ice)
trim('quick',121,73,8,ice)
trim('join',360,50,10,ice)
trim('start',392,54,11,red)
trim('close',140,39,10,red)
trim('directory',413,202,14,ice)
trim('line',222,38,0,red,true)
