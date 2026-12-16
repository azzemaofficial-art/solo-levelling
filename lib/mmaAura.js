import { speedIndex, RANKS } from './mmaMetrics.js';
import { inspectBody } from './mmaFraming.js';

export const AURA_KEY='shadow_monarch_mma_aura_v1';
export const AURA_EVENT='solo-mma-aura';
const dayFormat=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Rome'});
const avg=values=>values.length ? Math.round(values.reduce((sum,n)=>sum+n,0)/values.length) : null;
const validScore=x=>Number.isInteger(x) && x>=0 && x<=100;
export const auraRank=n=>validScore(n) ? RANKS[[10,25,50,75,90].filter(t=>n>=t).length] : null;

// Un pugno mancato, contestato o troncato non diventa un colpo lento.
// Il voto tecnico e le rotazioni non entrano nell'indice di velocità.
export function auraRep({moves,samples,aspect,rep,session,series,combo,stance,bag,motion,gestures=[]}) {
  const hits=[];
  for (const move of moves) {
    const g=move.gesture;
    if (move.status!=='ok' || g?.limb!=='arm' || g.unsure || ['drop','unclear'].includes(g.kind) ||
        !['return','settled'].includes(g.reason) || g.hit===false) continue;
    const points=speedIndex(move.id,g.speed);
    if (points==null) continue;
    hits.push({move:move.id,points,speed:g.speed,ms:Number.isFinite(g.impactMs)&&g.impactMs>0 ? g.impactMs : null});
  }
  let feet=0;
  for (const f of samples) {
    const {parts}=inspectBody(f.points,aspect);
    if (parts.left==='clear' && parts.right==='clear') feet++;
  }
  const eligible=moves.filter(m=>m.status!=='guided');
  const jabs=eligible.filter(m=>m.id==='jab');
  const jabOk=jabs.filter(m=>m.status==='ok').length;
  const missed=jabs.length>jabOk;
  const lead=gestures.filter(g=>g.limb==='arm' && g.side==='lead');
  const trace=missed ? !lead.length ? 'absent' : lead.some(g=>g.kind==='drop') ? 'return' : 'uncertain' : null;
  const hips=motion.flatMap(m=>Number.isFinite(m.turns?.hips?.degrees)?[m.turns.hips.degrees]:[]);
  return {at:rep,session,series,combo,stance,bag,day:dayFormat.format(session),revision:rep,
    expected:eligible.length,read:eligible.filter(m=>m.status==='ok').length,jabs:jabs.length,jabOk,trace,
    hits,hips,feet,frames:samples.length,disputed:false};
}

export function jabNote(trace,taught) {
  if (!trace) return '';
  const message=trace==='return' ? 'Braccio avanti rilevato, rientro non confermato.' :
    trace==='absent' ? 'Nessun movimento del braccio avanti riconosciuto nella finestra di ripresa.' :
    'Ho visto il braccio avanti, ma non ho potuto abbinarlo con sicurezza.';
  return 'Jab da verificare. '+message+(taught?'':' Manca il tuo esempio di jab per questa guardia.');
}

export const repAura=r=>r.disputed ? null : avg(r.hits.map(h=>h.points));
export function auraStats(rows) {
  const scores=rows.map(repAura).filter(validScore);
  const hits=rows.flatMap(r=>r.disputed?[]:r.hits);
  const sum=k=>rows.reduce((s,r)=>s+r[k],0);
  const mean=avg(scores);
  return {count:rows.length,measured:scores.length,mean,rank:auraRank(mean),
    peak:scores.length?scores.reduce((a,b)=>Math.max(a,b)):null,
    sessions:new Set(rows.map(r=>r.session)).size,series:new Set(rows.map(r=>r.series)).size,
    punches:hits.length,time:avg(hits.map(h=>h.ms).filter(Number.isFinite)),
    feet:sum('frames')?Math.round(100*sum('feet')/sum('frames')):null,
    turns:rows.reduce((n,r)=>n+r.hips.length,0),jabs:sum('jabs'),jabOk:sum('jabOk'),
    read:sum('read'),expected:sum('expected')};
}

function valid(r) {
  return r && Number.isSafeInteger(r.at) && Number.isSafeInteger(r.session) && Number.isSafeInteger(r.revision)
    && typeof r.series==='string' && typeof r.combo==='string' && /^\d{4}-\d{2}-\d{2}$/.test(r.day)
    && ['read','expected','jabs','jabOk','frames','feet'].every(k=>Number.isSafeInteger(r[k]) && r[k]>=0)
    && r.feet<=r.frames && r.read<=r.expected && r.jabOk<=r.jabs
    && Array.isArray(r.hips) && r.hips.every(Number.isFinite) && Array.isArray(r.hits)
    && r.hits.every(h=>h && validScore(h.points) && Number.isFinite(h.speed) && h.speed>0);
}
const id=r=>r.series+'/'+r.at;
export function mergeAura(current,saved) {
  const map=new Map();
  for(const rows of [current,saved]) if(Array.isArray(rows)) for(const r of rows) {
    if(!valid(r))continue;
    const prev=map.get(id(r));
    if(!prev || r.revision>prev.revision) map.set(id(r),r);
  }
  return [...map.values()].sort((a,b)=>a.at-b.at || a.series.localeCompare(b.series));
}
export function readAura(storage=globalThis.localStorage) {
  try {return mergeAura(JSON.parse(storage.getItem(AURA_KEY)||'[]'),[]);}
  catch {return [];}
}
export function saveAura(row,storage=globalThis.localStorage) {
  try {
    if (!valid(row))return false;
    const original=JSON.parse(storage.getItem(AURA_KEY)||'[]');
    const before=mergeAura(original,[]);
    if(!Array.isArray(original) || before.length!==original.length)return false;
    const after=mergeAura(before,[row]);
    const raw=JSON.stringify(after);
    storage.setItem(AURA_KEY,raw);
    if(storage.getItem(AURA_KEY)!==raw)return false;
    globalThis.window?.dispatchEvent(new Event(AURA_EVENT));
    globalThis.window?.dispatchEvent(new Event('solo-backup-changed'));
    return true;
  }catch{return false;}
}
export function changeVote(row,ok,now=Date.now()) {
  return {...row,disputed:!ok,revision:Math.max(now,row.revision+1)};
}
