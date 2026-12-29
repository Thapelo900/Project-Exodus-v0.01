// Survey points shared with the tactical map generator.
export const districts=[[96,112],[240,216],[240,80],[111,296],[270,384],[387,285],[384,107],[120,380]]
export const rubble=districts.flatMap(([x,z],i)=>Array.from({length:6},(_,j)=>{
 const a=i*.67+j*1.047,r=32+(j*7+i)%10
 return {x:Math.round(x+r*Math.sin(a)),z:Math.round(z+r*Math.cos(a))}
}))
export const towers=Array.from({length:8},(_,i)=>({x:240+27*Math.sin(i*Math.PI/4),z:216+27*Math.cos(i*Math.PI/4)}))
