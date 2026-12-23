import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft, Camera, Pause, Play, Volume2, VolumeX } from 'lucide-react';
import { advanceGuidedClock, durationLabel, initialGuidedClock } from '../../lib/weeklyConditioning.js';
import { packFrame } from '../../lib/mmaReplay.js';
import { torsoProjection } from '../../lib/mmaRotationReview.js';
import { fridayFootReading } from '../../lib/mmaFriday.js';
import { SYNC } from '../../lib/poseView.js';
import useRoundCapture from '../hooks/useRoundCapture';
import MmaRoundPanel from './MmaRoundPanel';
import MmaSessionReview from './MmaSessionReview';
import useMmaArchive from '../hooks/useMmaArchive';
import useMmaCamera from '../hooks/useMmaCamera';
import useScreenAwake from '../hooks/useScreenAwake';
import MmaCameraPreview from './MmaCameraPreview';
import MmaFrameReview from './MmaFrameReview';
import MmaPreparationVideo from './MmaPreparationVideo';
import MmaSourceFrame from './MmaSourceFrame';

const VIDEO_PAUSE = 'Il video si è fermato. Riparto da solo appena torna, oppure continua con il timer.';

export default function MmaMatStudio({ block, onClose, onFridayDone, onMark }) {
  const friday = Boolean(block.friday);
  const plan = block.friday || block.shadow || block.mat, archive = useMmaArchive();
  const [view,setView] = useState('setup'), [withCamera,setWithCamera] = useState(false);
  const [clock,setClock] = useState(initialGuidedClock), [pause,setPause] = useState('');
  const [review,setReview] = useState(null), [effort,setEffort] = useState(''), [busy,setBusy] = useState(false);
  const [visibility,setVisibility] = useState(''), [message,setMessage] = useState('');
  const [closing,setClosing]=useState(false);
  const [saveFailed,setSaveFailed] = useState(false);
  const [showSource,setShowSource] = useState(false);
  const [marked,setMarked] = useState(null);
  const [voice,setVoice] = useState(()=>{try{return localStorage.getItem('shadow_monarch_coach_voice')!=='0';}catch{return true;}});
  const runtime = useRef({ clock, last:null, captureFrom:0, frames:[], seen:0, hintAt:0, starting:false, samples:0, clear:0, torsoClear:0 });
  const root = useRef(null), rt = runtime.current;
  const step = plan.steps[clock.index];
  const isWork = () => rt.last != null && !rt.clock.ended && plan.steps[rt.clock.index].phase === 'work';
  const camera = useMmaCamera((points,t,aspect) => {
    if (performance.now()-t > SYNC.liveAfter) return;
    rt.seen = t;
    const frame = {t,points,aspect};
    const packed = packFrame(frame,t);
    const feet = friday ? fridayFootReading(packed) : null;
    const torso = torsoProjection(packed,aspect);
    if (isWork() && t>=rt.captureFrom) {
      if (feet) { rt.samples++; if (feet.clear) rt.clear++; if (torso.state === 'clear') rt.torsoClear++; }
      if (rt.frames.length && rt.frames.at(-1).aspect !== aspect) rt.frames = [];
      archive.roundSink.current?.(frame);
      rt.frames.push(frame);
      while (rt.frames[0].t < t-2000) rt.frames.shift();
    }
    if (t-rt.hintAt > 220) {
      rt.hintAt = t;
      setVisibility([torso.state === 'clear' ? 'Le due spalle e le due anche sono distinguibili.' : torso.text, feet?.text].filter(Boolean).join(' '));
    }
  }, {minInterval:friday ? 95 : 65, recordFrame:isWork, canSwap:()=>!isWork()});
  const captureRound = useRoundCapture(archive,camera,{
    round:view==='round' && !pause && withCamera && step.phase==='work' && !clock.ended ? step.round : null,
    elapsed:clock.stepMs,planned:step.sec*1000,mirrored:true,
  });
  useScreenAwake(view === 'round' && !pause && !clock.ended);
  useEffect(()=>{
    const el = document.activeElement, overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden'; root.current?.focus();
    return ()=>{document.body.style.overflow=overflow; window.speechSynthesis?.cancel(); el?.focus?.();};
  },[]);
  useEffect(()=>{
    if (!voice || pause || view!=='round' || clock.ended || !window.speechSynthesis) return;
    const line = new SpeechSynthesisUtterance((step.phase==='work' ? 'Round '+step.round+'. ' : '') + step.text);
    line.lang='it-IT'; window.speechSynthesis.speak(line);
    return ()=>window.speechSynthesis.cancel();
  },[voice,pause,view,step,clock.ended]);

  function capture(number, manual) {
    const frames = rt.frames.slice();
    if (!withCamera || !frames.length) return Promise.resolve(null);
    return archive.capture({ frames, round:number, bookmarked:manual, aspect:frames[0].aspect, mirrored:true, photoAt:camera.photoAt,
      title:plan.title+' · round '+number, explanation:manual ? 'Finestra fermata durante il round.' : 'Ultimi due secondi disponibili del round.' });
  }
  function advance(now, skip = false) {
    if (rt.last == null) return;
    const delta = now-rt.last;
    if (delta>2000) { rt.last=null; setPause(withCamera ? VIDEO_PAUSE : 'Il timer ha perso continuità. Riprendi quando sei pronto.'); return; }
    rt.last=now;
    const old = rt.clock, next = advanceGuidedClock(plan.steps,old,delta,skip);
    const previous = plan.steps[old.index];
    if (skip && !next.ended && plan.steps[next.index].phase === 'rest') {
      // Il recupero che appartiene al round saltato non deve partire.
      Object.assign(next, advanceGuidedClock(plan.steps,next,0,true));
    }
    if (old.index!==next.index || next.ended) {
      if (friday && previous.key) {
        const skipped = skip && old.stepMs + delta < previous.sec * 1000;
        if (skipped) rt.skipped = true;
        onMark?.(previous.key,skipped ? 'skipped' : 'timed');
      }
      // The first timer tick can overshoot the preparation by up to 200 ms.
      // Give a recorded interval its full time after the camera actually starts.
      if (withCamera && captureRound.enabled && !next.ended && plan.steps[next.index].phase==='work') {
        next.activeMs-=next.stepMs;
        next.stepMs=0;
      }
      if (previous.phase==='work') {
        if (captureRound.enabled) captureRound.finish();
        else void capture(previous.round,false);
      }
      rt.frames=[]; rt.seen=now; rt.captureFrom=now;
    }
    rt.clock=next; setClock(next);
    if (next.ended) {
      rt.last=null; camera.stop(); setView('report');
      archive.update({finished:true, completed:next.completed, activeMs:Math.round(next.activeMs), finishedAt:Date.now(),
        ...(friday && {routineComplete:!plan.manualPlan && !rt.skipped, visibleFrames:rt.clear, torsoVisibleFrames:rt.torsoClear, observedFrames:rt.samples})});
      if (friday && !plan.manualPlan && !rt.skipped) onFridayDone?.(plan);
    }
  }
  function suspend(text) {
    if (rt.last==null) return;
    advance(performance.now()); captureRound.finish(); rt.last=null;
    if (!rt.clock.ended) setPause(text);
  }
  useEffect(()=>{
    if (view!=='round' || pause || clock.ended) return;
    const timer=setInterval(()=>{
      if (document.hidden) { suspend('Allenamento in pausa mentre l’app è in secondo piano.'); return; }
      if (withCamera) {
        const video = camera.videoRef.current, now = performance.now();
        if (video && video.currentTime !== rt.videoTime) { rt.videoTime = video.currentTime; rt.videoAt = now; }
        else if (now - rt.videoAt > 4000) { suspend(VIDEO_PAUSE); return; }
      }
      advance(performance.now());
    },200);
    const hide=()=>{if(document.hidden)suspend('Allenamento in pausa mentre l’app è in secondo piano.');};
    const pageHide=()=>suspend('Allenamento in pausa mentre l’app è in secondo piano.');
    document.addEventListener('visibilitychange',hide); window.addEventListener('pagehide',pageHide);
    return ()=>{clearInterval(timer);document.removeEventListener('visibilitychange',hide);window.removeEventListener('pagehide',pageHide);};
  },[view,pause,clock.ended,withCamera]);
  // pausa causata dal video: quando l'immagine torna a muoversi per un secondo si riprende da soli
  useEffect(()=>{
    if (view!=='round' || pause!==VIDEO_PAUSE || !withCamera || review || showSource || busy) return;
    let last = camera.videoRef.current?.currentTime, moving = 0;
    const timer=setInterval(()=>{
      const time = camera.videoRef.current?.currentTime;
      moving = !document.hidden && time !== last ? moving+1 : 0;
      last = time;
      if (moving>=4) resume(true);
    },250);
    return ()=>clearInterval(timer);
  },[view,pause,withCamera,review,showSource,busy]);
  function openCamera() { setWithCamera(true); setVisibility(''); camera.start('user'); }
  function start(useCamera) {
    if (rt.starting) return;
    rt.starting=true;
    if (!useCamera) { camera.stop(); setWithCamera(false); }
    archive.begin((friday?'MMA del venerdì · ':'')+plan.title,useCamera?'camera':'guided',{exerciseId:block.exerciseId,weekKey:block.weekKey,programWeek:plan.week,
      rounds:plan.rounds,workSec:plan.sec,restSec:plan.rest,dose:plan.dose,focus:plan.cues[0],
      ...(block.shadow && {lane:plan.lane,reference:plan.reference || null}), ...(friday && {scheduledDate:plan.friday, routineSeconds:plan.totalSec, reference:plan.reference || null})});
    rt.last=performance.now(); rt.seen=rt.last; rt.videoAt=rt.last; rt.videoTime=camera.videoRef.current?.currentTime; rt.captureFrom=rt.last; rt.frames=[];
    setView('round');
  }
  async function manualReplay() {
    if (!isWork() || !rt.frames.length || busy) return;
    const round=plan.steps[rt.clock.index].round;
    const saved=capture(round,true);
    suspend('Replay in pausa.'); setBusy(true);
    const rep=await saved;
    if (rep) { setReview(rep); setMarked(rep); } else setMessage('Replay indisponibile per questo tratto.');
    setBusy(false);
  }
  function resume(useCamera) {
    if (!useCamera && withCamera) {
      setWithCamera(false); camera.stop(); void archive.update({continuedWithoutCamera:true});
    }
    rt.frames=[]; rt.last=performance.now(); rt.seen=rt.last; rt.videoAt=rt.last; rt.videoTime=camera.videoRef.current?.currentTime; rt.captureFrom=rt.last; setPause(''); setReview(null); setShowSource(false);
  }
  async function close(skipBlock = false) {
    if (busy) return;
    if (view==='setup') { onClose(); return; }
    suspend('In pausa.'); captureRound.finish(); setBusy(true); setClosing(true);
    // Il tasto di chiusura può arrivare prima di MediaRecorder.onstop.
    // Verifica il commit di video e fotogrammi prima di uscire.
    const replaysSaved=await archive.settle();
    const c=rt.clock;
    const saved=await archive.update({finished:true, completed:c.completed, activeMs:Math.round(c.activeMs),
      ...(friday && {routineComplete:c.ended && !plan.manualPlan && !rt.skipped, visibleFrames:rt.clear, torsoVisibleFrames:rt.torsoClear, observedFrames:rt.samples}),
      finishedAt:archive.session.current?.finishedAt ?? Date.now(), effort:effort===''?null:Number(effort)});
    setBusy(false); setClosing(false);
    if (saved && !replaysSaved) {
      setMessage('Seduta salvata. Un replay non è stato salvato sul telefono. Controlla lo spazio libero.');
      setSaveFailed(true);
      return;
    }
    if (saved) {
      if (skipBlock === true) block.onSkip?.();
      onClose();
    } else setSaveFailed(true);
  }
  function skipStep() {
    if (rt.clock.ended || rt.clock.index !== clock.index || busy) return;
    if (rt.last == null) rt.last = performance.now();
    advance(performance.now(),true);
    if (pause) rt.last=null;
  }
  const left=Math.max(0, Math.ceil(step.sec-clock.stepMs/1000));
  const cameraPane = withCamera && view!=='report';
  const original=plan.reference && <MmaSourceFrame reference={plan.reference}/>;
  function finishEarly() {
    if (!friday) { void close(); return; }
    suspend('Seduta interrotta.'); camera.stop(); setView('report');
  }
  function toggleVoice() {
    setVoice(!voice);
    try { localStorage.setItem('shadow_monarch_coach_voice',voice?'0':'1'); } catch { /* La scelta resta attiva per la seduta. */ }
  }
  return createPortal(<div className="mma-pro mma-mat-studio" role="dialog" aria-modal="true" aria-labelledby="mma-mat-title" ref={root} tabIndex={-1} onKeyDown={e=>{if(e.key==='Escape'){if(review)setReview(null);else void close();}}}>
    <div className="mma-pro-shell">
      <header className="mma-pro-header"><button className="mma-pro-icon" aria-label="Chiudi esercizio MMA" disabled={busy} onClick={close}><ArrowLeft size={18}/></button><div><small>MMA · SETTIMANA {plan.week}</small></div>
        <button className="mma-pro-icon" aria-label={voice?'Disattiva voce':'Attiva voce'} aria-pressed={voice} onClick={toggleVoice}>{voice?<Volume2 size={18}/>:<VolumeX size={18}/>}</button></header>
      <h1 id="mma-mat-title">{plan.title}</h1>
      {view==='setup' && <><p>{plan.remainingRounds ?? plan.rounds} round da {durationLabel(plan.sec)} · {durationLabel(plan.rest)} di recupero · {durationLabel(plan.totalSec)} {friday ? 'inclusi riscaldamento e defaticamento' : 'sul tappeto'}.</p>
        {plan.change && <p className="mma-mat-change">{plan.change}</p>}
        {original}
        {plan.setup && <p>{plan.setup}</p>}
        <ol className="mma-mat-cues">{plan.cues.map((cue,i)=><li key={i}>{cue}</li>)}</ol>
        {!withCamera && <MmaPreparationVideo lowerBody={!friday && [14,18].includes(plan.week)} videos={plan.videos}/>}
        <p>Appoggia il telefono e lascia visibili anche le punte e i talloni. Puoi segnare gli ultimi due secondi durante il lavoro.</p>
        {friday && <p className="mma-round-notice">Per un replay scegli la fotocamera e svolgi un round. Solo timer e spunte manuali non creano un video.</p>}
        <MmaRoundPanel capture={captureRound} setup/></>}
      {view!=='setup' && <MmaRoundPanel capture={captureRound}/>}
      {captureRound.enabled && (view==='report' || (view==='round' && (pause || step.phase!=='work'))) &&
        <MmaSessionReview sessionId={archive.session.current?.id} latest={archive.latest} onlyRounds onOpen={r=>{suspend('Replay in pausa.');setReview(r);}}/>}
      {cameraPane && <><div className="mma-pro-camera"><MmaCameraPreview camera={camera} mirrored onReconnect={openCamera}/><canvas ref={camera.canvasRef} style={{transform:'scaleX(-1)'}}/></div>
        <p role="status">{camera.error || (camera.fresh ? visibility || 'Cerco spalle e anche.' : camera.status==='permission' ? 'In attesa del permesso della fotocamera.' : camera.status==='loading' ? camera.loadingHint : 'In attesa di una lettura del movimento.')}</p>
        {camera.status==='error' && !camera.previewState && <button className="mma-pro-secondary" onClick={openCamera}>Riprova la fotocamera</button>}</>}
      {view==='setup' && <div className="mma-pro-controls">
        {!withCamera ? <button className="mma-pro-primary" onClick={openCamera}><Camera size={17}/> Prepara la fotocamera</button> :
          <button className="mma-pro-primary" disabled={!(camera.status==='ready' && camera.fresh) && !(camera.status==='error' && camera.videoRef.current?.srcObject)} onClick={()=>start(true)}><Play size={17}/> {camera.status==='error' ? 'Continua senza scheletro' : 'Inizia con la fotocamera'}</button>}
        <button className="mma-pro-secondary" onClick={()=>start(false)}>Inizia senza fotocamera</button>
      </div>}
      {view==='round' && <><div className="mma-pro-clock"><small>{pause?'IN PAUSA':step.phase==='prep'?'RISCALDAMENTO':step.phase==='cool'?'DEFATICAMENTO':step.phase==='review'?'CONFRONTO REPLAY':step.phase==='rest'?'RECUPERO':'ROUND '+step.round+'/'+plan.rounds}</small><strong>{Math.floor(left/60)}:{String(left%60).padStart(2,'0')}</strong></div>
        <h2>{step.text}</h2>{(step.phase==='review' || showSource) && original}{pause && <p role="status">{pause}</p>}
        <div className="mma-pro-controls">{pause ? <><button className="mma-pro-primary" disabled={busy} onClick={()=>resume(withCamera)}>Riprendi</button>
          {withCamera && <button className="mma-pro-secondary" onClick={()=>resume(false)}>Continua senza fotocamera</button>}</> :
          <button className="mma-pro-secondary" onClick={()=>suspend('Allenamento in pausa.')}><Pause size={16}/> Pausa</button>}
          {withCamera && step.phase==='work' && !pause && <button className="mma-pro-secondary" disabled={busy || !rt.frames.length} onClick={manualReplay}>Ferma gli ultimi 2 secondi</button>}
          {archive.latest && !archive.latest.recording && (pause || step.phase!=='work') && <button className="mma-pro-secondary" onClick={()=>{suspend('Replay in pausa.');setReview(step.phase==='review' && marked?.round===step.round ? marked : archive.latest);}}>Rivedi il momento</button>}
          {friday && <button className="mma-pro-secondary" disabled={busy} onClick={skipStep}>{step.phase==='rest'?'Salta recupero':'Salta e completa fase'}</button>}
          {!friday && block.onSkip && <button className="mma-pro-secondary" disabled={busy} onClick={()=>close(true)}>Salta e completa esercizio</button>}
          <button className="mma-pro-text" disabled={busy} onClick={finishEarly}>Salva e termina</button>
        </div></>}
      {view==='report' && <><h2>{friday && !clock.ended ? 'Seduta interrotta' : 'Riepilogo seduta'}</h2><p>{clock.completed}/{plan.rounds} round · {durationLabel(clock.activeMs/1000)} di lavoro.</p>
        {friday && archive.session.current?.mode==='guided' && <p>Solo timer · nessun replay registrato.</p>}
        {friday && (plan.manualPlan || rt.skipped) && <p>Le spunte restano nella lista di venerdì. Qui vedi solo i round e il tempo misurati in questa sessione.</p>}
        {friday && rt.samples > 0 && <p>Spalle e anche visibili in {rt.torsoClear} fotogrammi su {rt.samples}. Appoggi leggibili in {rt.clear} su {rt.samples}.</p>}
        {archive.latest && !archive.latest.recording && <button className="mma-pro-secondary" onClick={()=>setReview(archive.latest)}>Rivedi il momento</button>}
        <label>Sforzo percepito <select value={effort} onChange={e=>setEffort(e.target.value)}><option value="">Scegli da 0 a 10</option>{Array.from({length:11},(_,n)=><option key={n}>{n}</option>)}</select></label>
        <button className="mma-pro-primary" disabled={busy} onClick={close}>Salva e chiudi</button></>}
      {plan.reference && view==='round' && step.phase!=='review' && <button className="mma-pro-secondary" aria-pressed={showSource} onClick={()=>{
        if(!showSource)suspend('Confronto del fotogramma in pausa.');setShowSource(!showSource);
      }}>{showSource?'Nascondi il riferimento':'Rivedi il fotogramma segnalato'}</button>}
      {closing && <p role="status">Attendi il salvataggio della seduta e dei replay sul dispositivo…</p>}
      {saveFailed && <button type="button" className="mma-pro-secondary" onClick={onClose}>Esci con i dati già salvati</button>}
      {review && <MmaFrameReview key={review.id} rep={review} initialRotation onClose={()=>setReview(null)}/>}
      {(archive.error || message) && <p role="status">{archive.error || message}</p>}
    </div>
  </div>,document.body);
}
