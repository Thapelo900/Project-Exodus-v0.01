/** Creator Hub / local-solo RP sandbox. NEVER sends RP to the authoritative server.
 * Session-scoped on purpose: offline client storage is not trusted for live ranks.
 */
import { getLocalSoloPlayer } from './localSolo'

const RANKS:[string,number][]=[['RECRUIT',0],['PRIVATE',2700],['CORPORAL',6000],['SERGEANT',12000],['LIEUTENANT',22000],['CAPTAIN',36000],['MAJOR',55000],['COLONEL',80000],['GENERAL',110000],['EXODUS COMMANDER',150000]]
const DEFS=[
 {id:'d-mutant',type:'daily',name:'MUTANT EXTERMINATION',metric:'mutantKills',goal:10,rp:20},
 {id:'d-drone',type:'daily',name:'DRONE HUNTER',metric:'droneKills',goal:5,rp:15},
 {id:'d-supply',type:'daily',name:'SUPPLY RECOVERY',metric:'lootCollected',goal:3,rp:25},
 {id:'w-king',type:'weekly',name:'KING MUTANT HUNT',metric:'kingKills',goal:3,rp:100},
 {id:'w-combat',type:'weekly',name:'COMBAT VETERAN',metric:'kills',goal:100,rp:80},
 {id:'w-squad',type:'weekly',name:'SQUAD ASSAULT',metric:'squadCompleted',goal:5,rp:60},
 {id:'w-supply',type:'weekly',name:'SUPPLY RECOVERY',metric:'lootCollected',goal:15,rp:75},
 {id:'w-survivor',type:'weekly',name:'SURVIVOR',metric:'missionsCompleted',goal:10,rp:50}
] as const
const periodKey=(type:string)=>{const d=new Date();if(type==='daily')return 'd-'+d.toISOString().slice(0,10);const day=(d.getUTCDay()+6)%7;return 'w-'+new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth(),d.getUTCDate()-day)).toISOString().slice(0,10)}
const metrics=()=>{const p=getLocalSoloPlayer();return {mutantKills:p?.mutantKills??0,droneKills:p?.droneKills??0,lootCollected:p?.lootCollected??0,kills:p?.kills??0,missionsCompleted:p?.missionsCompleted??0,kingKills:0,squadCompleted:0}}
type Metric=ReturnType<typeof metrics>
type Period={baseline:Metric,claimed:string[]}
const periods:Record<string,Period>={}
let rp=0
function period(type:string){const key=periodKey(type);if(!periods[key])periods[key]={baseline:metrics(),claimed:[]};for(const k of Object.keys(periods))if(k!==periodKey('daily')&&k!==periodKey('weekly'))delete periods[k];return periods[key]}
function progress(def:typeof DEFS[number]){const now=metrics(),baseline=period(def.type).baseline;return Math.min(def.goal,Math.max(0,now[def.metric]-baseline[def.metric]))}
function ops(){const base=DEFS.map(def=>({...def,progress:progress(def),claimed:period(def.type).claimed.includes(def.id)}));return [...base,...(['daily','weekly'] as const).map(type=>({id:type==='daily'?'d-bonus':'w-bonus',type,name:type==='daily'?'DAILY COMPLETION BONUS':'WEEKLY COMPLETION BONUS',goal:type==='daily'?3:5,rp:type==='daily'?50:200,progress:DEFS.filter(def=>def.type===type&&period(type).claimed.includes(def.id)).length,claimed:period(type).claimed.includes(type==='daily'?'d-bonus':'w-bonus')}))]}
export function localOperationsSnapshot(){const m=metrics();let rank=0;RANKS.forEach((r,i)=>{if(rp>=r[1])rank=i});return {rp,rank,ranks:RANKS,ops:ops(),dailyKey:periodKey('daily'),weeklyKey:periodKey('weekly'),stats:{kills:m.kills,missions:m.missionsCompleted,mutants:m.mutantKills,drones:m.droneKills},localPreview:true}}
export function localOperationsAction(action:string,id=''){if(action==='refresh')return 'LOCAL SOLO TEST MODE — RP RESETS WHEN PREVIEW RESTARTS';let total=0;for(const o of ops()){if(action!=='claimAll'&&!(action==='claim'&&o.id===id))continue;if(o.claimed||o.progress<o.goal)continue;period(o.type).claimed.push(o.id);rp+=o.rp;total+=o.rp}
// Recompute bonuses after primary rewards have been claimed.
if(action==='claimAll')for(const o of ops().filter(o=>o.id==='d-bonus'||o.id==='w-bonus')){if(!o.claimed&&o.progress>=o.goal){period(o.type).claimed.push(o.id);rp+=o.rp;total+=o.rp}}
return total?`LOCAL TEST: +${total} RP claimed`:'No completed RP rewards to claim'}
