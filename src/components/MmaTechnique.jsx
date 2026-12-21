import React, { useEffect, useState } from 'react';
import { Play, Pause } from 'lucide-react';
import { useSkeletonPlayer } from './MmaFigure';
import MmaDemo from './MmaDemo';
import { lessons, labels, lessonPose } from '../mma/lessons';
import { POSES, timelineDuration } from '../mma/skeleton';

const reducedMotion=()=>window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
export default function MmaTechnique({ kind='guard',steps,stance='orthodox',compact=false }) {
  const keys=lessons[kind] || lessons.guard;
  const names=labels[kind] || labels.guard;
  const [playing,setPlaying]=useState(()=>!reducedMotion());
  const [slow,setSlow]=useState(false);
  const [selected,select]=useState(null);
  const [position,setPosition]=useState({startAt:0,runId:0});
  useEffect(()=>{select(null);setPlaying(!reducedMotion());setPosition({startAt:0,runId:0});},[kind]);
  const animated=useSkeletonPlayer({keys,playing,bob:false,speed:slow && !compact ? .25 : .72,...position});
  const i=selected==null ? null : lessonPose(keys,selected);
  const frame=i==null ? animated : {pose:POSES[keys[i].pose],poseKey:keys[i].pose,fromKey:keys[i-1]?.pose,tag:selected};
  const phase=frame.tag ?? 0;
  const moveId=({kick:['bodyKick','bodyKick','bodyKick'],combo:['jab','cross',null],defense:['parry',null,'jab']})[kind]?.[phase] ?? kind;
  return <div className={'mma-technique'+(compact?' compact':'')}>
    <div className="mma-technique-label"><span>TUTORIAL · {stance==='southpaw'?'DESTRO':'SINISTRO'} AVANTI</span>
      <button onClick={()=>{
        if(i!=null) setPosition(p=>({startAt:timelineDuration(keys.slice(0,i))+keys[i].move,runId:p.runId+1}));
        select(null);setPlaying(v=>!v);
      }} aria-label={playing?'Ferma schema':'Anima schema'}>{playing?<Pause/>:<Play/>}{playing?'Ferma':'Riproduci'}</button>
    </div>
    {!compact && <div className="mma-technique-slow">
      <button type="button" aria-pressed={slow} onClick={()=>{
        setSlow(s=>!s);
        setPosition(p=>({startAt:i!=null?timelineDuration(keys.slice(0,i)):animated.timeMs||0,runId:p.runId+1}));
        select(null);setPlaying(true);
      }}>Rallentatore · ¼×</button>
      <input type="range" min="0" max={timelineDuration(keys)-1} aria-label="Scorri la tecnica"
        value={i!=null?timelineDuration(keys.slice(0,i))+keys[i].move:Math.floor(animated.timeMs||0)}
        onChange={e=>{const ms=Number(e.target.value); setPlaying(false);select(null);
          setPosition(p=>({startAt:ms,runId:p.runId+1}));}}/>
    </div>}
    <MmaDemo {...{frame,stance,compact,moveId}} paused={!playing} caption={names[phase]}
      label={'Tutorial '+kind+' · '+names[phase]}/>
    {!compact && <><div className="mma-technique-steps">{names.map((label,j)=>
      <button key={label} aria-pressed={phase===j} onClick={()=>{select(j);setPlaying(false);}}><b>0{j+1}</b>{label}</button>)}</div>
      <p className="mma-technique-instruction">{steps[phase]}</p></>}
  </div>;
}
