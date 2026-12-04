// Reads only this athlete's review register, or an explicitly exported weekly file.
import { readFile } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { weekOf } from '../../lib/mmaReplay.js';
import { FRIDAY_ID } from '../../lib/mmaFriday.js';
import { weeklyRotationDecisions } from '../../lib/mmaRotationReview.js';
import { EMANUELE_CHAT_ID } from '../../src/utils/fuelPlan.js';

export function weeklyReview(items, week) {
  const unique = new Map();
  for (const r of items) {
    if (!r?.id || !['session','annotation'].includes(r.type) || weekOf(r.sessionAt ?? r.at)!==week) continue;
    const key=r.type+':'+r.id, prior=unique.get(key);
    if (!prior || (r.revision??0)>=(prior.revision??0)) unique.set(key,r);
  }
  const entries=[...unique.values()], sessions=entries.filter(r=>r.type==='session');
  const notes=entries.filter(r=>r.type==='annotation');
  const automaticIssues = {}, confirmedIssues = {}, reviews = new Map();
  function record(id, verdict, revision, issues) {
    if (!['confirmed','disputed'].includes(verdict)) return;
    if ((reviews.get(id)?.revision ?? -1) <= revision) reviews.set(id,{verdict,revision,issues});
  }
  for(const s of sessions) {
    for(const [key,n] of Object.entries(s.counts?.issues || {})) automaticIssues[key]=(automaticIssues[key]||0)+n;
    for(const r of s.counts?.reviewedReps || []) record(r.id,r.verdict,r.revision,r.issues);
  }
  for(const note of notes) {
    const keys = new Set((note.marks || []).flatMap(m => (m.issues || []).map(i=>i.key)));
    record(note.rep,note.feedback?.verdict,note.feedback?.updatedAt ?? note.revision ?? 0,[...keys]);
  }
  const verdicts = {confirmed:0, disputed:0};
  for(const r of reviews.values()) {
    verdicts[r.verdict]++;
    if (r.verdict === 'confirmed') for(const key of r.issues) confirmedIssues[key]=(confirmedIssues[key]||0)+1;
  }
  const torso = new Map();
  for (const s of sessions) for (const sample of s.counts?.rotationSamples || [])
    torso.set(sample.id,{id:sample.id,session:s.id,round:sample.round,at:s.at,sessionMode:s.mode,exerciseId:s.exerciseId,rotationSample:{usable:sample.usable}});
  const sessionById=new Map(sessions.map(s=>[s.id,s]));
  for (const item of notes) {
    const r = torso.get(item.rep) || {id:item.rep, session:item.session, round:item.round, at:item.at};
    r.marks = item.marks; r.title=item.title;
    r.exerciseId ??= item.exerciseId || sessionById.get(item.session)?.exerciseId;
    r.sessionMode ??= item.sessionMode || sessionById.get(item.session)?.mode;
    if (item.feedback) (r.notes ||= []).push(item.feedback);
    torso.set(r.id,r);
  }
  const decisions=weeklyRotationDecisions([...torso.values()].filter(r=>r.exerciseId !== FRIDAY_ID));
  const summarize=d=>({kind:d.kind,reason:d.reason,cause:d.cause,counts:d.counts,replay:d.source?.id,reference:d.reference});
  return {week, matNextWeek:summarize(decisions.mat),shadowNextWeek:{single:summarize(decisions.single),combo:summarize(decisions.combo)},
    sessions:sessions.map(s=>({
      title:s.title,date:new Date(s.at).toISOString(),mode:s.mode,completed:s.completed,effort:s.effort,guard:s.guard,counts:s.counts,
      ...(s.exerciseId === FRIDAY_ID && {friday:{week:s.programWeek, date:s.scheduledDate, dose:s.dose, complete:s.routineComplete,
        rounds:s.rounds, workSec:s.workSec, restSec:s.restSec, actualWorkSec:Math.round((s.activeMs || 0)/1000),
        visibleFrames:s.visibleFrames, observedFrames:s.observedFrames}}),
      ...(s.exerciseId === 'weekly-conditioning' && { conditioning: { week:s.programWeek, dose:s.dose, rounds:s.rounds,
        workSec:s.workSec, restSec:s.restSec, actualWorkSec:Math.round((s.activeMs || 0)/1000) } }),
      ...(s.exerciseId === 'weekly-mma-mat' && { mat:{week:s.programWeek, rounds:s.rounds,workSec:s.workSec,
        restSec:s.restSec, actualWorkSec:Math.round((s.activeMs || 0)/1000), firstRound:s.focus} }),
      ...(['weekly-shadow-single','weekly-shadow-combo'].includes(s.exerciseId) && {shadow:{lane:s.lane,week:s.programWeek,rounds:s.rounds,
        workSec:s.workSec,restSec:s.restSec,actualWorkSec:Math.round((s.activeMs || 0)/1000),reference:s.reference}}),
    })),
    repetitions:sessions.reduce((n,s)=>n+(s.counts?.reps||0),0), issues:confirmedIssues, automaticIssues, verdicts,
    annotations:notes.map(r=>({session:r.session,rep:r.rep,title:r.title,joints:r.joints,aspect:r.aspect,feedback:r.feedback,
      original:r.marks,explanation:r.explanation,windowStartsAt:r.from,frames:r.frames}))};
}

async function main() {
  const args=process.argv.slice(2), opt=k=>args.includes(k)?args[args.indexOf(k)+1]:null;
  const previous=new Date(); previous.setDate(previous.getDate()-7);
  const week=opt('--week') || weekOf(previous);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(week)) throw new Error('La settimana deve avere formato AAAA-MM-GG.');
  let items=[];
  if(opt('--file')){
    const data=JSON.parse(await readFile(opt('--file'),'utf8'));items=Array.isArray(data)?data:data.items;
  } else {
    const filename='solo-mma-'+week+'.json';
    const locations=[fileURLToPath(new URL('../../tests/fixtures/private/'+filename,import.meta.url)),
      join(homedir(),'Downloads',filename),join(homedir(),'Library/Mobile Documents/com~apple~CloudDocs/Downloads',filename)];
    let available=false;
    for(const file of locations) {
      try {
        const data=JSON.parse(await readFile(file,'utf8'));
        if(data.format==='solo-mma-review-v1' && Array.isArray(data.items)){items.push(...data.items);available=true;}
      } catch(e) { if(e.code!=='ENOENT')console.error('Export settimanale locale illeggibile.'); }
    }
    const url=process.env.KV_REST_API_URL, token=process.env.KV_REST_API_TOKEN;
    if(url && token){
      try {
        const res=await fetch(url,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
          body:JSON.stringify(['LRANGE','mma_review:'+EMANUELE_CHAT_ID,'0','-1'])});
        if(!res.ok)throw new Error('Registro non disponibile (HTTP '+res.status+')');
        const body=await res.json();
        if(!Array.isArray(body.result))throw new Error('Risposta del registro non valida.');
        items.push(...body.result.map(s=>JSON.parse(s)));available=true;
      } catch(e) {if(!available)throw e;console.error('Registro remoto indisponibile. Analisi dei soli export locali.');}
    } else if(available) console.error('Analisi dei soli export locali. Accesso remoto non configurato.');
    if(!available)throw new Error('Nessun export settimanale disponibile e nessun accesso al registro remoto. Usa Esporta settimana per la revisione.');
  }
  if(!Array.isArray(items))throw new Error('Formato del registro non valido.');
  console.log(JSON.stringify(weeklyReview(items,week),null,2));
}
if(process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)main().catch(e=>{console.error(e.message);process.exitCode=1;});
