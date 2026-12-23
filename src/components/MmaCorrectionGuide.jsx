import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { MOVES } from '../data/mmaMoves';
import { explainIssue } from '../mma/corrections';
import { studyMove, phaseNames } from '../mma/focus';
import MmaFocus from './MmaFocus';
import '../styles/mma-corrections.css';

// Il replay storico salva il nome del colpo. Recupera la riga del Focus
// solo quando il nome identifica un movimento senza ambiguità.
function moveFor(label) {
  const ids=Object.keys(MOVES).filter(id=>MOVES[id].name===label);
  return ids.length===1 ? ids[0] : undefined;
}

const silent=()=>{};
function Example({id,tip,stance,onClose}) {
  const study=useMemo(()=>studyMove(id),[id]);
  const [playing,setPlaying]=useState(false);
  const [ready,setReady]=useState(false);
  const [failed,setFailed]=useState(false);
  const onReady=useCallback(()=>setReady(true),[]);
  const fallback=useCallback(()=>setFailed(true),[]);
  const ref=useRef(null);
  useEffect(()=>{
    const dialog=ref.current;
    const pause=()=>{ if (document.hidden) setPlaying(false); };
    document.addEventListener('visibilitychange',pause);
    if (!dialog.open) dialog.showModal();
    return ()=>document.removeEventListener('visibilitychange',pause);
  },[]);
  return createPortal(<dialog className="mma-fix-example" ref={ref} onClose={onClose}
    aria-label={'Esempio · '+MOVES[id].name}>
    <header><b>{tip.says}</b><button type="button" onClick={()=>ref.current.close()}>Chiudi esempio</button></header>
    <p>{tip.how}</p>
    <MmaFocus id={id} index={0} study={study} initialCorrection={tip}
      stance={stance} ready={ready} rigError={failed} playing={playing}
      onReady={onReady} onFallback={fallback} onSpeak={silent}
      onPlay={()=>setPlaying(true)} onPause={()=>setPlaying(false)}/>
  </dialog>,document.body);
}

export default function MmaCorrectionGuide({issue,moveId,label,stance,onInspect,onSeek}) {
  const [example,showExample]=useState(false);
  const id=moveId || moveFor(label);
  const tip=explainIssue(issue,id);
  if (!tip) return null;
  const title=MOVES[id]?.name || label;
  const canShow=MOVES[id] && typeof HTMLDialogElement!=='undefined' && HTMLDialogElement.prototype.showModal;
  return <details className="mma-correction-guide" onToggle={e=>{if(e.currentTarget.open)onInspect?.();}}>
    <summary>{title && <span>{title} · </span>}{tip.says}</summary>
    <div>
      {issue.measure && <small>{issue.measure}</small>}
      <p>{tip.what}</p>
      <p><strong>Riprova così</strong> {tip.how}</p>
      {onSeek && <button type="button" onClick={onSeek}>Rivedi il momento</button>}
      {canShow ? <button type="button" aria-haspopup="dialog" onClick={()=>{onInspect?.();showExample(true);}}>
        Guarda l’esempio · {phaseNames[tip.phase]}
      </button> : <small>{tip.where}</small>}
      {example && <Example id={id} tip={tip} stance={stance} onClose={()=>showExample(false)}/>}
    </div>
  </details>;
}
