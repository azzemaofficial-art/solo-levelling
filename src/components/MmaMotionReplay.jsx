import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pause, Play, SkipBack, SkipForward } from 'lucide-react';
import { rhythmClicker } from '../utils/sfx';
import { createReplayTiming, replayRhythm } from '../../lib/mmaReplayTiming';
import { chainNotes } from '../../lib/mmaChainReview';
import { pointStatus } from '../../lib/mmaFraming';
import { sampleKeys } from '../mma/skeleton';
import { MOVES, comboKeys } from '../data/mmaMoves';
import MmaCorrectionGuide from './MmaCorrectionGuide';
import MmaSkeletonLayer from './MmaSkeletonLayer';
import MmaAnimeFigure from './MmaAnimeFigure';
import Rig from './MmaLazyRig';

import { getFrames, replayPhotoBlob } from '../../lib/mmaReplay';
import { nearestFrame } from '../../lib/mmaReviewFocus';

function useReplayPhotos(review) {
  const [pictures,setPictures]=useState(null);
  useEffect(()=>{
    let alive=true;
    const urls=[];
    if (review) Promise.resolve(review).then(rep=>rep && getFrames(rep.id)).then(record=>{
      if (!alive || !record?.saved?.length) return;
      const photos=new Map();
      for (const f of record.saved) {
        const blob=replayPhotoBlob(f.photo);
        if (!blob) continue;
        const url=URL.createObjectURL(blob);
        urls.push(url); photos.set(f.t,url);
      }
      if (photos.size) setPictures({review,photos});
    }).catch(()=>{}); // In assenza della copia locale rimane lo scheletro.
    return ()=>{alive=false;urls.forEach(url=>URL.revokeObjectURL(url));};
  },[review]);
  return pictures && pictures.review===review ? pictures.photos : null;
}

// Un solo ritaglio per l'intera prova, per non simulare spostamenti di camera.
function bodyBox(frames,aspect,mirrored) {
  const h=Math.min(210,330/aspect), w=h*aspect;
  let left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity;
  for (const f of frames) for (const p of f.points || []) {
    if (pointStatus(p)!=='clear') continue;
    const x=170+(mirrored ? .5-p.x : p.x-.5)*w, y=110+(p.y-.5)*h;
    left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);
  }
  if (!(bottom-top>35)) return '0 0 340 220';
  const pad=(bottom-top)*.15;
  return [left-pad,top-pad,right-left+2*pad,bottom-top+2*pad].join(' ');
}

const edges=[[11,23],[12,24],[11,13],[13,15],[12,14],[14,16],[23,25],[24,26],[25,27],[26,28],
  [27,29],[28,30],[29,31],[30,32],[11,12],[23,24]];
function BodyLines({ frame, mirrored, aspect, reference=false, issue, focus=1 }) {
  // Conserva il rapporto originale fra x e y anche quando la ripresa è verticale.
  const h=Math.min(210,330/aspect), w=h*aspect;
  const xy=id=>{
    const p=frame?.points?.[id];
    return pointStatus(p)==='clear' ? [170+(mirrored ? .5-p.x : p.x-.5)*w,110+(p.y-.5)*h] : null;
  };
  const problem=issue && xy(issue.joint);
  const target=[[],[],[27,28,29,30,31,32],[23,24],[23,24],[11,12],[13,14,15,16]][focus];
  const hipA=xy(23),hipB=xy(24);
  const center=hipA && hipB && [(hipA[0]+hipB[0])/2,(hipA[1]+hipB[1])/2];
  const unit=Math.max(.33,Math.min(1,h*.0028));
  return <g opacity={reference ? .28 : 1} strokeLinecap="round">
    {reference ? edges.map(([a,b])=>{
      const p=xy(a), q=xy(b);
      return p && q && <line key={a+'-'+b} x1={p[0]} y1={p[1]} x2={q[0]} y2={q[1]}
        stroke="#e1f3fc" strokeWidth={unit*1.6} strokeDasharray="3 4"/>;
    }) : <g transform={`translate(${170-w/2} ${110-h/2})`}>
      <MmaSkeletonLayer points={frame?.points} width={w} height={h} mirrored={mirrored}/>
    </g>}
    {!reference && target.map(id=>{
      const p=xy(id);
      return p && <circle key={'focus'+id} cx={p[0]} cy={p[1]} r={unit*(id>=29?4.6:7)}
        stroke={id<13?'#ffde84':id===23||id===24?'#d398ff':'#8cfff3'} strokeWidth={unit*1.6} fill="none"/>;
    })}
    {focus===4 && center && <circle cx={center[0]} cy={center[1]} r={unit*4} fill="#d398ff"/>}
    {problem && <circle cx={problem[0]} cy={problem[1]} r={11*unit} stroke="#ff9179" strokeWidth={1.8*unit} fill="none"/>}
  </g>;
}

