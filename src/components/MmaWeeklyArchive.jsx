import React, { useEffect, useState } from 'react';
import { exportWeek, flushReviews, repetitions, reviewCounts, sessions, weekOf } from '../../lib/mmaReplay';
import { readMmaStore } from '../../lib/mmaCoachStorage';
import { FRIDAY_ID } from '../../lib/mmaFriday.js';
import { mmaLessons } from '../data/mmaPath';
import MmaReplayCompare from './MmaReplayCompare';
import MmaFrameReview from './MmaFrameReview';
import { ROTATION_CHOICES, rotationAnnotations } from '../../lib/mmaRotationReview.js';

const when = at => new Date(at).toLocaleString('it-IT',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'});
const issueNames={rotate:'Rotazione delle spalle',extend:'Distensione',elbow:'Allineamento del gomito',guard:'Mano libera',return:'Rientro',lean:'Inclinazione del busto'};
export default function MmaWeeklyArchive() {
  const [open,show]=useState(false), [list,setList]=useState([]), [week,setWeek]=useState(weekOf(Date.now()));
  const [choices,setChoices]=useState({}), [current,setCurrent]=useState(null), [rep,setRep]=useState(null), [error,setError]=useState('');
  const [revision,refresh]=useState(0);
  useEffect(()=>{
    const retry=()=>{flushReviews().catch(()=>{});}; retry(); window.addEventListener('online',retry);
    return ()=>window.removeEventListener('online',retry);
  },[]);
  useEffect(()=>{
    if(!open) return;
    let active=true;
    async function load(){
      const rows=await sessions();
      for(const h of readMmaStore().history || []) {
        if(!h?.id || h.archiveId || !Number.isFinite(Date.parse(h.date)))continue;
        rows.push({id:h.id,at:Date.parse(h.date),title:mmaLessons.find(l=>l.id===h.lessonId)?.title || h.lessonId,mode:h.mode,finished:true,effort:h.effort,legacy:true});
      }
      const sorted=rows.sort((a,b)=>b.at-a.at);
      const sets=await Promise.all(sorted.filter(s=>weekOf(s.at)===week).map(async s=>[s.id,s.legacy?[]:await repetitions(s.id)]));
      if(active){setList(sorted);setChoices(Object.fromEntries(sets));setError('');}
    }
    load().catch(()=>{if(active)setError('Archivio locale indisponibile.');});
    return ()=>{active=false;};
  },[open,week,revision]);
  const group=list.filter(s=>weekOf(s.at)===week), rows=Object.values(choices).flat();
  const counts=reviewCounts(rows), issues=Object.entries(counts.confirmedIssues).sort((a,b)=>b[1]-a[1]);
  const verify = rows.map(r=>({rep:r,rotation:rotationAnnotations(r).find(f=>['differs','unclear'].includes(f.rotation))}))
    .filter(({rep,rotation})=>rotation || (rep.feedback && rep.verdict!=='confirmed'));
  return <details className="mma-reference mma-week-archive" onToggle={e=>show(e.currentTarget.open)}>
    <summary>Archivio allenamenti e revisione settimanale</summary>
    {open && <>
      <label>Settimana dal <select value={week} onChange={e=>{setWeek(e.target.value);setCurrent(null);setRep(null);setChoices({});}}>
        {[...new Set([weekOf(Date.now()),week,...list.map(s=>weekOf(s.at))])].sort().reverse().map(w=><option key={w}>{w}</option>)}</select></label>
      <p>{group.length} allenamenti · {counts.reps} replay · {counts.corrections} ripetizioni con correzioni · {counts.annotated} con una tua nota</p>
      {rows.length>0 && <p>Letture delle ripetizioni · {counts.verdicts.confirmed} confermate · {counts.verdicts.disputed} contestate · {counts.verdicts.unreviewed} senza giudizio</p>}
      {counts.visibility.samples>0 && <p>Nei gesti con braccio identificato, su {counts.visibility.samples} osservazioni: spalla visibile {counts.visibility.shoulder}, gomito {counts.visibility.elbow}, polso {counts.visibility.wrist}.</p>}
      {issues.length>0 && <p>Correzioni nelle letture confermate · {issues.slice(0,3).map(([key,n])=>(issueNames[key] || key)+' ('+n+')').join(' · ')}</p>}
      {group.length>0 && <button onClick={async()=>{
        try {
          const data=await exportWeek(group), url=URL.createObjectURL(new Blob([JSON.stringify(data)],{type:'application/json'}));
          const a=document.createElement('a');a.href=url;a.download='solo-mma-'+week+'.json';a.click();
          setTimeout(()=>URL.revokeObjectURL(url),30000);
        } catch {setError('Esportazione non riuscita. Riprova.');}
      }}>Esporta settimana per la revisione · senza immagini</button>}
      {verify.length>0 && <details><summary>Ripetizioni da verificare</summary>{verify.map(({rep:r,rotation})=><button key={r.id} onClick={()=>{setRep({...r,archiveFocus:rotation});setCurrent(r.session);}}>{r.title} · {rotation ? 'Rotazione · '+ROTATION_CHOICES[rotation.rotation] : r.feedback.joint+' · '+(r.feedback.note || 'Punto indicato')}</button>)}</details>}
      {group.map(s=><div key={s.id}><button onClick={()=>{setCurrent(current===s.id?null:s.id);setRep(null);}}>{when(s.at)} · {s.title}</button>
        {s.id===current && <div><p>{!s.finished ? 'Seduta avviata' : (s.exerciseId === FRIDAY_ID && !s.routineComplete) || (['weekly-conditioning','weekly-mma-mat','weekly-shadow-single','weekly-shadow-combo'].includes(s.exerciseId) && s.completed < s.rounds) ? 'Blocco parziale' : 'Seduta conclusa'}{s.effort!=null?' · Sforzo '+s.effort+'/10':''} · {(choices[s.id]||[]).length} replay</p>
          {s.exerciseId === FRIDAY_ID && <p>Venerdì · settimana {s.programWeek} · {s.completed || 0}/{s.rounds} round · {Math.round((s.activeMs || 0)/1000)} s di lavoro{Boolean(s.observedFrames) && ' · appoggi leggibili in '+s.visibleFrames+'/'+s.observedFrames+' fotogrammi'}.</p>}
          {s.exerciseId === 'weekly-conditioning' && <p>Settimana {s.programWeek} · {s.dose === 'light' ? 'leggera' : 'in programma'} · {s.completed || 0}/{s.rounds} intervalli · {Math.round((s.activeMs || 0) / 1000)} s di lavoro effettivo.</p>}
          {s.exerciseId === 'weekly-mma-mat' && <p>Settimana {s.programWeek} · {s.completed || 0}/{s.rounds} round sul tappeto · {Math.round((s.activeMs || 0)/1000)} s di lavoro. Primo round · {s.focus}</p>}
          {['weekly-shadow-single','weekly-shadow-combo'].includes(s.exerciseId) && <p>Settimana {s.programWeek} · {s.completed || 0}/{s.rounds} round da {s.workSec} s · {Math.round((s.activeMs || 0)/1000)} s di lavoro effettivo.{s.reference && ' Riferimento del primo recupero · fotogramma '+(s.reference.frame+1)+' a '+s.reference.timeMs+' ms.'}</p>}
          {(choices[s.id]||[]).slice().sort((a,b)=>a.first-b.first).map((r,i)=><button key={r.id} onClick={()=>setRep(r)}>Rivedi {i+1} · {r.title}{r.bookmarked && ' · Segnalibro'}</button>)}</div>}</div>)}
      {rep && <MmaFrameReview key={rep.id} rep={rep} initialFeedback={rep.archiveFocus} initialRotation={group.find(s=>s.id===rep.session)?.exerciseId==='weekly-mma-mat' || Boolean(rep.rotationReview || rep.archiveFocus)} onClose={()=>{setRep(null);refresh(n=>n+1);}}/>}
      {rep && rep.exerciseId !== FRIDAY_ID && <MmaReplayCompare key={'compare-'+rep.id} rep={rep} sessions={list}/>}
      {error && <p role="alert">{error}</p>}
    </>}
  </details>;
}
