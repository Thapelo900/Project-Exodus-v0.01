const fs=require('fs'),{PNG}=require('pngjs'),ts=require('typescript')
const modules={'@dcl/sdk/math':{Vector3:{create:(x,y,z)=>({x,y,z})}}}
function load(name){
 if(!modules[name]){
  const code=ts.transpileModule(fs.readFileSync('src/shared/'+name+'.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText
  Function('require','exports',code)(load,modules[name]={})
 }
 return modules[name]
}
const nav=load('./groundNavigation'),config=load('./config')
const walls=load('./worldGrid').wallRows.map(r=>Buffer.from(r,'hex'))
function texture(name,n,pixel){
 const image=new PNG({width:n,height:n})
 for(let y=0;y<n;y++)for(let x=0;x<n;x++)image.data.set([...pixel(x,y),255],4*(y*n+x))
 fs.writeFileSync('Images/ui/'+name+'.png',PNG.sync.write(image,{filterType:0,deflateStrategy:0,deflateLevel:9}))
}
const details=load('./districtDetails'),shore=load('./shore').shoreline
const features=new Map()
function mark(p,r,color){
 for(let x=Math.round(p.x*2)-r;x<=Math.round(p.x*2)+r;x++)
  for(let z=Math.round(p.z*2)-r;z<=Math.round(p.z*2)+r;z++)features.set(z*960+x,color)
}
for(const p of details.rubble)if(nav.islandAt(p.x,p.z)&&!config.isOnMutantBridge(p))mark(p,2,[171,119,73])
const city=load('./metroLayout').city
const terrainColors=[[103,139,74],[125,131,101],[136,127,93],[111,121,73],[136,130,84],[132,125,106],[133,124,68],[94,138,68],[210,183,119]]
const roadMasks=new Map(load('./roadLevels').roadLevels.map(([x,z,mask])=>[x+512*z,mask]))
const centers=[...details.districts,[336,384]]
function shade(color,v){return color.map(n=>Math.max(0,Math.min(255,Math.round(n+v))))}
for(const p of city){
 if(p.kind==='Garden')mark(p,11,[77,151,65])
 if(p.kind==='Meadow')mark(p,4,[99,149,63])
 if(['Street','Junction','Crossing','Pier'].includes(p.kind)){
  const w=Math.round(p.w),d=Math.round(p.d)
  for(let x=-w;x<w;x++)for(let z=-d;z<d;z++){
   const t=p.yaw?z:x,border=x===-w||x===w-1||z===-d||z===d-1
   let color=p.kind==='Street'?Math.abs(t)>=7?[177,172,146]:t===0&&(x+z)%5>=0?[202,168,104]:[80,78,74]:
    p.kind==='Junction'?Math.abs(x)>6&&Math.abs(z)>6?[177,172,146]:[80,78,74]:
    p.kind==='Boat'?[244,213,158]:p.kind==='Pier'?[156,105,62]:p.kind==='Crossing'?[217,180,112]:p.kind==='Freight'?[180,70,42]:[113,148,146]
   if(p.kind==='Junction'){
    const mask=roadMasks.get(p.x+512*p.z)
    const vertical=Math.abs(z+.5)>7,horizontal=Math.abs(x+.5)>7
    if(horizontal&&!(mask&(x>0?1:4))||vertical&&!(mask&(z>0?2:8)))color=[180,169,146]
    if((mask&(mask-1))===0&&Math.abs(x)<4&&Math.abs(z)<4)color=[126,119,99]
   }
   features.set((p.z*2+z)*960+p.x*2+x,border&&p.kind!=='Street'&&p.kind!=='Junction'?shade(color,-44):color)
  }
 }
}
for(const p of city){
 if(['Palm','Pine','Canopy'].includes(p.kind)){
  for(let i=-5;i<=5;i++)for(let j=-5;j<=5;j++){
   const r=Math.hypot(i,j)
   if(r<4+.48*Math.sin(i*9+j*3))features.set((p.z*2+j)*960+p.x*2+i,shade(p.kind==='Pine'?[33,82,44]:[55,112,47],j*5-i*4-r*3))
  }
 }
 if(p.kind==='Standard')mark(p,3,[255,92,36])
}
const land=new Uint8Array(960*960)
for(let j=0;j<960;j++)for(let i=0;i<960;i++)land[j*960+i]=+nav.islandAt(i/2,j/2)
texture('sector-grid',960,(i,j)=>{
 const x=i/2,z=(959-j)/2,key=(959-j)*960+i
 const noise=((i*167+j*331+i*j*13)%23-11)*.55
 const contour=Math.sin(i*.12+Math.sin(j*.19))*3+Math.sin(j*.067+i*.035)*6+Math.sin(i*.31+j*.37)*2
 if(config.isOnMutantBridge({x,z}))return config.protectedApproach({x,z})?[250,166,54]:[220,198,158]
 if(Math.abs(x-120)<22&&Math.abs(z-380)<22)return i%8===0||j%8===0?[166,165,131]:[112,113,88]
 const feature=features.get(key)
 if(feature)return feature
 if(Math.abs(x-96)<42&&Math.abs(z-112)<42&&walls[959-j][i>>3]&(1<<(i&7)))return [211,197,169]
 const edge=n=>[key-n,key+n,key-n*960,key+n*960].some(k=>land[k]!==undefined&&land[k]!==land[key])
 if(land[key]){
  if(edge(2))return shade([224,202,139],noise)
  let nearest=Infinity,region=0
  for(let a=0;a<centers.length;a++){
   const [cx,cz]=centers[a],dist=(cx-x)**2+(cz-z)**2
   if(dist<nearest){region=a;nearest=dist}
  }
  const base=region===8&&x<311?terrainColors[4]:terrainColors[region]
  return shade(base,noise+contour+(edge(5)?18:0)+(shore[Math.floor(z)*480+Math.floor(x)]?6:0))
 }
 const depth=edge(2)?[123,194,177]:edge(6)?[63,150,145]:edge(14)?[39,111,123]:[22,64,84]
 return shade(depth,noise*.35+contour*.45+(i%64===0||j%64===0?6:0))
})
// Reference sheet for reviews. Runtime draws the buildings separately so demolished sites disappear.
const preview=PNG.sync.read(fs.readFileSync('Images/ui/sector-grid.png'))
for(const p of city.filter(p=>p.hp===200)){
 for(let x=-Math.round(p.w);x<Math.round(p.w);x++)for(let z=-Math.round(p.d);z<Math.round(p.d);z++){
  const color=x===-p.w||z===-p.d||x===p.w-1||z===p.d-1?[44,38,28]:
   x===-p.w+1||z===p.d-2?[255,242,211]:x>p.w-5||z<4-p.d?[107,84,68]:
   p.kind==='Hospital'&&(Math.abs(x)<2||Math.abs(z)<2)?[214,54,38]:p.kind==='DockCrane'?[253,172,63]:[213,193,158]
  preview.data.set([...color,255],4*((959-p.z*2-z)*960+p.x*2+x))
 }
}
fs.writeFileSync('scripts/atlas.png',PNG.sync.write(preview))
texture('steel-grid',512,(x,y)=>{
 const a=x%64,b=y%64
 if(a===0||b===0)return [6,12,19]
 if(a===1||b===1)return [113,136,148]
 if(a===4&&b<14||b===4&&a<14)return [43,219,244]
 if(a>52&&b>52&&(a+b)%6<3)return [187,119,37]
 const f=36+((a*31+b*7)%9)+Math.floor(b/8)%3
 return [f,f+12,f+22]
})
texture('night-glass',256,(x,y)=>{
 const a=x%32,b=y%16
 if(a<3||b<4)return [12,19,31]
 if(b===4)return [71,90,103]
 const i=Math.floor(x/32),j=Math.floor(y/16)
 if((i*13+j*19+i*j)%11<4&&b<13&&a>6&&a<28)return j%5?[52,171,204]:[243,121,53]
 return [23,38,53+(y%16)]
})
