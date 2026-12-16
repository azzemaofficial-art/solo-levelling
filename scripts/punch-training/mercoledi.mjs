// Registro personale delle combo. La lettura non modifica i progressi sul server.
import { createHash } from 'node:crypto';
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { EMANUELE_CHAT_ID } from '../../src/utils/fuelPlan.js';
import { kvCommand } from '../../lib/kv.js';
import { reviewComboMotion } from '../../lib/mmaComboMotion.js';
import { inspectBody } from '../../lib/mmaFraming.js';
import { PRIV } from './dati.mjs';
import { decode } from './clip-vere.mjs';
import { replayClip } from './allenamenti-veri.mjs';

const rome=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Rome',year:'numeric',month:'2-digit',day:'2-digit'});
const dayOf=value=>{
  const time=new Date(value??NaN);
  return Number.isFinite(time.getTime()) ? rome.format(time) : null;
};
const epoch=t=>Number.isSafeInteger(t) && t>1e12 ? t : null;
const when=c=>epoch(c.session) ?? epoch(c.rep) ?? Date.parse(c.ts);
const comboKey=c=>[c.session,c.rep].join('/');
const stamp=c=>epoch(c.revision) ?? Date.parse(c.ts) ?? 0;
const unique=(items,key)=>{
  const latest=new Map();
  for(const entry of items){
    const from=latest.get(key(entry));
    if(!from || (stamp(entry)||0)>=(stamp(from)||0)) latest.set(key(entry),entry);
  }
  return [...latest.values()].sort((a,b)=>String(key(a)).localeCompare(String(key(b))));
};

export function dayData(day,items,reviews=[]) {
  const relevant=items.filter(c=>c && !c.src && Array.isArray(c.expected) && c.rep!=null && dayOf(when(c))===day);
  const notes=reviews.filter(r=>r?.id && dayOf(r.sessionAt??r.at)===day &&
    (r.mode==='combo' || r.sessionMode==='combo') && ['session','annotation'].includes(r.type));
  return {day,items:unique(relevant,comboKey),reviews:unique(notes,r=>r.type+'/'+r.id)};
}

function inspectRep(c) {
  const info={n:c.n,combo:c.combo,stance:c.stance,grade:c.coach?.grade,score:c.coach?.total,
    expected:c.expected,status:c.coach?.st,issues:c.coach?.is,feedback:c.ok,wrong:c.wrong,
    elapsedMs:c.t?.at(-1),cut:c.cut,model:c.phone?.model,templates:c.templates};
  if (Array.isArray(c.motion)) info.motion=c.motion;
  if (!c.w?.length) return {...info,noDepth:true};
  try {
    const frames=decode(c);
    const replay=replayClip(c);
    if (!replay) return {...info,incomplete:true};
    const counts={};
    for (const f of frames) {
      const reading=inspectBody(f.points,c.aspect||1);
      for(const [name,state] of Object.entries(reading.parts)) counts[name]=(counts[name]||0)+Number(state==='clear');
    }
    info.frames=frames.length;
    info.visible=counts;
    info.replayed=replay.result.moves.map(m=>m.status);
    info.replayedDifferently=info.replayed.some((v,i)=>c.coach?.st?.[i]!==v);
    if (!info.motion && c.aspect) {
      info.reconstructed=true;
      info.motion=reviewComboMotion(replay.result.moves,frames,c.aspect,c.stance);
    }
    info.timing=(c.seen||[]).map(g=>({move:g.move,start:g.start,peak:g.peakT,end:g.end,unsure:g.unsure}));
  } catch { info.incomplete=true; }
  return info;
}

const median=values=>{
  const a=values.filter(Number.isFinite).sort((a,b)=>a-b);
  return a.length ? (a[Math.floor((a.length-1)/2)]+a[Math.floor(a.length/2)])/2 : null;
};
export function comboReport({day,items,reviews=[]},details=false) {
  const grouped=new Map();
  for (const c of [...items].sort((a,b)=>when(a)-when(b) || a.rep-b.rep)) {
    const id=c.series||c.session;
    if (!grouped.has(id)) grouped.set(id,{combo:c.combo,at:new Date(when(c)).toISOString(),reps:[]});
    grouped.get(id).reps.push(inspectRep(c));
  }
  const summaries=reviews.filter(r=>r.type==='session');
  const series=[];
  for(const [id,{combo,at,reps}] of grouped) {
    const registered=summaries.find(s=>s.id===id);
    const issues=new Map(), turns={}, visibility={}, movements=new Map();
    const counts={ok:0,partial:0,missing:0,guided:0};
    for (const r of reps) {
      for (const status of r.status||[]) if(Object.hasOwn(counts,status)) counts[status]++;
      for (const [k,v] of Object.entries(r.visible||{})) visibility[k]=(visibility[k]||0)+v;
      for (const [i,move] of r.expected.entries()) {
        const m=movements.get(move)||{expected:0,ok:0,disputed:0};
        m.expected++;m.ok+=Number(r.status?.[i]==='ok');m.disputed+=Number(r.wrong?.includes(i)===true);
        movements.set(move,m);
        for (const key of r.issues?.[i]||[]) issues.set(key,(issues.get(key)||0)+1);
      }
      for(const gesture of r.motion||[]) {
        for(const k of ['shoulders','hips','left','right']){
          const turn=gesture.turns?.[k];
          if (!turn) continue;
          const part=turns[k]??={angles:[],eligible:0,reasons:new Map()};
          part.eligible++;
          if (Number.isFinite(turn.degrees)) part.angles.push(turn.degrees);
          else {const reason=turn.part||turn.reason||'incerta';part.reasons.set(reason,(part.reasons.get(reason)||0)+1);}
        }
      }
    }
    series.push({combo,at,reps:reps.length,registeredReps:registered?.counts?.reps??null,
      scores:reps.map(r=>r.score),medianScore:median(reps.map(r=>r.score)),
      frames:reps.reduce((n,r)=>n+(r.frames||0),0),visibleFrames:visibility,
      counts,movements:Object.fromEntries(movements),automaticIssues:Object.fromEntries(issues),
      confirmed:reps.filter(r=>r.feedback===true).length,disputed:reps.filter(r=>r.feedback===false).length,
      differentOnReplay:reps.filter(r=>r.replayedDifferently).length,
      unavailable:reps.filter(r=>r.incomplete||r.noDepth).length,
      turns:Object.fromEntries(Object.entries(turns).map(([k,p])=>[k,{eligible:p.eligible,
        estimates:p.angles.length,medianDegrees:median(p.angles),missing:Object.fromEntries(p.reasons)}])),
      ...(details && {details:reps})});
  }
  return {day,repetitions:items.length,recordedSeries:summaries.length,
    recordedReps:summaries.reduce((n,r)=>n+(r.counts?.reps||0),0),
    annotations:reviews.filter(r=>r.type==='annotation').length,series};
}

