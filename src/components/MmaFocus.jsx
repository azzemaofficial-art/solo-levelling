import React, { Suspense, useEffect, useState } from 'react';
import { Pause, Play, RotateCcw } from 'lucide-react';
import MmaFigure, { useSkeletonPlayer } from './MmaFigure';
import MmaRigView from './MmaLazyRig';
import { MOVES } from '../data/mmaMoves';
import { phaseNames, studyPhase } from '../mma/focus';
import { moveChain } from '../mma/poseGuide';
import { correctionsFor } from '../mma/corrections';
import { sampleKeys } from '../mma/skeleton';

const joints={hand:'pugno',foot:'piede',knee:'ginocchio',elbow:'gomito',head:'testa',pelvis:'bacino'};
export default function MmaFocus({id,index,study,initialCorrection,stance,ready,rigError,onReady,onFallback,playing,onPlay,onPause,onSpeak}) {
  const [speed,setSpeed]=useState(.25);
  const [trail,setTrail]=useState(true);
  const [angle,setAngle]=useState(()=>initialCorrection ? 53 : -26);
  const [seek,setSeek]=useState(()=>initialCorrection ?
    {index,startAt:study.marks[initialCorrection.phase],runId:1} : null);
  // riga accesa scelta da una correzione, finché non si riparte
  const [pin,setPin]=useState(initialCorrection?.row??null);
  useEffect(()=>{ setPin(initialCorrection?.row??null); },[index,initialCorrection?.row]);
  useEffect(()=>{ if (playing) setPin(null); },[playing,index]);
  const running=playing && (ready||rigError);
  const animated=useSkeletonPlayer({keys:study.keys,speed,playing:running,bob:false,startAt:seek?.index===index?seek.startAt:0,runId:index+'-'+(seek?.runId||0)});
  const frame=animated.poseKey?animated:sampleKeys(study.keys,0);
  const time=Math.floor(frame.timeMs??0);
  const phase=studyPhase(study,time,stance);
  const move=MOVES[id];
  const label=move.name+' · '+phase.name;
  const scrub=(ms,play=false,row=null)=>{
    setPin(row);
    if (play) onPlay(); else onPause();
    setSeek(s=>({index,startAt:ms,runId:(s?.runId||0)+1}));
  };
  useEffect(()=>{
    if (running) onSpeak(move.name+'. '+studyPhase(study,study.stop,stance).cue);
  },[running,move,study,index,stance,onSpeak]);
  const drawing=<MmaFigure {...{frame,stance,label}} highlight={move.limb}/>;
  return <section className="mma-study-motion" aria-label="Studio al rallentatore">
    <div className="mma-study-motion-title">
      <strong>{move.name}</strong>
      <span>{stance==='southpaw'?'Destro':'Sinistro'} avanti</span>
    </div>
    {rigError?drawing:<Suspense fallback={drawing}>
      <MmaRigView compact {...{frame,stance,label,onReady,onFallback,study}} moveId={id}
        studyFocus={pin===3 && move.limb?.endsWith('Arm') ? 6 : pin===2 ? 5 : phase.focus} studyAngle={angle} showPath={trail} paused={!running}/>
    </Suspense>}
    {!rigError && <div className="mma-study-motion-view">
      <button type="button" aria-pressed={trail} onClick={()=>setTrail(v=>!v)}>Traccia · {joints[study.joint]}</button>
      <button type="button" onClick={()=>setAngle(a=>a===90?0:90)}>{angle===90?'Vista di lato':'Vista frontale'}</button>
    </div>}
    <div className="mma-study-motion-seek">
      <button type="button" onClick={playing?onPause:onPlay} aria-label={playing?'Pausa focus':'Riprendi focus'}>{playing?<Pause/>:<Play/>}</button>
      <input type="range" min="0" max={study.total-1} aria-label="Scorri il movimento" aria-valuetext={phase.name+' · '+Math.round(time/study.total*100)+'%'}
        value={time} onChange={e=>scrub(Number(e.target.value))}/>
      <button type="button" onClick={()=>scrub(0,true)} aria-label="Ripeti dall’inizio"><RotateCcw/></button>
      <button type="button" onClick={()=>setSpeed(s=>s===.25 ? .5 : .25)} aria-label="Cambia velocità del focus">{speed===.25?'¼×':'½×'}</button>
    </div>
    <div className="mma-study-motion-parts" role="group" aria-label="Ferma su una fase">
      {phaseNames.map((name,i)=><button type="button" key={name}
        aria-pressed={phase.index===i} onClick={()=>{scrub(study.marks[i]);onSpeak(studyPhase(study,study.marks[i],stance).cue);}}>{name}</button>)}
    </div>
    <dl className="mma-study-sheet" aria-label={'Tutto il corpo · '+phase.name}>
      {[['Piedi',phase.sheet.feet],['Anche',phase.sheet.hips],['Busto',phase.sheet.upper],['Colpo',phase.sheet.hand]].map(([part,text],i)=>
        <div key={part} className={i===(pin??phase.row)?'on':undefined}><dt>{part}</dt><dd>{text}</dd></div>)}
    </dl>
    {moveChain(id,stance).length>0 && <section className="mma-study-chain">
      <b>Ordine di partenza</b>
      <ol>{moveChain(id,stance).map(step=><li key={step}>{step}</li>)}</ol>
    </section>}
    {!initialCorrection && correctionsFor(id).length>0 && <details className="mma-study-fixes">
      <summary>Cosa vuol dire quando il coach ti corregge</summary>
      {correctionsFor(id).map(fix=><div key={fix.key}>
        <b>«{fix.says}»</b>
        <p>{fix.what}</p>
        <p><strong>Riprova così</strong> {fix.how}</p>
        <button type="button" onClick={e=>{scrub(study.marks[fix.phase],false,fix.row);onSpeak(fix.how);e.currentTarget.closest('.mma-study-motion')?.scrollIntoView({block:'start'});}}>{rigError?'Mostra nello schema':'Mostra nel 3D'} · {phaseNames[fix.phase]}</button>
      </div>)}
    </details>}
    <small>{rigError?'Schema 2D · ':''}Tocca una fase per fermarla.{!rigError && ' Trascina la figura per ruotarla.'}</small>
  </section>;
}
