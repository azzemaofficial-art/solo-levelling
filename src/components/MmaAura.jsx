import React,{useEffect,useMemo,useState} from 'react';
import {ChevronDown,CheckCircle2,CloudOff,RotateCcw} from 'lucide-react';
import {AURA_KEY,AURA_EVENT,auraRank,auraStats,readAura,repAura} from '../../lib/mmaAura.js';
import {TEMPLATE_KEY,recoveredLesson,saveTemplates} from '../../lib/mmaTemplates.js';
import {backupEvent,comboReceipt,privateBackupState} from '../utils/privateBackup.js';
import {progressRestoredEvent} from '../utils/progressRecovery.js';
import {readTrainingLog,TRAINING_LOG_EVENT} from '../utils/trainingLog.js';
import '../styles/mma-aura.css';

const stamp=day=>day.split('-').reverse().join('/');
const read=()=>{
  const rows=readAura(), diary=readTrainingLog().filter(r=>r.kind==='mma' && /^combo\b/i.test(r.title));
  return {rows,days:new Set([...rows.map(r=>r.day),...diary.map(r=>r.date)]).size};
};
const events=[progressRestoredEvent,AURA_EVENT,TRAINING_LOG_EVENT,'storage'];
function useLog(){
  const [book,setBook]=useState(read);
  useEffect(()=>{
    const update=()=>setBook(read());
    events.forEach(e=>window.addEventListener(e,update));
    return ()=>events.forEach(e=>window.removeEventListener(e,update));
  },[]);
  return book;
}
function BackupLine({failed,lesson=false}) {
  const [status,setStatus]=useState(null);
  useEffect(()=>{
    let seq=0;
    async function update(){
      const key=++seq;
      try{
        const cloud=privateBackupState();
        if(!cloud.paired){setStatus('unpaired');return;}
        const receipt=await comboReceipt({[AURA_KEY]:localStorage.getItem(AURA_KEY),[TEMPLATE_KEY]:localStorage.getItem(TEMPLATE_KEY)});
        const field=lesson?'templateHash':'auraHash';
        if(key===seq)setStatus(cloud.saved?.[field]===receipt[field]?'verified':'pending');
      }catch{if(key===seq)setStatus('pending');}
    }
    const names=[...events,backupEvent,'solo-backup-changed'];
    update();names.forEach(e=>window.addEventListener(e,update));
    return ()=>{seq++;names.forEach(e=>window.removeEventListener(e,update));};
  },[lesson]);
  const ok=!failed && status==='verified';
  const Icon=ok?CheckCircle2:CloudOff;
  return <div className={'aura-cloud'+(ok?' verified':'')} role="status"><Icon size={16} aria-hidden="true"/>
    {failed?'Salvataggio locale incompleto. Verifica lo spazio.':ok?(lesson?'Esempi confermati nel cloud':'Statistiche confermate nel cloud'):
      status==='unpaired'?'Solo sul dispositivo · Collega Cloud personale':'Sul dispositivo · Attendo conferma cloud'}</div>;
}

export function LessonRecovery({stance,onLoad}){
  const [lesson,setLesson]=useState(()=>recoveredLesson(stance));
  const [error,setError]=useState('');
  useEffect(()=>{
    const update=()=>setLesson(recoveredLesson(stance));
    window.addEventListener(progressRestoredEvent,update);
    return ()=>window.removeEventListener(progressRestoredEvent,update);
  },[stance]);
  if(!lesson)return null;
  const restore=()=>{
    try {
      if(localStorage.getItem(TEMPLATE_KEY)){
        setError('Ci sono già esempi sul telefono. Controlla la guardia prima di recuperarli.');return;
      }
      if(saveTemplates(lesson)){onLoad(lesson);return;}
    }catch{ /* Il profilo resta nel cloud. */ }
    setError('Spazio insufficiente per gli esempi. La copia rimane nel cloud.');
  };
  return <div className="aura-lesson">
    <button type="button" onClick={restore}><RotateCcw size={17}/> Recupera {lesson.items.length} {lesson.items.length===1?'esempio personale':'esempi personali'}</button>
    <div>{error || 'Lezione del '+stamp(lesson.at.slice(0,10))+' · '+lesson.items.filter(i=>i.move==='jab').length+' jab. Usali se la posizione del telefono è simile.'}</div>
  </div>;
}
export function ExampleStatus({failed}){return <BackupLine lesson failed={failed}/>;}

export function AuraPulse({row}){
  const n=repAura(row);
  return <div className="aura-pulse">
    <span>AURA</span><strong>{n==null?'—':n+' / 100'}</strong>
    <span>{row.disputed?'Esclusa dal calcolo':n==null?'Velocità non stimabile':'Grado '+auraRank(n)+' · velocità 2D'}</span>
  </div>;
}