// L'orario di ricezione è apposto dal server. Scorri a ritroso fino
// al giorno prima, poi filtra sul dispositivo per ora della seduta.
async function register(name,firstDay){
  const result=[], key=name+':'+EMANUELE_CHAT_ID;
  const cutoff=Date.parse(firstDay+'T00:00:00Z')-86400000;
  const [size]=await kvCommand(['EVAL',"return {redis.call('LLEN',KEYS[1])}",1,key]);
  if (!Number.isSafeInteger(size) || size<0) throw new Error('Conteggio del registro non disponibile.');
  for (let end=size;end>0;end-=8){
    const start=Math.max(0,end-8);
    const page=await kvCommand(['LRANGE',key,start,end-1]);
    if (page.length!==end-start) throw new Error('Registro modificato durante la lettura. Riprovare.');
    let older=true;
    for (const raw of page){
      const entry=JSON.parse(raw);
      if (!(Date.parse(entry.ts)<cutoff)) older=false;
      if (!entry.owner || String(entry.owner)===EMANUELE_CHAT_ID) result.push(entry);
    }
    if(older) break;
  }
  return result;
}
const digest=raw=>createHash('sha256').update(raw).digest('hex');
export async function archiveDay(data,folder=new URL('mercoledi/',PRIV)){
  await mkdir(folder,{recursive:true,mode:0o700});
  let previous=dayData(data.day,[]);
  for (const name of (await readdir(folder)).sort()) {
    if (!name.startsWith(data.day+'-') || !name.endsWith('.json')) continue;
    const raw=await readFile(new URL(name,folder),'utf8');
    if(name!==data.day+'-'+digest(raw)+'.json') throw new Error('Impronta della copia precedente non valida.');
    const saved=JSON.parse(raw);
    previous=dayData(data.day,[...previous.items,...saved.items],[...previous.reviews,...saved.reviews]);
  }
  const merged=dayData(data.day,[...previous.items,...data.items],[...previous.reviews,...data.reviews]);
  if (!merged.items.length && !merged.reviews.length) return {data:merged,archive:'empty'};
  const raw=JSON.stringify(merged), file=new URL(data.day+'-'+digest(raw)+'.json',folder);
  let archive='saved';
  try {await writeFile(file,raw,{flag:'wx',mode:0o600});}
  catch (e){if(e.code!=='EEXIST') throw e;archive='unchanged';}
  if (await readFile(file,'utf8')!==raw) throw new Error('Rilettura del registro non riuscita.');
  return {data:merged,archive};
}

async function main(){
  const args=process.argv.slice(2);
  const option=k=>args.includes(k)?args[args.indexOf(k)+1]:null;
  const day=option('--day')||dayOf(Date.now());
  const anchor=new Date(day+'T12:00:00Z');
  if(!/^\d{4}-\d{2}-\d{2}$/.test(day) || dayOf(anchor)!==day || anchor.getUTCDay()!==3)
    throw new Error('Specifica un mercoledì con --day AAAA-MM-GG.');
  const file=option('--file');
  if (file && args.includes('--archive')) throw new Error('Archivia solo dal registro personale.');
  const source=file ? JSON.parse(await readFile(file,'utf8')) : null;
  const days=args.includes('--previous')?[dayOf(+anchor-7*86400000),day]:[day];
  const clips=file ? (Array.isArray(source)?source:source.items) : await register('mma_train',days[0]);
  const reviews=file ? (source.reviews||[]) : await register('mma_review',days[0]);
  if (!Array.isArray(clips) || !Array.isArray(reviews)) throw new Error('Registro non valido.');
  const reports=[];
  for (const date of days){
    const current=dayData(date,clips,reviews);
    const {data,archive}=args.includes('--archive') ? await archiveDay(current) : {data:current};
    reports.push({source:file?'local':'cloud',received:current.items.length,archive,...comboReport(data,args.includes('--detail'))});
  }
  console.log(JSON.stringify(reports,null,2));
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href)
  main().catch(e=>{console.error('Revisione non completata.',e.name==='KvError'?'Registro cloud non disponibile.':e.message);process.exitCode=1;});
