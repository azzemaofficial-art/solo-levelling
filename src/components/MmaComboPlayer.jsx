import React, { Suspense, lazy, useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft, Camera, Check, Pause, Play, SkipBack, SkipForward, Volume2, VolumeX } from 'lucide-react';
import MmaFigure, { useSkeletonPlayer } from './MmaFigure';
import { studyMove } from '../mma/focus';
import MmaFocus from './MmaFocus';
import MmaAnimeFigure from './MmaAnimeFigure';
import MmaRigView from './MmaLazyRig';
import MmaPreparationVideo from './MmaPreparationVideo';
import { comboVideos } from '../data/mmaComboVideos';
import { moveChain, poseGuide } from '../mma/poseGuide';
import { POSES } from '../mma/skeleton';
import AnimeScene from './AnimeScene';
import { MOVES, comboKeys } from '../data/mmaMoves';
import { LEVELS } from '../data/mmaCombos';
import { localDateKey, logWorkout, readTrainingLog, unlogWorkout } from '../utils/trainingLog';
import { backupEvent, privateBackupState, syncPrivateBackup } from '../utils/privateBackup.js';
import { comboSummary } from '../utils/replayBackup.js';

function ComboBackup() {
  const [cloud,setCloud]=useState(privateBackupState);
  useEffect(()=>{
    const update=()=>setCloud(privateBackupState());
    window.addEventListener(backupEvent,update);
    return ()=>window.removeEventListener(backupEvent,update);
  },[]);
  const c=cloud.combo;
  if (!cloud.paired || !c || (c.complete && new Date(c.at).toDateString()!==new Date().toDateString())) return null;
  const waiting=cloud.phase==='pending' && !c.complete;
  return <div className="mma-combo-backup" role="status">
    <strong>Cloud · {c.date} · {c.complete ? 'Combo salvate' : waiting ? 'Copia in attesa' : 'Lascia aperta l’app'}</strong>
    <span>{comboSummary(c)}</span>
    {!c.complete && <progress aria-label="File delle combo nel cloud" value={c.films+c.frames} max={c.videos+c.total}/>}
    {waiting && <button type="button" onClick={()=>void syncPrivateBackup({force:true})}>Riprova</button>}
  </div>;
}

// Coach con camera: caricato solo quando serve (MediaPipe e giudice)
const MmaComboTrainer = lazy(() => import('./MmaComboTrainer'));

const ORDINAL = ['Primo', 'Secondo', 'Terzo', 'Quarto', 'Quinto', 'Sesto'];
const SPEEDS = [[0.35, 'Lento'], [0.6, 'Medio'], [1, 'Reale']];

// Voce del coach: calma, italiana, una frase alla volta.
function coachSay(text, enabled) {
  if (!enabled || typeof window === 'undefined' || !window.speechSynthesis) return;
  try {
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'it-IT'; u.rate = 0.95; u.pitch = 1;
    const voice = window.speechSynthesis.getVoices().find((v) => /^it/i.test(v.lang));
    if (voice) u.voice = voice;
    window.speechSynthesis.speak(u);
  } catch { /* voce non disponibile */ }
}

// "Impara con calma": ogni colpo da solo al rallentatore (2 volte, spiegato),
// poi la combo intera lenta, poi a velocità reale.
function lessonScript(combo,stance) {
  const steps = combo.moves.map((id, index) => ({
    focus: index,
    keys: comboKeys([id], { lead: 400, tail: 500 }).map((key) => ({ ...key, tag: key.tag === 0 ? index : key.tag })),
    speed: 0.4, repeat: 2,
    say: (() => {
      const keys=MOVES[id].keys;
      const peak=keys.find(k=>k.curve==='out') || keys.find(k=>['slip','roll','check','clinch','levelChange'].includes(k.pose)) || keys[0];
      const guide=poseGuide({poseKey:peak.pose},stance);
      return [ORDINAL[index] || 'Poi', MOVES[id].name].join('. ')+'. '+guide.feet+' '+guide.hips+' '+guide.hand;
    })(),
  }));
  const all = comboKeys(combo.moves);
  return [
    ...steps,
    { focus: null, keys: all, speed: 0.5, repeat: 2, say: 'Adesso tutta la combinazione, piano. Richiama la mano mentre prepari il gesto successivo.' },
    { focus: null, keys: all, speed: 1, repeat: 3, say: 'A velocità reale. Respira a ogni colpo, mento basso.' },
  ];
}