function Crest({rank}){
  return <div className="aura-crest" aria-label={'Grado '+(rank||'in attesa')}>
    <svg viewBox="0 0 116 116" aria-hidden="true" fill="none">
      <path d="M58 2 103 30 103 82 58 112 13 82 13 30Z" stroke="currentColor" opacity=".38"/>
      <path d="m13 52 0-22 33-21M70 9l33 21v22M18 86l40 26 40-26" stroke="currentColor" strokeWidth="2"/>
      <path d="M58 15 93 37 93 77 58 100 23 77 23 37Z" stroke="currentColor" fill="#121037"/>
      <path d="M2 32 19 44 19 71 8 61 14 62ZM114 32 97 44 97 71 108 61 102 62ZM45 89 58 94 71 89 58 100Z" fill="currentColor"/>
      <path d="m38 24 20-12 20 12M31 80l27 17 27-17" stroke="currentColor" strokeWidth="2"/>
    </svg>
    <b>{rank||'—'}</b>
  </div>;
}

export default function MmaAura({series,failed=false}){
  const {rows,days}=useLog();
  const [selected,setSelected]=useState('');
  const dates=useMemo(()=>[...new Set(rows.map(r=>r.day))].sort().reverse(),[rows]);
  const focus=dates.includes(selected)?selected:'';
  const group=series || (focus ? rows.filter(r=>r.day===focus) : rows);
  const stats=auraStats(group);
  const list=group.slice(-10);
  return <section className="aura-panel" aria-label="Aura delle combo">
    <div className="aura-main">
      <Crest rank={stats.rank}/>
      <div className="aura-read">
        <div className="aura-tag">AURA MEDIA · {series?'SERIE':focus?'N. '+(dates.length-dates.indexOf(focus)):'STORICO'}</div>
        <div className="aura-num">{stats.mean??'—'}<span> / 100</span></div>
        <div className="aura-track" aria-hidden="true"><i style={{'--charge':(stats.mean||0)/100}}/></div>
      </div>
    </div>
    <div className="aura-row">
      <div><b>{series||focus?stats.series:days}</b>{series||focus?'Serie':'Giorni di combo'}</div>
      <div><b>{stats.measured}<span> / {stats.count}</span></b>Prove misurate</div>
      <div><b>{stats.peak??'—'}</b>Picco</div>
    </div>
    <div className="aura-caption">{stats.measured?'Indice di velocità 2D. La forza d’impatto richiede un sensore.':'Attendo un pugno leggibile. Le prove senza misura restano fuori dalla media.'}</div>
    {stats.measured>0 && stats.measured<3 && <div className="aura-caption">Media provvisoria · meno di 3 prove valide.</div>}
    {(!series && !rows.length && !failed) ? null : <BackupLine failed={failed}/>}
    <details className="aura-details">
      <summary>{series?'Dettagli della serie':'Allenamenti e misure'}<ChevronDown size={18}/></summary>
      {!series && dates.length>0 && <label>Allenamento
        <select value={focus} onChange={e=>setSelected(e.target.value)}>
          <option value="">Tutto lo storico</option>
          {dates.map((day,i)=><option key={day} value={day}>N. {dates.length-i} · {stamp(day)}</option>)}
        </select>
      </label>}
      {list.length>0 && <div className="aura-chart">
        <span>{list.length===group.length?'Aura per ripetizione':'Ultime '+list.length+' ripetizioni'}</span>
        <div>{list.map((r,i)=>{
          const n=repAura(r);
          return <div key={r.series+'-'+r.at} aria-label={'Prova '+(group.length-list.length+i+1)+', '+(n??'senza misura')}>
            <b>{n??'–'}</b><i style={{height:(n==null?2:Math.max(n*.56,3))+'px'}} className={n==null?'blank':''}/>
          </div>;
        })}</div>
      </div>}
      <dl>
        {!series && <><dt>Sessioni con la camera</dt><dd>{stats.sessions}</dd></>}
        <dt>Gesti riconosciuti</dt><dd>{stats.read} / {stats.expected}</dd>
        <dt>Jab riconosciuti</dt><dd>{stats.jabs?stats.jabOk+' / '+stats.jabs:'—'}</dd>
        <dt>Pugni con velocità valida</dt><dd>{stats.punches}</dd>
        <dt>Tempo medio al picco</dt><dd>{stats.time!=null?stats.time+' ms':'—'}</dd>
        <dt>Entrambi i piedi visibili</dt><dd>{stats.feet!=null?stats.feet+'%':'—'}</dd>
        <dt>Rotazioni del bacino stimate</dt><dd>{stats.turns||'—'}</dd>
      </dl>
      <div className="aura-caption">Confronto la velocità del polso con i riferimenti per ogni pugno. Faccio la media dei punti per ripetizione, poi la media delle prove valide. I trattini indicano dati mancanti o contestati. Confronta riprese dallo stesso angolo.</div>
      {!series && <div className="aura-caption">Conto una giornata per data nel diario combo o nel registro. Il menu numera le giornate con ripetizioni registrate. {group.some(r=>r.historical)&&'Per le vecchie prove la velocità entra solo se il replay conferma la lettura.'}</div>}
    </details>
  </section>;
}
