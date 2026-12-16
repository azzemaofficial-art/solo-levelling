import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Pause, Play, SkipBack, SkipForward } from 'lucide-react';
import { createReplayTiming } from '../../lib/mmaReplayTiming';
import { pointStatus } from '../../lib/mmaFraming';
import { sampleKeys } from '../mma/skeleton';
import { MOVES, comboKeys } from '../data/mmaMoves';
import MmaAnimeFigure from './MmaAnimeFigure';

const edges=[[11,23],[12,24],[11,13],[13,15],[12,14],[14,16],[23,25],[24,26],[25,27],[26,28],
  [27,29],[28,30],[29,31],[30,32],[11,12],[23,24]];
const color=(a,b)=>a===11 && b===12 ? '#ffd57a' : a===23 && b===24 ? '#d398ff' : b%2 ? '#6de2d3' : '#b8a4ff';

function BodyLines({ frame, mirrored, aspect, reference=false, issue }) {
  // Conserva il rapporto originale fra x e y anche quando la ripresa è verticale.
  const h=Math.min(210,330/aspect), w=h*aspect;
  const xy=id=>{
    const p=frame?.points?.[id];
    return pointStatus(p)==='clear' ? [170+(mirrored ? .5-p.x : p.x-.5)*w,110+(p.y-.5)*h] : null;
  };
  const problem=issue && xy(issue.joint);
  return <g opacity={reference ? .28 : 1} strokeLinecap="round">
    {edges.map(([a,b])=>{
      const p=xy(a), q=xy(b);
      if (!p || !q) return null;
      const axis=b===12 || (b===24 && a===23) || b>=31;
      return <line key={a+'-'+b} x1={p[0]} y1={p[1]} x2={q[0]} y2={q[1]}
        stroke={reference?'#e1f3fc':color(a,b)} strokeWidth={axis?3.5:2.4} strokeDasharray={reference?'3 4':undefined}/>;
    })}
    {[0,11,12,13,14,15,16,23,24,25,26,27,28,29,30,31,32].map(id=>{
      const p=xy(id);
      return p && <circle key={id} cx={p[0]} cy={p[1]} r={id===0?5.5:id>28?1.9:2.8} fill={id===15 || id===16?'#ffcd90':'#e9ffff'}/>;
    })}
    {problem && <circle cx={problem[0]} cy={problem[1]} r="10" stroke="#ff9179" strokeWidth="2" fill="none"/>}
  </g>;
}

export default function MmaMotionReplay({ replay, combo, stance, mirrored }) {
  const {frames,marks,moves,aspect}=replay;
  const keys=useMemo(()=>comboKeys(combo.moves,{lead:0,tail:0}),[combo]);
  const timing=useMemo(()=>createReplayTiming(frames,moves,keys),[frames,moves,keys]);
  const [playing,setPlaying]=useState(()=>!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
  const [speed,setSpeed]=useState(.3);
  const [overlay,setOverlay]=useState(false);
  const [time,setTime]=useState(0);
  const elapsed=useRef(0);
  useEffect(()=>{
    if (!playing || !timing) return;
    let last, next, drawn=-Infinity;
    function tick(now) {
      next=requestAnimationFrame(tick);
      elapsed.current=(elapsed.current+Math.min(100,now-(last??now))*speed)%(timing.duration+250);
      last=now;
      // 30 ridisegni al secondo sono sufficienti per la guida al rallentatore.
      if (now-drawn>=32) { setTime(Math.min(timing.duration,elapsed.current)); drawn=now; }
    }
    next=requestAnimationFrame(tick);
    return ()=>cancelAnimationFrame(next);
  },[playing,timing,speed]);

  if (!timing) return <p>Non ci sono fotogrammi leggibili per questa ripetizione.</p>;
  const {index,demo,missing}=timing.at(time);
  const pose=sampleKeys(keys,demo);
  const move=MOVES[combo.moves[pose.tag]];
  const issue=!missing && marks.find(m=>Math.abs(frames[index].t-m.t)<=180);
  function seek(i) {
    setPlaying(false);
    elapsed.current=frames[i].t-timing.first;
    setTime(elapsed.current);
  }
  return <section className="mma-review-sync" aria-label="Confronto con la dimostrazione">
    <div className="mma-train-replay-grid">
      <div>
        <small>IL TUO MOVIMENTO · {Math.round(time)} ms</small>
        <svg className="mma-figure" viewBox="0 0 340 220" role="img" aria-label="Replay al rallentatore">
          <path d="M170 8V212 M8 110H332" fill="none" stroke="#334559" strokeDasharray="2 6"/>
          {missing ? <text x="170" y="106" textAnchor="middle" fill="#ffd7a3" fontSize="13">Tratto non leggibile</text> : <>
            {overlay && <BodyLines frame={frames[0]} mirrored={mirrored} aspect={aspect} reference/>}
            <BodyLines frame={frames[index]} mirrored={mirrored} aspect={aspect} issue={issue}/>
          </>}
        </svg>
      </div>
      <div><small>DIMOSTRAZIONE</small>
        <MmaAnimeFigure frame={pose} stance={stance} caption={move?.name || 'GUARDIA'} highlight={move?.limb} label="Dimostrazione della combo"/>
      </div>
    </div>
    {issue && <p className="mma-replay-tip">{issue.text}</p>}
    <div className="mma-replay-controls">
      <button aria-label="Fotogramma precedente" disabled={!index} onClick={()=>seek(index-1)}><SkipBack/></button>
      <button aria-label={playing?'Pausa replay':'Riproduci replay'} onClick={()=>setPlaying(v=>!v)}>{playing?<Pause/>:<Play/>}</button>
      <button aria-label="Fotogramma successivo" disabled={index>=frames.length-1} onClick={()=>seek(index+1)}><SkipForward/></button>
      <input type="range" min="0" max={frames.length-1} value={index} aria-label="Fotogramma del replay" onChange={e=>seek(Number(e.target.value))}/>
    </div>
    <div className="mma-replay-actions">
      {[.3,.5,1].map(s=><button key={s} onClick={()=>setSpeed(s)} aria-pressed={speed===s}>{String(s).replace('.',',')}×</button>)}
      <button aria-pressed={overlay} onClick={()=>setOverlay(v=>!v)}>Sovrapponi inizio</button>
    </div>
    {timing.peaks.length>0 && <div className="mma-replay-actions">{timing.peaks.map(p=>
      <button key={p.i} aria-pressed={!playing && p.index===index} onClick={()=>seek(p.index)}>
        {p.i+1} · {MOVES[moves[p.i].id].name}
      </button>)}</div>}
    <p>{timing.peaks.length?'Tocca un gesto per fermarti al picco rilevato. La guida si allinea ai picchi disponibili.':'Nessun picco sicuro. La guida segue solo la durata della ripetizione.'} I tratti mancanti restano vuoti.</p>
  </section>;
}