export default function MmaMotionReplay({ replay, combo, stance, mirrored, startIndex, pictures }) {
  const {frames,marks,moves,aspect}=replay;
  const keys=useMemo(()=>comboKeys(combo.moves,{lead:0,tail:0}),[combo]);
  const timing=useMemo(()=>createReplayTiming(frames,moves,keys),[frames,moves,keys]);
  const beats=useMemo(()=>replayRhythm(timing,frames,moves,replay.extras),[timing,frames,moves,replay.extras]);
  const [audible,setAudible]=useState(false);
  const [muted,setMuted]=useState(false);
  const click=useRef(null);
  const localPhotos=useReplayPhotos(replay.review);
  const photos=pictures || localPhotos;
  const [focus,setFocus]=useState(1);
  const [view,setView]=useState('Insieme');
  const [rig,setRig]=useState(true);
  const [failed,setFailed]=useState(false);
  const fallback=useCallback(()=>{setFailed(true);setRig(false);},[]);
  const box=useMemo(()=>bodyBox(frames,aspect,mirrored),[frames,aspect,mirrored]);
  const start=(frames[startIndex]?.t ?? frames[0]?.t ?? 0)-(frames[0]?.t??0);
  const [playing,setPlaying]=useState(()=>startIndex==null && !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
  const [speed,setSpeed]=useState(.3);
  const [overlay,setOverlay]=useState(false);
  const [time,setTime]=useState(start);
  const [picked,setPicked]=useState(replay.startMark);
  const elapsed=useRef(start);
  useEffect(()=>{
    if (!playing || !timing) return;
    let last, next, drawn=-Infinity;
    function tick(now) {
      next=requestAnimationFrame(tick);
      const previous=elapsed.current;
      elapsed.current=(previous+Math.min(100,now-(last??now))*speed)%(timing.duration+250);
      if (audible && !document.hidden) {
        const beat=beats.find(b=>b.ms>previous && b.ms<=elapsed.current);
        if(beat) click.current?.(beat.side);
      }
      last=now;
      // 30 ridisegni al secondo sono sufficienti per la guida al rallentatore.
      if (now-drawn>=32) { setTime(Math.min(timing.duration,elapsed.current)); drawn=now; }
    }
    next=requestAnimationFrame(tick);
    return ()=>cancelAnimationFrame(next);
  },[playing,timing,speed,audible,beats]);
  useEffect(()=>{
    const hide=()=>{if(document.hidden){setPlaying(false);setAudible(false);}};
    document.addEventListener('visibilitychange',hide);
    return ()=>document.removeEventListener('visibilitychange',hide);
  },[]);

  if (!timing) return <p>Non ci sono fotogrammi leggibili per questa ripetizione.</p>;
  const {index,demo,missing}=timing.at(time);
  const pose=sampleKeys(keys,demo);
  const selectedPeak=!playing && !missing && timing.peaks.find(p=>p.index===index);
  const notes=selectedPeak ? chainNotes(replay.chain?.[selectedPeak.i]) : [];
  const move=MOVES[combo.moves[pose.tag]];
  const h=Math.min(210,330/aspect), w=h*aspect;
  const photo=photos?.get(Math.round(frames[index].t-timing.first));
  // Più osservazioni possono riferirsi allo stesso picco. Conserva quella
  // scelta esplicitamente finché il replay rimane fermo in quel punto.
  const issue=!missing && (!playing && picked && Math.abs(frames[index].t-picked.t)<=180 ? picked :
    marks.filter(m=>Math.abs(frames[index].t-m.t)<=180)
      .sort((a,b)=>Math.abs(frames[index].t-a.t)-Math.abs(frames[index].t-b.t))[0]);
  function seek(i,mark) {
    setPicked(mark);
    setPlaying(false);
    elapsed.current=frames[i].t-timing.first;
    setTime(elapsed.current);
  }
  return <section className="mma-review-sync" aria-label="Confronto con la dimostrazione">
    <div className="mma-replay-actions mma-replay-views" role="group" aria-label="Confronto">
      {photos && ['Camera','Insieme','Scheletro'].map(name=><button key={name}
        aria-pressed={name===view} onClick={()=>{setView(name);if(name==='Camera')setOverlay(false);}}>{name}</button>)}
      {!failed && <button aria-pressed={rig} onClick={()=>{setFocus(1);setRig(v=>!v);}}>Guida 3D</button>}
    </div>
    <div className="mma-train-replay-grid">
      <div>
        <small>IL TUO MOVIMENTO · {Math.round(time)} ms</small>
        <svg className="mma-figure" viewBox={box} role="img" aria-label="Replay al rallentatore">
          {!missing && photo && view!=='Scheletro' && <image href={photo} x={170-w/2} y={110-h/2}
            width={w} height={h} transform={mirrored?'translate(340 0) scale(-1 1)':undefined}/>}
          {(!photo || view==='Scheletro') && <path d="M170 8V212 M8 110H332" fill="none" stroke="#334559" strokeDasharray="2 6"/>}
          {!missing && (!photo || view!=='Camera') && <>
            {overlay && <BodyLines frame={frames[0]} mirrored={mirrored} aspect={aspect} reference/>}
            <BodyLines frame={frames[index]} focus={rig?focus:1} mirrored={mirrored} aspect={aspect} issue={issue}/>
          </>}
        </svg>
        {(missing || (photos && view!=='Scheletro' && !photo)) &&
          <small>{missing?'Tratto non leggibile':'Immagine assente · solo scheletro'}</small>}
      </div>
      <div><small>DIMOSTRAZIONE</small>
        {rig ? <Suspense fallback={<p>Preparo il modello…</p>}>
          <Rig frame={pose} stance={stance} caption={move?.name || 'Guardia'} moveId={combo.moves[pose.tag]}
            label="Guida della combo" paused={!playing} onFallback={fallback}
            onFocusChange={i=>{setFocus(i);if(i>1 && view==='Camera')setView('Insieme');}}/>
        </Suspense> : <MmaAnimeFigure frame={pose} stance={stance} caption={move?.name || 'GUARDIA'} highlight={move?.limb} label="Dimostrazione della combo"/>}
      </div>
    </div>
    {notes.length>0 && <div className="mma-observed-chain"><strong>Nel tuo video · {MOVES[moves[selectedPeak.i].id].name}</strong>{notes.map(n=><p key={n}>{n}</p>)}</div>}
    {issue && <p className="mma-replay-tip">{issue.text}</p>}
    {issue?.key && <MmaCorrectionGuide stance={stance} key={marks.indexOf(issue)} issue={issue} moveId={issue.moveId} onInspect={()=>setPlaying(false)}/>}
    <div className="mma-replay-controls">
      <button aria-label="Fotogramma precedente" disabled={!index} onClick={()=>seek(index-1)}><SkipBack/></button>
      <button aria-label={playing?'Pausa replay':'Riproduci replay'} onClick={()=>{setPicked(null);setPlaying(v=>!v);}}>{playing?<Pause/>:<Play/>}</button>
      <button aria-label="Fotogramma successivo" disabled={index>=frames.length-1} onClick={()=>seek(index+1)}><SkipForward/></button>
      <input type="range" min="0" max={frames.length-1} value={index} aria-label="Fotogramma del replay" onChange={e=>seek(Number(e.target.value))}/>
    </div>
    <div className="mma-replay-actions">
      {[.3,.5,1].map(s=><button key={s} onClick={()=>setSpeed(s)} aria-pressed={speed===s}>{String(s).replace('.',',')}×</button>)}
      {marks.map((m,i)=><button type="button" key={i} aria-pressed={!playing && issue===m} onClick={()=>{setView('Insieme');seek(nearestFrame(frames,m.t),m);}}>
        {marks.length===1?'Vedi correzione':'Correzione '+(i+1)}</button>)}
      <button aria-pressed={overlay} onClick={()=>{if(view==='Camera')setView('Insieme');setOverlay(v=>!v);}}>Sovrapponi inizio</button>
    </div>
    {beats.length>0 && <div className="mma-rhythm">
      <button type="button" aria-pressed={audible} onClick={()=>{
        if(audible){setAudible(false);return;}
        click.current=rhythmClicker();
        if (!click.current) { setMuted(true);return; }
        setPicked(null);setMuted(false);setAudible(true);elapsed.current=Math.max(0,beats[0].ms-300);
        setTime(elapsed.current);setPlaying(true);
      }}>{audible?'Spegni i battiti':'Ascolta il tuo ritmo'}</button>
      <div>{beats.map(b=><React.Fragment key={b.i}>
        {b.gap!=null && <span>{(b.gap/1000).toFixed(2).replace('.',',')} s</span>}
        <b className={time>=b.ms && time<b.ms+100?'beat':''}>{MOVES[moves[b.i].id].num}</b>
      </React.Fragment>)}</div>
      <small>{muted?'Audio non disponibile. ':''}Intervalli stimati tra i picchi. I suoni seguono la velocità del replay.</small>
    </div>}
    {timing.peaks.length>0 && <div className="mma-replay-actions">{timing.peaks.map(p=>
      <button key={p.i} aria-pressed={!playing && p.index===index} onClick={()=>seek(p.index)}>
        {p.i+1} · {MOVES[moves[p.i].id].name}
      </button>)}</div>}
    <p>{timing.peaks.length?'Tocca un gesto per fermarti al picco rilevato. La guida si allinea ai picchi disponibili.':'Nessun picco sicuro. La guida segue solo la durata della ripetizione.'} I tratti mancanti restano vuoti.</p>
  </section>;
}