// Solo la figura si ridisegna a ogni fotogramma; alla schermata arrivano posa,
// colpo e passo quando cambiano (prima si ridisegnava tutta 60 volte al secondo).
function PlayedFigure({ Figure, player, still, onStep, ...rest }) {
  const animated = useSkeletonPlayer(player);
  const { poseKey, fromKey, tag, keyIndex } = animated;
  useEffect(() => { onStep({ poseKey, fromKey, tag, keyIndex }); }, [poseKey, fromKey, tag, keyIndex, onStep]);
  return <Figure frame={still || animated} {...rest} />;
}

export default function MmaComboPlayer({ phone, combo, learned, onLearned, onClose }) {
  useEffect(()=>{window.dispatchEvent(new Event('solo-mma-stop-videos'));},[]);
  const loopKeys = useMemo(() => comboKeys(combo.moves), [combo]);
  const [showVideos, setShowVideos] = useState(false);
  const [view, setView] = useState('3D');
  const [rigReady, setRigReady] = useState(false);
  const onRigReady = useCallback(() => setRigReady(true), []);
  const [rigError, setRigError] = useState(false);
  const fallback = useCallback(() => { setRigError(true); setView('Anime'); }, []);
  const [poseIndex, setPoseIndex] = useState(0);
  const [mode, setMode] = useState(() => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'poses' : 'learn');
  const manual = mode === 'poses';
  const focus = mode === 'focus';
  const [focusIndex,setFocusIndex] = useState(0);
  const Figure = view === '3D' ? MmaRigView : view === 'Schema' ? MmaFigure : MmaAnimeFigure;
  const [training, setTraining] = useState(false);
  useEffect(()=>{
    const suspend=()=>{
      if (!document.hidden || training) return;
      setPlaying(false); setShowVideos(false); window.speechSynthesis?.cancel();
    };
    document.addEventListener('visibilitychange',suspend);
    return ()=>document.removeEventListener('visibilitychange',suspend);
  },[training]);
  const [iteration,setIteration]=useState(0);
  const [segment, setSegment] = useState(0);
  const [finished, setFinished] = useState(false);
  const [playing, setPlaying] = useState(!manual);
  const [loopSpeed, setLoopSpeed] = useState(0.6);
  const [voice, setVoice] = useState(() => { try { return localStorage.getItem('shadow_monarch_coach_voice') !== '0'; } catch { return true; } });
  const [stance, setStance] = useState(() => { try { return localStorage.getItem('shadow_monarch_mma_stance') || 'orthodox'; } catch { return 'orthodox'; } });
  const speakFocus=useCallback(text=>coachSay(text,voice),[voice]);
  const script = useMemo(() => lessonScript(combo,stance), [combo,stance]);
  const videos = useMemo(() => comboVideos(combo, stance), [combo, stance]);

  useEffect(() => { try { localStorage.setItem('shadow_monarch_coach_voice', voice ? '1' : '0'); } catch { /* storage */ } if (!voice) window.speechSynthesis?.cancel(); }, [voice]);
  useEffect(() => { try { localStorage.setItem('shadow_monarch_mma_stance', stance); } catch { /* storage */ } }, [stance]);
  useEffect(() => () => window.speechSynthesis?.cancel(), []);
  useEffect(() => {
    const onKey = (event) => { if (!training && event.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose,training]);

  const logEntry = { date: localDateKey(), kind: 'mma', title: `Combo ${combo.name}` };
  const [doneToday, setDoneToday] = useState(() => readTrainingLog().some((e) => e.date === logEntry.date && e.title === logEntry.title));
  const toggleDone = () => {
    if (doneToday) unlogWorkout(logEntry); else logWorkout({ ...logEntry, minutes: 10 });
    setDoneToday(!doneToday);
  };
  const current = mode === 'learn' ? script[Math.min(segment, script.length - 1)] : null;
  // La lezione e la voce condividono il via. Su rete lenta il modello può
  // arrivare anche dopo la durata del primo colpo.
  const running = !training && !focus && playing && !finished && (view !== '3D' || rigReady);
  useEffect(() => {
    if (mode !== 'learn' || !running) return;
    coachSay(current.say, voice);
  }, [mode, current, running, voice, iteration]);

  const [step, setStep] = useState({ tag: null });
  const player = {
    bob: false,
    keys: mode === 'learn' ? current.keys : loopKeys,
    speed: mode === 'learn' ? current.speed : loopSpeed,
    playing: running,
    repeat: mode === 'learn' ? current.repeat : Infinity,
    runId: `${mode}-${segment}-${iteration}-${finished}`,
    onEnd: () => {
      if (segment + 1 < script.length) setSegment(segment + 1);
      else { setFinished(true); coachSay('Fatto. Ora provala tu: dieci ripetizioni lente, poi cambia guardia e ripeti.', voice); }
    },
  };

  const selected = loopKeys[poseIndex];
  const frame = manual ? { pose: POSES[selected.pose], poseKey:selected.pose, fromKey:loopKeys[poseIndex-1]?.pose, tag:selected.tag } : step;
  const guide=poseGuide(frame,stance);
  const activeIndex = focus ? focusIndex : mode === 'learn' && current.focus != null ? current.focus : (frame.tag >= 0 && frame.tag < combo.moves.length ? frame.tag : null);
  const activeMove = activeIndex != null ? MOVES[combo.moves[activeIndex]] : null;
  const focusMove=useMemo(()=>focus?studyMove(combo.moves[focusIndex]):null,[focus,combo,focusIndex]);
  const videoIndex=focus?Math.max(0,videos.findIndex(v=>v.moves.includes(combo.moves[activeIndex]))):0;
  const phaseText = manual ? `Posa ${poseIndex + 1} di ${loopKeys.length}` : finished ? 'Lezione completata'
    : mode === 'learn' ? (current.focus != null ? `Colpo ${current.focus + 1} di ${combo.moves.length} · al rallentatore` : current.speed < 1 ? 'Combinazione intera · lenta' : 'Combinazione intera · velocità reale')
      : `Ripeti · ${SPEEDS.find(([s]) => s === loopSpeed)?.[1] || ''}`;

  const pause = () => { setPlaying(false); window.speechSynthesis?.cancel(); };
  const inspectPose = () => {
    if (manual) return;
    if (focus) {
      const pose=focusMove.keys[focusMove.peak].pose;
      const key=loopKeys.findIndex(k=>k.tag===focusIndex && k.pose===pose);
      return openPose(key<0?loopKeys.findIndex(k=>k.tag===focusIndex):key);
    }
    if (current?.focus==null) return openPose(step.keyIndex ?? 0);
    const choices=loopKeys.flatMap((k,i)=>k.tag===activeIndex?[i]:[]);
    if (choices.length) openPose(choices[Math.min(choices.length-1,Math.max(0,(step.keyIndex??1)-1))]);
  };
  const openPose = (index) => {
    pause(); setShowVideos(false); setFinished(false); setMode('poses'); setPoseIndex(index);
  };
  const goTo = (index) => { setIteration(n=>n+1); setShowVideos(false); setMode('learn'); setFinished(false); setSegment(index); setPlaying(true); };
  const restart = () => goTo(0);
  const study = index => {
    window.speechSynthesis?.cancel();
    setFocusIndex(index); setShowVideos(false); setMode('focus'); setFinished(false);
    if (!rigError) setView('3D');
    setPlaying(!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
  };
  const steps=<div className="mma-combo-steps">
    {combo.moves.map((id,index)=><button key={index} type="button" className={activeIndex===index?'active':''}
      aria-pressed={activeIndex===index} aria-label={`Colpo ${index+1} di ${combo.moves.length} · ${MOVES[id].name}`}
      onClick={()=>focus ? study(index) : manual ? openPose(loopKeys.findIndex(k=>k.tag===index)) : goTo(index)}>
      <b>{MOVES[id].num}</b><span>{MOVES[id].name}</span>
    </button>)}
  </div>;

  // Portal sul body: la sezione che lo contiene ha un'animazione di ingresso e su Safari
  // un elemento animato "cattura" i figli position:fixed (il player restava dentro la pagina).
  return createPortal(<div className="mma-combo" role="dialog" aria-modal="true" aria-label={`Combo ${combo.name}`}>
    {!training && <ComboBackup/>}
    <header className="mma-combo-head">
      <button className="mma-combo-icon" onClick={onClose} aria-label="Torna alle combo"><ArrowLeft size={20} /></button>
      <div><small>COMBO · {LEVELS[combo.level].toUpperCase()}</small><h2>{combo.name}</h2></div>
      <button className="mma-combo-icon" onClick={() => setVoice((v) => !v)} aria-pressed={voice} aria-label={voice ? 'Spegni la voce del coach' : 'Accendi la voce del coach'}>{voice ? <Volume2 size={19} /> : <VolumeX size={19} />}</button>
    </header>

    <div className="mma-combo-modes" role="tablist">
      <button role="tab" aria-selected={mode === 'learn'} className={mode === 'learn' ? 'active' : ''} onClick={restart}>Tutorial</button>
      <button role="tab" aria-selected={focus} className={focus ? 'active' : ''} onClick={()=>study(activeIndex??0)}>Focus 3D</button>
      <button role="tab" aria-selected={mode === 'loop'} className={mode === 'loop' ? 'active' : ''} onClick={() => { setShowVideos(false); setIteration(n=>n+1); setMode('loop'); setFinished(false); setPlaying(true); window.speechSynthesis?.cancel(); }}>Ripeti</button>
      <button role="tab" aria-selected={manual} className={manual ? 'active' : ''} onClick={inspectPose}>Pose</button>
    </div>

    {/* Nel Focus la scheda è lunga. Mantieni i colpi accanto alla figura. */}
    {focus && steps}
    {focus ? !training && <MmaFocus index={focusIndex} study={focusMove} id={combo.moves[focusIndex]} {...{stance,rigError,playing}}
      ready={rigReady} onReady={onRigReady} onFallback={fallback} onSpeak={speakFocus} onPause={pause}
      onPlay={()=>{setShowVideos(false);setPlaying(true);}}/> :
    <div className="mma-combo-stage">
      {view!=='3D' && !manual && playing && !training && <AnimeScene bg scene={finished ? 'alba' : (mode === 'learn' ? current.speed : loopSpeed) >= 1 ? 'velocita' : 'ciliegi'} />}
      <div className="mma-view-tabs" role="group" aria-label="Stile dimostrazione">
        {['Anime','3D','Schema'].map(name => <button key={name} disabled={rigError && name === '3D'} aria-pressed={name === view} onClick={() => setView(name)}>{name}</button>)}
      </div>
      {rigError && <p className="mma-coverage limited">Vista 3D non disponibile su questo dispositivo.</p>}
      {!training && <Suspense fallback={<div className="mma-model-loading">Preparo la vista 3D…</div>}>
      <PlayedFigure Figure={Figure} player={player} still={manual ? frame : null} onStep={setStep} onReady={onRigReady} onFallback={fallback} moveId={combo.moves[activeIndex]} paused={manual || !running} stance={stance} highlight={activeMove?.limb} caption={activeMove ? `${activeIndex + 1}/${combo.moves.length} · ${activeMove.name.toUpperCase()}` : 'GUARDIA'} label={`${combo.name}: ${activeMove?.name || 'guardia'}`} />
      </Suspense>}
      {view!=='3D' && <div className="mma-chain-guide"><b>Piedi</b><span>{guide.feet}</span><b>Anche</b><span>{guide.hips}</span><b>Busto</b><span>{guide.upper}</span><b>Colpo</b><span>{guide.hand}</span></div>}
      <div className="mma-combo-phase">{phaseText} · {stance==='southpaw'?'Destro':'Sinistro'} avanti</div>
      {manual && <div className="mma-pose-scrub">
        <button aria-label="Posa precedente" disabled={!poseIndex} onClick={() => setPoseIndex(i => i-1)}><SkipBack size={18}/></button>
        <input aria-label="Posa" type="range" min="0" max={loopKeys.length-1} value={poseIndex} aria-valuetext={phaseText+' · '+guide.name} onChange={e => setPoseIndex(Number(e.target.value))}/>
        <button aria-label="Posa successiva" disabled={poseIndex === loopKeys.length-1} onClick={() => setPoseIndex(i => i+1)}><SkipForward size={18}/></button>
      </div>}
    </div>}

    {manual && activeIndex!=null && <button className="mma-pose-replay" onClick={()=>goTo(activeIndex)}><Play size={16}/>Rivedi {MOVES[combo.moves[activeIndex]].name.toLowerCase()} al rallentatore</button>}
    {!focus && steps}

    {!focus && <section className="mma-combo-coach" aria-live="polite">
      {finished ? <><small>IL COACH</small><p>Fatto. Ora provala tu: <b>10 ripetizioni lente</b>, poi cambia guardia e ripeti. Quando esce pulita, passa a “Ripeti” a velocità reale.</p></>
        : activeMove ? <><small>IL COACH · {activeMove.num} {activeMove.name.toUpperCase()}</small><p>{activeMove.cue}</p>{moveChain(combo.moves[activeIndex],stance).length>0 && <ol className="mma-combo-chain" aria-label="Ordine di partenza">{moveChain(combo.moves[activeIndex],stance).map(step=><li key={step}>{step}</li>)}</ol>}<p className="mma-combo-mistake"><b>Attento:</b> {activeMove.mistake}</p></>
          : <><small>PERCHÉ FUNZIONA</small><p>{combo.why}</p></>}
    </section>}

    {!manual && !focus && <div className="mma-combo-controls">
      <button onClick={() => mode === 'learn' && goTo(Math.max(0, segment - 1))} disabled={mode !== 'learn'} aria-label="Passo precedente"><SkipBack size={20} /></button>
      <button className="mma-combo-play" onClick={() => { setShowVideos(false); if (finished) restart(); else if (playing) pause(); else setPlaying(true); }} aria-label={playing && !finished ? 'Pausa' : 'Riproduci'}>{playing && !finished ? <Pause size={24} /> : <Play size={24} />}</button>
      <button onClick={() => mode === 'learn' && goTo(Math.min(script.length - 1, segment + 1))} disabled={mode !== 'learn'} aria-label="Passo successivo"><SkipForward size={20} /></button>
    </div>}
    {mode === 'loop' && <div className="mma-combo-speeds">{SPEEDS.map(([value, label]) => <button key={value} className={loopSpeed === value ? 'active' : ''} onClick={() => setLoopSpeed(value)}>{label}</button>)}</div>}

    <div className="mma-combo-videos">
      <button aria-expanded={showVideos} onClick={() => { pause(); setShowVideos(v => !v); }}>
        <Play size={18}/><span>Video YouTube{focus?' · '+activeMove.name:videos.some(v=>v.study) && ' · Daghestan MMA'}<small>{focus?'Guarda questa tecnica e poi riprovala in 3D':videos[0].type === 'sequence' ? 'Combo completa e singoli movimenti' : videos[0].type === 'example' ? 'Variante e singoli movimenti' : 'Le tecniche della combo, passo per passo'}</small></span><b>{showVideos ? '−' : '+'}</b>
      </button>
      {showVideos && <MmaPreparationVideo key={stance+videoIndex} initial={videoIndex} videos={videos} title="Scegli cosa guardare"/>}
    </div>
    <button className="mma-combo-camera" onClick={() => { setShowVideos(false); pause(); try { const u = new SpeechSynthesisUtterance(' '); u.volume = 0; window.speechSynthesis?.speak(u); } catch { /* voce */ } setRigReady(false); setTraining(true); }}><Camera size={20} /><span><b>Allenala con il coach</b><small>Ti guarda con la camera e ti corregge colpo per colpo</small></span></button>
    {training && <Suspense fallback={<div className="mma-train"><p className="mma-train-overlay">Preparo il coach…</p></div>}><MmaComboTrainer phone={phone} combo={combo} onClose={() => setTraining(false)} onLearned={() => { if (!learned) onLearned(); }} /></Suspense>}
    <button className={`mma-combo-done ${doneToday ? 'done' : ''}`} onClick={toggleDone}>{doneToday ? <><Check size={18} /> Allenamento segnato oggi</> : <>✅ Fatto: segna l’allenamento</>}</button>
    <div className="mma-combo-foot">
      <button onClick={() => setStance((s) => (s === 'orthodox' ? 'southpaw' : 'orthodox'))}>{stance === 'orthodox' ? 'Sinistro avanti' : 'Destro avanti'} · cambia</button>
      <button className={`mma-combo-learned ${learned ? 'done' : ''}`} onClick={onLearned}>{learned ? <><Check size={16} /> Imparata</> : 'Segna come imparata'}</button>
    </div>
  </div>, document.body);
}
