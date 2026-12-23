import { startCameraVideo } from '../../lib/mmaRoundRecording.js';
import { privateBackupAllowed } from '../utils/privateBackup';
import MmaDiaryStatus from './MmaDiaryStatus';
import MmaAura, { AuraPulse, LessonRecovery, ExampleStatus } from './MmaAura';
import { auraRep, changeVote, jabNote, saveAura } from '../../lib/mmaAura';
import { progressRestoredEvent } from '../utils/progressRecovery';
import MmaCorrectionGuide from './MmaCorrectionGuide';
import MmaComboReplays from './MmaComboReplays';
import { nearestFrame } from '../../lib/mmaReviewFocus.js';
import MmaMotionReplay from './MmaMotionReplay';
import MmaTurnReport from './MmaTurnReport';
import { SYNC } from '../../lib/poseView';
import { comboVideos } from '../data/mmaComboVideos';
import { comboFraming, createBodyCheck, createRepCoverage } from '../../lib/mmaFraming';
import MmaBodyCheck from './MmaBodyCheck';
import { unflip } from '../../lib/mmaStrikes';
import { observedChain, issueJoint, chainNotes } from '../../lib/mmaChainReview';
import { framingCue, movementFocus, reviewComboMotion } from '../../lib/mmaComboMotion';
import MmaPreparationVideo from './MmaPreparationVideo';
import MmaCameraPreview from './MmaCameraPreview';
import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import AnimeScene, { BreathScene } from './AnimeScene';
import { createPortal } from 'react-dom';
import { ArrowLeft, Check, GraduationCap, Pause, Play, RotateCcw, ThumbsDown, ThumbsUp, Video, Volume2, VolumeX, X } from 'lucide-react';
import useMmaArchive from '../hooks/useMmaArchive';
import MmaSessionReview from './MmaSessionReview';
import MmaFrameReview from './MmaFrameReview';
import useMmaCamera from '../hooks/useMmaCamera';
import useScreenAwake from '../hooks/useScreenAwake';
import MmaDemo from './MmaDemo';
import { useSkeletonPlayer } from './MmaFigure';
import { createReadiness, readPose } from '../../lib/mmaReadiness';
import { coachFeedback, createComboJudge, describeGesture, identifyMove, masterSecret, needsFeet, restAdvice, restSpeech, rateGesture, strikeIdFor, teachNextSecret, teachSample, visibleGestures, EXPECT } from '../../lib/mmaComboJudge';
import { forgetRep, learnFromRep, loadTemplates, saveTemplates } from '../../lib/mmaTemplates';
import { encodeClip, readChatId, sendClips } from '../../lib/mmaClips';
import { ARM_FOCUS_NAMES, checkRep, loadPath, rankOf, savePath, skipKeys, startSecret, unlockedMoves } from '../../lib/mmaSecretPath';
import { COMBOS } from '../data/mmaCombos';
import { recordComboScore } from '../../lib/mmaFighterPath';
import { NO_VOTE, buildTrainClip, castVote, createTrainPending, fitClip, readTrainLog, saveTrainLog, toggleWrong, trainSender, withVote } from '../../lib/mmaTrain';
import MmaCameraSetup from './MmaCameraSetup';
import MmaBagStep, { readBagMode, saveBagMode, useMmaBag } from './MmaBag';
import MmaSecretFocus from './MmaSecretFocus';
import MmaStrikeHud from './MmaStrikeHud';
import { createStrikeMeter, rankOf as speedRank, readSpeed, saveSpeed, toKmh } from '../../lib/mmaMetrics';

const MmaTeach = lazy(() => import('./MmaTeach'));
import { MOVES, comboKeys } from '../data/mmaMoves';
import { recordMmaWorkout } from '../utils/trainingLog';

// Coach con camera sulla combo scelta: calibra la tua guardia, ti mostra la combo,
// ti guarda eseguirla colpo per colpo (MediaPipe sul telefono, niente upload) e ti
// corregge a voce, con replay al rallentatore. Logica di giudizio: lib/mmaComboJudge.js.

// quanto dura una frase detta dal telefono (italiano, velocità 1: circa 0,4 s a parola) + respiro
const speakMs = (text) => String(text).split(/\s+/).length * 400 + 1500;
const say = (text, on) => {
  if (!on || !window.speechSynthesis) return;
  try {
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'it-IT'; u.rate = 1; u.pitch = 1;
    const v = window.speechSynthesis.getVoices().find((x) => /^it/i.test(x.lang));
    if (v) u.voice = v;
    window.speechSynthesis.speak(u);
  } catch { /* voce non disponibile */ }
};

function GhostDemo({ combo, speed, stance, onEnd }) {
  const keys = useMemo(() => comboKeys(combo.moves), [combo]);
  const frame = useSkeletonPlayer({ keys, speed, bob: false, repeat: onEnd ? 1 : Infinity, onEnd });
  return <MmaDemo compact={Boolean(onEnd)} moveId={combo.moves[frame.tag]} stance={stance} frame={frame} highlight={MOVES[combo.moves[frame.tag]]?.limb} caption={MOVES[combo.moves[frame.tag]]?.name || "GUARDIA"} label="Dimostrazione della combo" />;
}

function MovementReview({ motion, chain, onInspect }) {
  const available = motion.flatMap(m => m.metrics).filter(m => m.value != null).length;
  return <details className="mma-motion" onToggle={e => { if (e.currentTarget.open) onInspect(); }}>
    <summary>{available ? 'Rotazioni 3D e movimenti per gesto' : 'Dati di movimento insufficienti'}</summary>
    <p>Il telefono deve restare fermo. Le inclinazioni in 2D descrivono gli angoli sullo schermo. Gli spostamenti sono in percentuale della lunghezza del busto.</p>
    {motion.map(({ id, status, metrics, turns }, i) => <details className="mma-motion-step" key={i} open={i===0}>
      <summary>{i+1} · {MOVES[id].name}</summary>
      {chainNotes(chain?.[i]).map(note=><p key={note}>{note}</p>)}
      <MmaTurnReport turns={turns}/>
      {metrics.length > 0 && <small>Movimento sullo schermo · 2D</small>}
      {!metrics.length ? <p>{status === 'guided' ? 'Solo guidato' : 'Gesto non riconosciuto con certezza'}</p> :
        <dl>{metrics.map(m => <div key={m.key}><dt>{m.label}</dt><dd className={m.value == null ? 'uncertain' : ''}>{m.value == null ? 'Non leggibile' : m.value + m.unit}</dd></div>)}</dl>}
    </details>)}
    <p>Le misure mancanti dipendono da punti coperti, di profilo o da troppo pochi fotogrammi. Queste stime non cambiano il voto.</p>
  </details>;
}

export default function MmaComboTrainer({ phone, combo, onClose, onLearned }) {
  const archive = useMmaArchive();
  const moves = combo.moves;
  const moveNames = moves.map((id) => MOVES[id].name);
  const feet = needsFeet(moves);
  const guided = moves.filter((id) => EXPECT[id]?.kind === 'guided');
  const [stance] = useState(() => { try { return localStorage.getItem('shadow_monarch_mma_stance') || 'orthodox'; } catch { return 'orthodox'; } });
  const videos = useMemo(() => comboVideos(combo, stance), [combo, stance]);
  const [facing, setFacing] = useState('user');
  const [reps, setReps] = useState(6);
  const [voice, setVoice] = useState(() => { try { return localStorage.getItem('shadow_monarch_coach_voice') !== '0'; } catch { return true; } });
  const [phase, setPhase] = useState('setup'); // setup calibrate demo countdown go result summary
  useScreenAwake(phase !== 'setup' && phase !== 'summary');
  const [count, setCount] = useState(3);
  const [calib, setCalib] = useState(0);
  const [comboGuide, setComboGuide] = useState(true);
  const [body, setBody] = useState(null);
  const [limitedView,setLimitedView] = useState(false);
  const bodyRef = useRef(null);
  const beforeGo=useRef(null);
  if (!bodyRef.current) bodyRef.current = createBodyCheck();
  const [framing, setFraming] = useState('');
  const [live, setLive] = useState([]);           // stato dei colpi durante l'esecuzione
  const [diary,setDiary]=useState(null);
  const [recovering, setRecovering] = useState(false);
  const [results, setResults] = useState([]);     // una voce per ripetizione
  const [rest, setRest] = useState(null);         // consiglio del riposo (lib/mmaComboJudge.js restAdvice)
  const focusRef = useRef(null);                  // l'obiettivo dato per la serie in corso
  const [current, setCurrent] = useState(null);   // ultimo risultato
  const [replay, setReplay] = useState(null);
  const [paused, setPaused] = useState(false);
  const [templates, setTemplates] = useState(() => loadTemplates(stance));
  const [auraError,setAuraError]=useState(false);
  useEffect(()=>{
    if (phase!=='setup') return;
    const refresh=()=>setTemplates(loadTemplates(stance));
    window.addEventListener(progressRestoredEvent,refresh);
    return ()=>window.removeEventListener(progressRestoredEvent,refresh);
  },[phase,stance]);
  const [teachOpen, setTeachOpen] = useState(false);
  const [label, setLabel] = useState(null); // ultimo colpo letto, mostrato sulla camera
  const [hit, setHit] = useState(null);     // ultimo colpo misurato (pannello in alto)
  const [torso, setTorso] = useState(null); // scala: quanti cm è il tuo busto e da dove viene
  const [speedLog, setSpeedLog] = useState(null); // velocità della serie, per il riassunto
  const meterRef = useRef(null);
  const [reported, setReported] = useState(false);
  const [bagMic,setBagMic] = useState(false);
  const [bagOn, setBagOn] = useState(readBagMode); // al sacco: bersagli sul sacco e colpi a segno
  // registro degli allenamenti: ogni ripetizione (solo scheletro) + il tuo giudizio, per migliorare il coach
  const [trainOn, setTrainOn] = useState(readTrainLog);
  const [delivery,setDelivery]=useState({});
  useEffect(()=>trainSender.subscribe((clip,state,owner)=>{
    if (clip?.session!==logRef.current.session || owner!==readChatId()) return;
    setDelivery(old=>({...old,[clip.rep]:state}));
  }),[]);
  const [vote, setVote] = useState(NO_VOTE); // 👍/👎 sull'ultima ripetizione e colpi letti male
  const [votes, setVotes] = useState({}); // giudizi della serie (rep → voto): si vota anche dal riassunto
  const bag = useMmaBag({ stance, moves, labels: moves.map((id) => MOVES[id].num) });
  const judgeRef = useRef(null);
  if (!judgeRef.current) judgeRef.current = createComboJudge({ stance, templates });
  const templatesRef = useRef(templates); templatesRef.current = templates;
  // nuovi esempi tuoi (da una combo riuscita, o tolti dopo "Il coach ha sbagliato"): salvati e subito in uso
  const applyTemplates = useCallback((t) => {
    if (!t || t === templatesRef.current || !saveTemplates(t)) return;
    templatesRef.current = t; setTemplates(t); judgeRef.current.setTemplates(t);
  }, []);
  const readyRef = useRef(createReadiness()), hintRef = useRef({ text: '', at: 0 });
  // riferimento stabile: il genitore può ridisegnarsi spesso, non deve azzerare i timer
  const onLearnedRef = useRef(onLearned); onLearnedRef.current = onLearned;
  const phaseRef = useRef(phase); phaseRef.current = phase;
  const repRef = useRef({ start: 0, lastActive: 0, lastLive: 0, gaps: [] });
  const trainOnRef = useRef(trainOn); trainOnRef.current = trainOn;
  const facingRef = useRef(facing); facingRef.current = facing;
  const cameraRef = useRef(null);
  const clipVideo = useRef(null);
  const [recordVideo, setRecordVideo]=useState(privateBackupAllowed);
  const [videoWarning,setVideoWarning]=useState('');
  const stopVideo=useCallback(()=>{
    const clip=clipVideo.current;
    clipVideo.current=null;
    return clip?.stop();
  },[]);
  useEffect(()=>()=>{stopVideo();},[stopVideo]);
  const logRef = useRef({ session: 0, n: 0, calib: [], aspect: null }); // serie, n° ripetizione, guardia, formato immagine
  const pendingRef = useRef(null);
  const secretsRef = useRef([]); // segreti già spiegati in questa serie (lib/mmaComboJudge.js masterSecret)
  // percorso dei segreti: insegna → verifica → promuovi (lib/mmaSecretPath.js), salvato sul telefono
  const pathRef = useRef(null);
  if (!pathRef.current) pathRef.current = loadPath();
  const [pendingFocus, setPendingFocus] = useState(pathRef.current.pending);
  if (!pendingRef.current) pendingRef.current = createTrainPending({ stage:trainSender.stage, send:trainSender.retry });
  useEffect(()=>{
    const flush=()=>{if(document.hidden) pendingRef.current.flush();};
    document.addEventListener('visibilitychange',flush);
    return ()=>document.removeEventListener('visibilitychange',flush);
  },[]);
  useEffect(() => () => { window.speechSynthesis?.cancel(); pendingRef.current?.flush(); }, []);
  useEffect(() => { try { localStorage.setItem('shadow_monarch_coach_voice', voice ? '1' : '0'); } catch { /* storage */ } }, [voice]);

  // Conserva la serie e i risultati già acquisiti. Per ripartire dopo
  // una perdita del video serve una guardia di riferimento nuova.
  const recover = useCallback(() => {
    if (!['go','countdown'].includes(phaseRef.current)) return;
    stopVideo();
    phaseRef.current = 'calibrate';
    judgeRef.current = createComboJudge({ stance, templates:templatesRef.current });
    readyRef.current.reset(); bodyRef.current.reset();
    logRef.current.calib = [];
    setCalib(0); setBody(null); setFraming('Rientra nell’inquadratura.');
    setHit(null); setLabel(null); setLive([]); setPaused(false);
    setRecovering(true); setPhase('calibrate');
    if (!document.hidden) say('Ho perso la lettura. Ripetiamo senza voto. Rimettiti in guardia.', voice);
  }, [stance, voice]);

  const finishRep = useCallback(() => {
    if (phaseRef.current !== 'go') return;
    if (!repRef.current.coverage.enough()) { recover(); return; }
    phaseRef.current='result';
    const judge = judgeRef.current;
    const t0 = repRef.current.start;
    // vale anche un colpo partito un attimo prima del "via"
    // al sacco: i colpi del motore si abbinano ai contatti (a segno, e il braccio giusto)
    const scored = bag.score(judge, t0 - 700);
    const res = scored?.result || judge.judgeRep(moves, { since: t0 - 700 });
    const frames = judge.frames().filter((f) => f.t >= t0 - 200);
    // Includi anche i punti persi, senza toccare replay o dati inviati al registro.
    const samples = frames.filter(f => f.t >= t0).concat(repRef.current.gaps).sort((a,b) => a.t-b.t);
    const motion = reviewComboMotion(res.moves, samples, logRef.current.aspect, stance);
    const limited = motion.some(m => m.status === 'ok' && (!m.metrics.length || m.metrics.some(x => x.value == null)));
    const guidance = framingCue(samples,logRef.current.aspect);
    const grade = limited && res.grade === 'perfect' ? 'good' : res.grade;
    // Letture locali. Nessun nuovo dato inviato al registro e nessun voto
    // derivato dal presunto ordine dei segmenti o dalla pressione dei piedi.
    const observed=frames.concat(repRef.current.gaps).sort((a,b)=>a.t-b.t);
    const chain=res.moves.map(m=>observedChain(m,observed,logRef.current.aspect,stance));
    const marks=res.moves.flatMap((mv,i)=>{
      const g=mv.gesture;
      if (!g || g.unsure || g.reason==='gap') return [];
      const observedLimb={...mv.expected,side:g.side ?? mv.expected.side};
      const issues=mv.issues.map(issue=>{
        const other=g.S==='L'?'R':g.S==='R'?'L':null;
        const low=issue.key==='guard' && other && frames.find(f=>f.t>=g.start && f.t<=g.end &&
          f.guardKnown?.[other] && f.guard?.[other]===false);
        // Il rapporto della guardia riguarda una finestra intera. Il picco
        // del colpo può essere diverso dal fotogramma con la mano bassa.
        const t=issue.at ?? (issue.key==='guard' ? low?.t ?? g.start :
          issue.key==='return' ? g.end : g.peakT) ?? g.start;
        return {t,key:issue.key,measure:issue.measure,moveId:mv.id,
          joint:issueJoint(issue,observedLimb,stance),
          text:MOVES[mv.id].name+' · '+issue.text};
      });
      if (chain[i]?.hand==='check' && !mv.issues.some(issue=>issue.key==='return')) issues.push({
        t:g.end, joint:issueJoint({key:'return'},mv.expected,stance),
        text:MOVES[mv.id].name+' · Controlla se la mano è tornata in guardia.',
      });
      return issues;
    });
    const rep = Date.now();
    const aura=auraRep({moves:res.moves,samples,aspect:logRef.current.aspect,rep,
      session:logRef.current.session,series:archive.session.current?.id || String(logRef.current.session),combo:combo.id,stance,
      bag:Boolean(scored?.bag),motion,gestures:judge.gestures().filter(g=>g.start>=t0-700)});
    if(!saveAura(aura))setAuraError(true);
    const onBag = scored?.bag ? ` A segno ${scored.bag.hits} su ${scored.bag.total}.` : '';
    // 1. il segreto in prova: applicato in questa ripetizione? 2. poi, se non ce n'è uno in prova, il prossimo da insegnare
    const check = checkRep(pathRef.current, res);
    // 2b. ripetizione pulita e nessun segreto appena chiuso: il maestro ne insegna uno nuovo
    const skip = [...secretsRef.current, ...skipKeys(check.path)];
    const secret = check.path.pending ? null : masterSecret(res, { skip }) || (check.event ? null : teachNextSecret(res, { skip }));
    pathRef.current = startSecret(check.path, secret);
    setPendingFocus(pathRef.current.pending);
    savePath(pathRef.current);
    const path = check.event, unlocked = path?.unlocked?.[0];
    const praise = path?.type === 'applied'
      ? `Segreto applicato!${path.promoted ? ` Sei salito di grado: ${path.promoted.name}.` : ''}${unlocked ? ` Mossa segreta sbloccata: ${MOVES[unlocked.id]?.name}.` : ''} `
      : path?.type === 'retry' ? 'Quel segreto non è ancora entrato: lo riprendiamo più avanti. ' : '';
    const entry = { ...res, grade, motion, limited, guidance, rep, frames, marks, aspect:logRef.current.aspect, bag: scored?.bag || null, feedback: coachFeedback({ ...res, grade }, moveNames) + onBag, secret, path, trial: check.trial, reading: check.reading, seen: visibleGestures(moves, judge.gestures().filter((g) => g.start >= t0 - 700)).map((g) => g.move || describeGesture(g)) };
    entry.chain=chain;
    entry.aura=aura;
    entry.jabNote=jabNote(aura.trace,templatesRef.current?.items?.some(it=>it.move==='jab'));
    if (guidance && (!results.length || results.at(-1)?.guidance !== guidance)) entry.feedback += ' ' + guidance;
    if (entry.secret) secretsRef.current = [...secretsRef.current, entry.secret.key];
    // il segreto del maestro si legge e si ascolta (la prossima ripetizione aspetta che finisca di parlare)
    entry.speech = `${praise}${entry.feedback}${entry.secret ? `${entry.secret.fresh ? ' Pulita: ecco un segreto nuovo.' : ' Il segreto.'} ${entry.secret.text}` : ''}`;
    // combo riuscita: i colpi riconosciuti diventano tuoi esempi in più (il coach impara mentre ti alleni)
    applyTemplates(learnFromRep(templatesRef.current, res, { rep, sample: teachSample }));
    // registro: la ripetizione resta in sospeso finché arriva il tuo giudizio (lib/mmaTrain.js)
    if (trainOnRef.current) {
      const log = logRef.current, cam = cameraRef.current;
      log.n += 1;
      // la clip resta anche nella ripetizione: se non fai in tempo a votare, voti dal riassunto
      pendingRef.current.hold(entry.train = buildTrainClip({
        frames, from: t0 - 200, go: t0, calib: log.calib, aspect: log.aspect, rep, session: log.session, n: log.n,
        combo, moves, stance, templates: Boolean(templatesRef.current), result: {...res,grade},
        series:archive.session.current?.id, motion,
        gestures: scored?.gestures || judge.gestures().filter((g) => g.start >= t0 - 700),
        bag: scored ? bag.snapshot(t0 - 700) : null, bagScore: scored?.bag || null,
        phone: { model: cam?.profile?.model || null, cam: facingRef.current, stats: cam?.getStats?.() },
      }));
    }
    const movieStart=clipVideo.current?.started;
    entry.review = archive.capture({frames, movie:stopVideo(), movieStart, title:combo.name, explanation:entry.feedback, aspect:logRef.current.aspect,
      mirrored:facingRef.current === 'user', photoAt:cameraRef.current?.photoAt,
      gestures:res.moves.map(m=>({g:m.gesture, label:MOVES[m.id]?.name || m.id, issues:m.issues}))});
    setCurrent(entry); setReported(false); setVote(NO_VOTE);
    setResults((prev) => [...prev, entry]);
    setPhase('result');
    say(entry.speech, voice);
  }, [moves, moveNames, voice, applyTemplates, bag, combo, stance, results, recover]);

  // fotogrammi dalla camera
  const onFrame = useCallback((points, t, aspect, world, extra) => {
    const judge = judgeRef.current;
    const ph = phaseRef.current;
    if (performance.now()-t > SYNC.liveAfter) { points = []; world = []; }
    bag.frame(points, t, aspect, extra, ph);
    if(ph==='countdown'){
      const reading=bodyRef.current.update(points,t,aspect);
      beforeGo.current={t,...comboFraming(reading,limitedView && !feet && !phone)};
      return;
    }
    if (ph === 'go') {
      const shown = judge.engine?.isCalibrated() && [11,12,23,24].every(i=>points?.[i]) ?
        unflip(points,null,judge.engine.order()).points : points;
      const reading = bodyRef.current.update(shown,t,aspect);
      if (t - repRef.current.lastCoverage > 180) {
        repRef.current.lastCoverage = t;
        setBody(reading);
      }
    }
    if (ph === 'calibrate') {
      const read = readPose(points,world,{ aspect, needFeet:feet || Boolean(phone), sideView:phone==='side' || bagOn });
      const reading = bodyRef.current.update(points,t,aspect,read.ok);
      const frame=comboFraming(reading,limitedView && !feet && !phone);
      const ready = read.ok && Boolean(world?.length) && frame.ok && !reading.adjusting;
      const hint = !read.ok ? read.hint : !frame.ok ? frame.hint : reading.adjusting ? reading.hint : read.hint;
      if (!frame.ok && reading.stable) readyRef.current.reset();
      const progress = readyRef.current.update(ready,t);
      setFraming(hint); setCalib(progress); setBody(reading);
      const now = performance.now();
      if (!ready && hint && (!reading.adjusting || reading.stable) && (hint !== hintRef.current.text ? now - hintRef.current.at > 2500 : now - hintRef.current.at > 7000)) {
        hintRef.current = { text:hint, at:now }; say(hint,voice);
      }
      if (ready) {
        judge.calibrate(world, points, aspect); bag.calibPoint(points);
        // registro: la tua guardia (ultimi 16 fotogrammi) serve a rigiocare le ripetizioni come in app
        const cal = logRef.current.calib; cal.push({ t, world, points }); if (cal.length > 16) cal.shift();
      }
      if (ready && readyRef.current.done && judge.isCalibrated()) {
        readyRef.current.reset();
        bag.arm(() => judge.engine?.order?.());
        const scale = bag.torso();
        setTorso(scale); setHit(null);
        if (recovering) {
          phaseRef.current='countdown';
          setRecovering(false); setPhase('countdown'); setCount(3);
        } else {
          meterRef.current = createStrikeMeter({ torsoCm: scale.cm, records: readSpeed() });
          phaseRef.current='demo';
          setPhase('demo');
          say(`Guarda la combo: ${combo.name}.`, voice);
        }
      }
      return;
    }
    if (ph !== 'go') return;
    logRef.current.aspect = aspect;
    const valid = world?.length>=29 && readPose(points, world, { aspect }).visible;
    if (!repRef.current.coverage.push(t,aspect,valid)) { recover(); return; }
    if (!valid) {
      repRef.current.gaps.push({ t });
      judge.abort();
      if (t - repRef.current.start > 2600 + moves.length * 1100) finishRep();
      return;
    }
    const before = judge.gestures().length;
    const info = judge.push(world, t, points, aspect);
    if (!info) return;
    if (info.activeKeys.length) repRef.current.lastActive = t;
    if (info.gestures > before) {
      const g = judge.gestures().at(-1);
      // si scrive solo ciò che conta per la combo (stesso filtro del riassunto: niente passi o braccia del calcio)
      const shown = visibleGestures(moves, judge.gestures().filter((x) => x.start >= repRef.current.start - 700));
      // durante un calcio il braccio che bilancia si chiude prima del calcio: non si scrive (sparirebbe dopo)
      const kicking = g.limb === 'arm' && info.activeKeys.some((k) => k.endsWith('Leg')) && moves.some((id) => ['kick', 'teep'].includes(EXPECT[id]?.kind));
      // colpo di braccio senza tipo deciso: si dice quale braccio (è quello che conta nella combo)
      if (shown.includes(g) && !kicking && rateGesture(g)) {
        const hitNow = meterRef.current?.add(g, strikeIdFor(g, moves));
        if (hitNow) setHit(hitNow);
      }
      if (shown.includes(g) && !kicking) setLabel({ text: g.move ? MOVES[g.move]?.name || describeGesture(g) : g.kind === 'strike' ? `Braccio ${g.side === 'lead' ? 'avanti' : 'dietro'}` : describeGesture(g), unclear: g.kind === 'unclear', n: t });
    }
    // colpi che si accendono in diretta (ricalcolo leggero ogni 150 ms)
    if (t - repRef.current.lastLive > 150) {
      repRef.current.lastLive = t;
      const r = judge.judgeRep(moves, { since: repRef.current.start - 700 });
      setLive(r.moves.map((mv) => mv.status));
      bag.setLive(r.moves.map((mv) => mv.status));
      const needed = r.moves.filter((mv) => mv.status !== 'guided').length;
      const done = r.moves.filter((mv) => mv.status === 'ok' || mv.status === 'partial').length;
      const quietFor = t - Math.max(repRef.current.lastActive, repRef.current.start);
      if ((done >= needed && judge.idle() && quietFor > 600) || t - repRef.current.start > 2600 + moves.length * 1100) finishRep();
    }
  }, [feet, phone, bagOn, combo.name, moves, voice, finishRep, bag, recover, recovering, limitedView]);
  const camera = useMmaCamera(onFrame, { recordFrame:()=>phaseRef.current === 'go', minInterval: 33, canSwap: () => phaseRef.current !== 'go', overlay: bagOn ? bag.overlay : undefined });
  bag.setCamera(camera); cameraRef.current = camera;

  useEffect(() => {
    if (phase!=='go' && phase!=='countdown') return;
    const hide=()=>{ if (document.hidden) recover(); };
    document.addEventListener('visibilitychange',hide);
    const timer=setInterval(()=>{
      if (phaseRef.current==='go' && repRef.current.coverage?.expired(performance.now())) recover();
    },250);
    return ()=>{ clearInterval(timer); document.removeEventListener('visibilitychange',hide); };
  },[phase,recover]);

  // countdown → via
  useEffect(() => {
    if (phase !== 'countdown' || phaseRef.current!=='countdown') return undefined;
    if (count === 0) {
      // La dimostrazione può durare diversi secondi dopo la calibrazione.
      // Non avviare la prova se nel frattempo è cambiata l'inquadratura.
      const view=beforeGo.current;
      beforeGo.current=null;
      if(!view?.ok || performance.now()-view.t>SYNC.liveAfter){recover();return;}
      if (!archive.session.current || archive.session.current.finished) archive.begin(combo.name,'combo',{exerciseId:combo.id, cameraView:phone || null});
      judgeRef.current.reset();
      if (recordVideo && privateBackupAllowed()) {
        const warning=()=>setVideoWarning('Video continuo non disponibile. Rivedi le immagini e lo scheletro salvati.');
        clipVideo.current=startCameraVideo(cameraRef.current?.videoRef.current?.srcObject,warning);
        if (!clipVideo.current) warning();
      }
      const start=performance.now();
      repRef.current = { start, coverage:createRepCoverage(start), lastActive: 0, lastLive: 0, lastCoverage: -Infinity, gaps: [] };
      bodyRef.current.reset(); setBody(null);
      setLabel(null); setHit(null);
      setLive(moves.map(() => 'missing'));
      bag.startRep();
      // Prima prepara lettura e registrazione. Il segnale vocale parte
      // dallo stesso passaggio del VIA a schermo anche dopo una ripresa.
      phaseRef.current='go';
      setPhase('go');
      say('Via!',voice);
      return undefined;
    }
    say(['','Uno','Due','Tre'][count],voice);
    const id = setTimeout(() => setCount((c) => c - 1), 700);
    return () => clearTimeout(id);
  }, [phase, count, moves, bag, recover, voice]);

  // registro: uscendo dal risultato (ripetizione dopo, riassunto) la clip in sospeso parte
  useEffect(() => { if (phase !== 'result') pendingRef.current.flush(); }, [phase]);

  // dopo il risultato: prossima ripetizione o riassunto
  useEffect(() => {
    if (phase !== 'result' || paused || replay) return undefined;
    const id = setTimeout(() => {
      if (results.length >= reps) {
        archive.update({finished:true, completed:results.length});
        setPhase('summary');
        // la velocità della serie entra nei record; quella dopo riparte da zero
        const session = meterRef.current?.session();
        saveSpeed(session); setSpeedLog(session);
        if (torso) meterRef.current = createStrikeMeter({ torsoCm: torso.cm, records: readSpeed() });
        const avg = Math.round(results.reduce((s, r) => s + r.total, 0) / results.length);
        recordComboScore(combo.id, avg); // per le prove del percorso del combattente
        setDiary(recordMmaWorkout({title: `Combo ${combo.name} · con camera`, minutes: Math.max(3, Math.round(results.length * 0.6)), note: `media ${avg}/100` }));
        if (avg >= 80) onLearnedRef.current?.();
        const adv = restAdvice(results, focusRef.current); setRest(adv);
        say(`Fine serie. Media ${avg} su cento. ${avg >= 85 ? 'Combo imparata!' : avg >= 65 ? 'Buon lavoro, ancora qualche ripetizione e ci sei.' : 'Rifalla più lenta, un colpo alla volta.'} ${restSpeech(adv)}`, voice);
      } else { setPhase('countdown'); setCount(3); }
    }, current?.speech ? Math.max(5200, speakMs(current.speech)) : 5200);
    return () => clearTimeout(id);
  }, [phase, paused, replay, results, reps, combo.name, voice, current, torso]);

  const startCamera = () => {
    try { const u = new SpeechSynthesisUtterance(' '); u.volume = 0; window.speechSynthesis?.speak(u); } catch { /* voce */ }
    judgeRef.current = createComboJudge({ stance, templates }); readyRef.current.reset();
    bodyRef.current.reset(); setBody(null);
    setRecovering(false); setPaused(false); setCalib(0); setResults([]); setCurrent(null); setVotes({}); secretsRef.current = [];
    focusRef.current = null; setRest(null);
    bag.reset();
    logRef.current = { session: Date.now(), n: 0, calib: [], aspect: null };
    setDelivery({}); setLimitedView(false);
    if (trainOn) trainSender.retry(); // clip rimaste in coda dalla volta scorsa (rete assente)
    if (bagOn) { if (bagMic) bag.listen(); setPhase('bag'); say('Tocca il sacco sullo schermo.', voice); }
    else calibrate();
    camera.start(facing);
  };
  const calibrate = () => {
    setPhase('calibrate');
    say(bagOn && bag.ready() ? 'Mettiti in guardia accanto al sacco, corpo intero in inquadratura.' : 'Mettiti in guardia. Inquadra tutto il corpo, dalla testa ai piedi.', voice);
  };
  const close = () => {
    stopVideo(); saveSpeed(meterRef.current?.session()); pendingRef.current.flush();
    bag.close(); camera.stop(); window.speechSynthesis?.cancel();
    // La copia dei video aspetta la chiusura della camera. Segnala anche
    // l'ultima scrittura asincrona senza trattenere aperta l'anteprima.
    if (archive.session.current) void archive.settle().then(()=>window.dispatchEvent(new Event('solo-replay-changed')));
    onClose();
  };
  // «Ha capito?»: 👍 / 👎. Il 👎 fa anche quello che faceva «Il coach ha sbagliato»: pausa, tolgo gli
  // esempi presi da questa ripetizione, mando lo scheletro della ripetizione (una volta sola).
  const voteAura = (result,ok) => {
    const aura=changeVote(result.aura,ok);
    if(!saveAura(aura))setAuraError(true);
    setResults(rows=>rows.map(r=>r.rep===result.rep?{...r,aura}:r));
    setCurrent(r=>r?.rep===result.rep?{...r,aura}:r);
  };
  const voteRep = (ok) => {
    if (!current || vote.ok === ok) return;
    voteAura(current,ok);
    const v = castVote(vote, ok);
    setVote(v); pendingRef.current.vote(v); setVotes((p) => ({ ...p, [current.rep]: v }));
    if (!ok && !reported) {
      setReported(true); setPaused(true);
      applyTemplates(forgetRep(templatesRef.current, current.rep));
      sendClips([encodeClip(current.frames, { combo: combo.id, expected: moves, seen: current.seen, total: current.total, stance, templates: Boolean(templates), model: camera.profile?.model || null, engine: 7, kind: 'rep' })], { chatId: readChatId(), kind: 'rep' });
    }
  };
  // dopo il 👎: tocchi i colpi che ho letto male (si evidenziano)
  const markWrong = (i) => { const v = toggleWrong(vote, i); if (v === vote) return; setVote(v); pendingRef.current.vote(v); setVotes((p) => ({ ...p, [current.rep]: v })); };
  // dal riassunto: sei lontano dal telefono mentre ti alleni, quindi voti a fine serie. La clip riparte
  // col giudizio (l'analisi tiene l'ultima della ripetizione); il 👎 toglie gli esempi presi da lì.
  const voteLater = (r, ok) => {
    const old = votes[r.rep] || NO_VOTE;
    if (!r.train || old.ok === ok) return;
    voteAura(r,ok);
    const v = castVote(old, ok);
    setVotes((p) => ({ ...p, [r.rep]: v }));
    trainSender.send([fitClip(withVote(r.train, v))]);
    if (!ok) applyTemplates(forgetRep(templatesRef.current, r.rep));
  };
  const mirrored = facing === 'user';
  const avg = results.length ? Math.round(results.reduce((s, r) => s + r.total, 0) / results.length) : 0;
  const bagHits = results.some((r) => r.bag) ? results.reduce((s, r) => ({
    hits: s.hits + (r.bag?.hits || 0), total: s.total + (r.bag?.total || 0),
    zoneOk: s.zoneOk + (r.bag?.zoneOk || 0), zoneN: s.zoneN + (r.bag?.zoneN || 0),
    heard: s.heard + (r.bag?.heard || 0), mic: s.mic || Boolean(r.bag?.mic),
  }), { hits: 0, total: 0, zoneOk: 0, zoneN: 0, heard: 0, mic: false }) : null;

  return createPortal(<div className="mma-train" role="dialog" aria-modal="true" aria-label={`Allenamento con camera: ${combo.name}`}>
    <header className="mma-train-head">
      <button className="mma-combo-icon" onClick={close} aria-label="Chiudi il coach con camera"><ArrowLeft size={20} /></button>
      <div><small>COACH CON CAMERA · {results.length}/{reps}</small><h2>{combo.name}</h2></div>
      <button className="mma-combo-icon" onClick={() => setVoice((v) => !v)} aria-pressed={voice} aria-label={voice ? 'Spegni la voce' : 'Accendi la voce'}>{voice ? <Volume2 size={19} /> : <VolumeX size={19} />}</button>
    </header>

    {videoWarning && <p role="status">{videoWarning}</p>}
    {phase === 'setup' ? <section className="mma-train-setup">
      {!templates && <LessonRecovery stance={stance} onLoad={setTemplates}/>}
      {templates && <ExampleStatus/>}
      <div className="mma-train-ghost"><GhostDemo stance={stance} combo={combo} speed={0.6} /></div>
      <div className="mma-train-reps">
        <button aria-pressed={comboGuide} className={comboGuide ? 'active' : ''} onClick={() => setComboGuide(true)}>Video combo</button>
        <button aria-pressed={!comboGuide} className={!comboGuide ? 'active' : ''} onClick={() => setComboGuide(false)}>Mobilità</button>
      </div>
      {comboGuide ? <MmaPreparationVideo key="combo" videos={videos} title="Tecniche della combo"/> : <MmaPreparationVideo key="warmup" lowerBody={feet}/>}
      <details className="mma-motion">
        <summary>Cosa osserva la camera</summary>
        <p>Asse giallo sulle spalle, viola sulle anche. Il cerchio al centro segue il bacino. Sui piedi il bianco indica la punta e il corallo il tallone.</p>
        {moves.map((id,i) => <p key={i}><strong>{i+1} · {MOVES[id].name}</strong><br/>{movementFocus(EXPECT[id])}</p>)}
        <p>Lascia in quadro tutto il corpo, dalla testa alle punte dei piedi. Confronto spalle, anche e orientamento dei piedi con l’inizio di ogni gesto. Se i punti sullo schermo non confermano la stima 3D, la segnalo come incerta.</p>
      </details>
      {privateBackupAllowed() && <label className="mma-round-notice"><input type="checkbox" checked={recordVideo} onChange={e=>setRecordVideo(e.target.checked)}/> Video senza audio di ogni prova, dal via al risultato. Copia privata se il cloud è collegato.</label>}
      <h3>Dove mettere il telefono</h3>
      <MmaCameraSetup stance={stance} bag={bagOn} />
      <ol>
        {bagOn
          ? <li>Telefono fermo all’altezza del petto, a 2,5–3 metri, di lato dalla parte del braccio avanti: devono entrare <b>tutto il sacco</b>, catena compresa, e tutto il tuo corpo.</li>
          : <li>Telefono in verticale, fermo, all’altezza del petto, {phone === 'side' ? 'di lato, con entrambi i piedi visibili' : feet ? 'a 2–3 metri: servono anche i piedi' : 'a 2 metri'}.</li>}
        <li><b>Non colpire verso il telefono</b>: il pugno che arriva dritto alla camera non si vede.</li>
        <li>Inquadra testa, bacino e piedi interi, inclusi talloni e punte. Tieni la luce davanti a te.</li>
      </ol>
      <button className={`mma-teach-banner ${templates ? 'done' : ''}`} onClick={() => setTeachOpen(true)}><GraduationCap size={22} /><span><b>{templates ? `Il coach conosce ${new Set(templates.items.map((it) => it.move)).size} tuoi colpi` : 'Prima insegnami i tuoi colpi'}</b><small>{templates ? 'Rifalli se cambi posto o angolo della camera.' : '2 minuti: 3 volte ogni colpo. Poi riconosco te, non un atleta medio.'}</small></span></button>
      {guided.length > 0 && <p className="mma-train-note">{guided.map((id) => MOVES[id].name).join(' e ')}: solo su materassina e con istruttore. Il coach non li giudica, esegui il gesto lento.</p>}
      <div className="mma-train-reps" role="radiogroup" aria-label="Ripetizioni">{[4, 6, 10].map((n) => <button key={n} role="radio" aria-checked={reps === n} className={reps === n ? 'active' : ''} onClick={() => setReps(n)}>{n} ripetizioni</button>)}</div>
      <div className="mma-train-reps" role="radiogroup" aria-label="Dove colpisci">{[[false, 'Colpi a vuoto'], [true, 'Al sacco']].map(([on, txt]) => <button key={txt} role="radio" aria-checked={bagOn === on} className={bagOn === on ? 'active' : ''} onClick={() => { setBagOn(on); saveBagMode(on); }}>{txt}</button>)}</div>
      <div className="mma-train-reps"><button className={facing === 'user' ? 'active' : ''} onClick={() => setFacing('user')}>Camera frontale</button><button className={facing === 'environment' ? 'active' : ''} onClick={() => setFacing('environment')}>Camera posteriore</button></div>
      {templates
        ? <button className="mma-combo-done" onClick={startCamera}><Video size={19} /> Avvia la camera</button>
        : <>
          <button className="mma-combo-done" onClick={() => setTeachOpen(true)}><GraduationCap size={19} /> Prima insegna i tuoi colpi (2 min)</button>
          <button className="mma-train-skip" onClick={startCamera}><Video size={16} /> Avvia senza insegnare · meno preciso</button>
        </>}
      <button className={`mma-train-log ${trainOn ? 'on' : ''}`} role="switch" aria-checked={trainOn} onClick={() => { const on = !trainOn; setTrainOn(on); saveTrainLog(on); }}>
        <i aria-hidden="true" /><span>{trainOn ? 'Registro solo lo scheletro, niente video, per migliorare il coach' : 'Registro spento: non mando niente'}</span><b>{trainOn ? 'Spegni' : 'Accendi'}</b>
      </button>
      {trainOn && <p className="mma-train-note">Ogni ripetizione viene salvata per l’analisi. Se manca la rete, riprovo quando torni online. Spegnendo il registro elimini gli invii in attesa.</p>}
      <p className="mma-train-note">I fotogrammi delle ripetizioni sono salvati sul telefono per il replay. Il Cloud personale, quando è attivo, salva anche le immagini.{trainOn ? ' Partono solo i punti dello scheletro di ogni ripetizione, con il tuo «Ha capito?».' : ''} Il coach usa i punti visibili e una stima 3D per riconoscere i gesti. Una sola camera non misura con certezza la rotazione in profondità, la potenza o l’impatto.</p>
      {bagOn && <label className="mma-train-note"><input type="checkbox" checked={bagMic} onChange={e=>setBagMic(e.target.checked)}/> Usa anche il microfono del sacco. L’audio resta sul telefono.</label>}
    </section> : <>
      <div className="mma-train-stage" onClick={phase === 'bag' && bag.step !== 'ready' ? (e) => bag.tap(e.clientX, e.clientY) : undefined}>
        <MmaCameraPreview camera={camera} mirrored={mirrored} onReconnect={()=>{recover();camera.start(facing);}} quiet/>
        <canvas ref={camera.canvasRef} style={{ transform: mirrored ? 'scaleX(-1)' : undefined }} />
        {camera.status !== 'ready' && camera.status !== 'error' && <div className="mma-train-overlay">{camera.status === 'permission' ? 'Consenti l’uso della fotocamera…' : camera.loadingHint}</div>}
        {camera.status === 'error' && <div className="mma-train-overlay error">{camera.error}<button onClick={()=>{recover();camera.start(facing);}}>Riprova</button></div>}

        {phase === 'bag' && camera.status === 'ready' && <MmaBagStep bag={bag} onDone={calibrate} onSkip={() => { setBagOn(false); bag.reset(); calibrate(); }} />}
        {phase === 'demo' && <div className="mma-train-demo"><GhostDemo stance={stance} combo={combo} speed={0.7} onEnd={() => { setPhase('countdown'); setCount(3); }} /><span>Guarda la combo…</span></div>}
        {phase === 'countdown' && <BreathScene className="over" phase="in" sec={2.1} label="Inspira…" />}
        {phase === 'go' && <AnimeScene scene="colpo" />}
        {phase === 'countdown' && count>0 && <div className="mma-train-count" key={count}>{count}</div>}

        {phase === 'go' && <div className="mma-train-go">VIA!</div>}
        {phase === 'go' && label && <div key={label.n} className={`mma-live-label ${label.unclear ? 'unclear' : ''}`}>{label.unclear ? '?' : label.text}</div>}
        {phase === 'result' && current && <div className={`mma-train-score grade-${current.grade}`}><b>{current.total===0 && !current.aura.read ? '—' : current.total}</b><small>{current.total===0 && !current.aura.read ? 'NON LETTA' : current.grade === 'perfect' ? 'PERFETTA' : current.grade === 'good' ? 'BUONA' : 'RIPROVA'}</small></div>}
      </div>

      {['calibrate','go'].includes(phase) && camera.status==='ready' &&
        <MmaBodyCheck reading={body} fresh={camera.fresh} showHint={phase==='go'}/>}
      {recovering && <p className="mma-coverage limited" role="status">Ripetizione sospesa, senza voto. {results.length>0 && 'Ripetizioni già completate e conservate · '+results.length+'.'} Riparto quando ti rivedo in guardia.</p>}
      {phase === 'calibrate' && camera.status === 'ready' && <div className="mma-train-calib"><strong>{framing || 'Mettiti in guardia'}</strong><div role="progressbar" aria-label="Preparazione inquadratura" aria-valuenow={Math.round(calib * 100)} aria-valuemin={0} aria-valuemax={100}><i style={{ width: `${calib * 100}%` }} /></div></div>}
      {phase==='calibrate' && camera.status==='ready' && !feet && !phone && body?.stable &&
        !comboFraming(body).ok && comboFraming(body,true).ok &&
        <button type="button" className="mma-train-skip" aria-pressed={limitedView} onClick={()=>setLimitedView(v=>!v)}>
          {limitedView ? 'Torna al controllo dei piedi' : 'Continua con lettura parziale · piedi non verificati'}
        </button>}
      {['go','result'].includes(phase) && torso && hit && <MmaStrikeHud hit={hit} source={torso.source} onInspect={phase==='result' ? ()=>setPaused(true) : undefined}/>}
      {['go', 'countdown', 'result'].includes(phase) && <MmaSecretFocus
        pending={pendingFocus} trial={phase === 'result' && !current?.secret ? current?.trial : null}
        reading={phase === 'result' && !current?.secret ? current?.reading : null}
        onClear={() => { pathRef.current = { ...pathRef.current, pending: null }; savePath(pathRef.current); setPendingFocus(null); }} />}
      <div className="mma-train-moves">{moves.map((id, i) => {
        const st = phase === 'result' && current ? current.moves[i].status : live[i];
        const hit = phase === 'result' && current ? current.bag?.hit[i] : phase === 'go' && bag.liveHit(i);
        // dopo il 👎 (registro acceso) i colpi si toccano: quelli letti male si evidenziano
        const pick = phase === 'result' && current && trainOn && vote.ok === false && current.moves[i].status !== 'guided';
        const wrong = pick && vote.wrong.includes(i);
        const tap = pick ? { role: 'button', tabIndex: 0, 'aria-pressed': wrong, 'aria-label': `${MOVES[id].name}: ${wrong ? 'segnato come letto male' : 'tocca se l’ho letto male'}`, onClick: () => markWrong(i), onKeyDown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); markWrong(i); } } } : {};
        return <span key={`${id}-${i}`} className={`st-${st || 'missing'}${hit ? ' hit' : ''}${pick ? ' pick' : ''}${wrong ? ' wrong' : ''}`} {...tap}><b>{MOVES[id].num}</b>{MOVES[id].name}{phase === 'result' && current && current.moves[i].status !== 'guided' && <em>{current.moves[i].score}</em>}</span>;
      })}</div>

      {phase === 'result' && current && <section className="mma-train-feedback">
        {trainOn && <ComboReceipt rows={[current]} delivery={delivery}/>}
        <AuraPulse key={current.rep} row={current.aura}/>
        {auraError && <p className="mma-coverage limited" role="alert">Statistiche non salvate. Verifica lo spazio sul telefono.</p>}
        {current.jabNote && <p className="mma-coverage limited">{current.jabNote}</p>}
        <p>{current.feedback}</p>
        {current.moves[0]?.id==='jab' && current.moves[0].status==='missing' &&
          <p className="mma-coverage limited">Non ho visto l’inizio del jab. Aspetta il «Via» in guardia, poi parti.</p>}
        {current.marks.filter(m=>m.key).map((mark,i)=>
          <MmaCorrectionGuide stance={stance} key={i} issue={mark} moveId={mark.moveId} onInspect={()=>setPaused(true)}
            onSeek={current.frames.length && Number.isFinite(mark.t) ? ()=>{
              setPaused(true);
              setReplay({...current,startMark:mark,startIndex:nearestFrame(current.frames,mark.t)});
            } : undefined}/>)}

        {current.limited && <p className="mma-coverage limited">Lettura parziale. {current.guidance && !current.feedback.includes(current.guidance) ? current.guidance : 'Le stime 3D restano fuori dal voto.'}</p>}
        <MovementReview chain={current.chain} motion={current.motion} onInspect={() => setPaused(true)}/>
        {torso && current.moves.some((mv) => mv.gesture?.speed) && <ul className="mma-train-numbers">{current.moves.map((mv, i) => (mv.gesture?.speed ? <li key={i}><b>{MOVES[mv.id]?.name}</b> circa {Math.round(toKmh(mv.gesture.speed, torso.cm))} km/h (stima 2D){mv.gesture.impactMs != null ? ` · ${mv.gesture.impactMs} ms` : ''}{mv.gesture.profileVerified && mv.gesture.rotation != null ? ` · spalle (stima 2D) ${Math.round(mv.gesture.rotation)}°` : ''}</li> : null))}</ul>}
        {current.path?.type === 'applied' && <p className="mma-train-applied"><b>✓ Segreto applicato · {MOVES[current.path.id]?.name || ARM_FOCUS_NAMES[current.path.id]}</b>{current.reading && ` · ${current.reading}`}{current.path.promoted ? ` Nuovo grado: ${current.path.promoted.name}.` : ''}{current.path.unlocked?.[0] ? ` Mossa segreta sbloccata: ${MOVES[current.path.unlocked[0].id]?.name}.` : ''}</p>}
        {current.path?.type === 'retry' && <p className="mma-train-note">Il segreto su {MOVES[current.path.id]?.name || ARM_FOCUS_NAMES[current.path.id]} non è ancora entrato: lo riprendiamo più avanti.</p>}
        {current.secret && <p className="mma-train-secret"><b>{current.secret.fresh ? 'Segreto nuovo' : 'Il segreto'} · {MOVES[current.secret.id]?.name}</b>{current.secret.text}</p>}
        <div className="mma-train-vote" role="group" aria-label="Il coach ha capito questa ripetizione?">
          <span>Ha capito?</span>
          <button className="up" aria-pressed={vote.ok === true} onClick={() => voteRep(true)}><ThumbsUp size={16} /> Sì</button>
          <button className="down" aria-pressed={vote.ok === false} onClick={() => voteRep(false)}><ThumbsDown size={16} /> No</button>
        </div>
        {vote.ok === false && trainOn && <p className="mma-train-note">Tocca i colpi che ho letto male{vote.wrong.length ? ` (${vote.wrong.length} segnat${vote.wrong.length === 1 ? 'o' : 'i'})` : ''}. Poi premi Continua.</p>}
        <div className="mma-train-actions">
          <button onClick={async ()=>{setReplay(current);const r=await current.review;if(r)setReplay(prev=>prev?.rep===current.rep?{...prev,frameReview:r}:prev);}}>Fotogramma per fotogramma</button>
          <button onClick={() => setReplay(current)}><RotateCcw size={16} /> Rivedi al rallentatore</button>
          <button onClick={() => setPaused((v) => !v)}>{paused ? <><Play size={16} /> Continua</> : <><Pause size={16} /> Pausa</>}</button>
        </div>
        {reported && <p className="mma-train-note">Grazie: ho mandato i punti dello scheletro di questa ripetizione (niente video). Mi servono per correggere il riconoscimento.</p>}
      </section>}

      {phase === 'summary' && <section className="mma-train-summary">
        <small>FINE SERIE</small>
        <MmaAura series={results.map(r=>r.aura)} failed={auraError}/>
        <MmaComboReplays rows={results} onOpen={r=>setReplay({frameReview:r,moves:[]})}/>
        <MmaSessionReview sessionId={archive.session.current?.id} latest={archive.latest} revision={replay?.frameReview?.id} onOpen={r=>setReplay({frameReview:r,moves:[]})}/>
        <h3>Media {avg}/100</h3>
        <div className="mma-train-bars">{results.map((r, i) => <i key={i} style={{ height: `${Math.max(8, r.total)}%` }} className={`grade-${r.grade}`} title={`${i + 1}: ${r.total}`} />)}</div>
        {bagHits && <p>Colpi a segno sul sacco: <b>{bagHits.hits} su {bagHits.total}</b>.</p>}
        {bagHits?.zoneN > 0 && <p>Nella zona giusta del sacco (testa, corpo o basso): <b>{bagHits.zoneOk} su {bagHits.zoneN}</b>.</p>}
        {bagHits?.mic && bagHits.hits > 0 && <p>Sentiti anche dal microfono: <b>{bagHits.heard} su {bagHits.hits}</b>.</p>}
        {rest?.check && <p>Obiettivo di prima, <b>{rest.check.cue}</b>: da {rest.check.before} su {rest.check.beforeTotal} a {rest.check.now} su {rest.check.total} ripetizioni · <b>{rest.check.trend > 0 ? 'migliorato' : rest.check.trend < 0 ? 'peggiorato' : 'uguale'}</b>.</p>}
        {rest?.focus && <div className="mma-train-path">
          <p>Da sistemare: <b>{rest.focus.cue}</b> · in {rest.focus.n} ripetizioni su {rest.focus.total}{rest.focus.measure ? ` · l’ultima: ${rest.focus.measure}` : ''}.</p>
          {rest.focus.why && <p>Perché: {rest.focus.why}</p>}
          {rest.focus.drill && <p>Nel riposo, 60 secondi: {rest.focus.drill}</p>}
          <p>Prossima serie, pensa solo a: <b>{rest.focus.cue}</b>.</p>
        </div>}
        {torso && speedLog && <>
          <ul className="mma-train-numbers">{Object.entries(speedLog.byMove).map(([id, m]) => <li key={id}><b>{MOVES[id]?.name || id}</b> mediana circa {Math.round(toKmh(m.median, torso.cm))} km/h · grado {speedRank(id, m.median)} · {m.n} colpi</li>)}</ul>
          <p className="mma-train-note">Gradi: confronto con 944 colpi di atleti ripresi allo stesso modo (S = più veloce del 90%). Il singolo colpo balla di circa il 27%: conta la mediana. A 30 fotogrammi al secondo la camera legge più basso dei sensori degli studi.</p>
        </>}
        {(() => {
          const rank = rankOf(pathRef.current), open = unlockedMoves(pathRef.current);
          return <div className="mma-train-path">
            <p>Grado: <b>{rank.name}</b> · segreti imparati <b>{rank.learned}</b>{rank.next ? ` · prossimo grado (${rank.next.name}) a ${rank.next.min}` : ''}{pathRef.current.pending ? ` · in prova: ${MOVES[pathRef.current.pending.id]?.name || ARM_FOCUS_NAMES[pathRef.current.pending.id]}` : ''}</p>
            {open.map((m) => <p key={m.id} className="mma-train-secret"><b>Mossa segreta · {MOVES[m.id]?.name}</b>{m.text} Allenala nella combo «{COMBOS.find((c) => c.id === m.combo)?.name || m.combo}».</p>)}
          </div>;
        })()}
        {trainOn && results.some((r) => r.train) && <div className="mma-train-votes" role="group" aria-label="Il coach ha capito le ripetizioni?">
          <p className="mma-train-note">Ha capito? Vota le ripetizioni che non hai votato prima. Accanto al numero c’è quello che ho visto.</p>
          {results.map((r, i) => r.train && <div key={r.rep} className="mma-train-vote">
            <span><b>{i + 1}</b> {r.seen.length ? r.seen.join(' · ') : 'nessun colpo'}</span>
            <button className="up" aria-label={`Ripetizione ${i + 1}: ha capito`} aria-pressed={votes[r.rep]?.ok === true} onClick={() => voteLater(r, true)}><ThumbsUp size={16} /></button>
            <button className="down" aria-label={`Ripetizione ${i + 1}: non ha capito`} aria-pressed={votes[r.rep]?.ok === false} onClick={() => voteLater(r, false)}><ThumbsDown size={16} /></button>
          </div>)}
        </div>}
        <MmaDiaryStatus status={diary}/>
        {trainOn && <ComboReceipt rows={results} delivery={delivery}/>}
        {avg>=80 && <p className="mma-train-note">Combo segnata come imparata.</p>}
        <div className="mma-train-actions"><button onClick={() => { focusRef.current = rest?.focus || null; if (rest?.focus) say(`Pensa solo a: ${rest.focus.cue}.`, voice); setResults([]); setVotes({}); secretsRef.current = []; setPhase('countdown'); setCount(3); }}><RotateCcw size={16} /> Un’altra serie</button><button onClick={close}><Check size={16} /> Fine</button></div>
      </section>}
    </>}

    {teachOpen && <Suspense fallback={null}><MmaTeach initialStance={stance} onClose={() => { setTeachOpen(false); const t = loadTemplates(stance); setTemplates(t); judgeRef.current.setTemplates(t); }} onDone={() => { const t = loadTemplates(stance); setTemplates(t); judgeRef.current.setTemplates(t); }} /></Suspense>}
    {replay && <div className="mma-train-replay" role="dialog" aria-label="Replay al rallentatore">
      <header><strong>Replay · rallentatore</strong><button className="mma-combo-icon" onClick={() => setReplay(null)} aria-label="Chiudi replay"><X size={18} /></button></header>
      {!replay.frameReview && <MmaMotionReplay replay={replay} startIndex={replay.startIndex} combo={combo} stance={stance} mirrored={mirrored}/>}
      {archive.error && <p role="alert">{archive.error}</p>}
      {replay.frameReview && <MmaFrameReview key={replay.frameReview.id} rep={replay.frameReview} stance={stance} onClose={()=>setReplay(null)} />}
      <ul>{replay.moves.map((mv, i) => <li key={i} className={`st-${mv.status}`}><b>{MOVES[mv.id].name}</b>{mv.status === 'missing' ? ' — non visto' : mv.status === 'guided' ? ' — guidato' : ` — ${mv.score}/100`}{mv.issues.slice(0, 2).map((it) => <span key={it.key}>{it.text}</span>)}</li>)}</ul>
    </div>}
  </div>, document.body);
}

function ComboReceipt({rows,delivery}) {
  const states=rows.map(row=>delivery[row.rep]);
  const confirmed=states.filter(s=>s==='confirmed').length;
  const pending=states.includes('queued');
  const warning=states.includes('volatile') || rows.some(row=>!row.train) || !readChatId();
  return <div className="mma-combo-receipt" role={warning?'alert':'status'}>
    <span>Registro dei movimenti · {confirmed}/{rows.length} confermati nel cloud</span>
    {warning ? <span>Salvataggio incompleto. Verifica spazio, profilo e connessione prima di chiudere.</span>
      : pending ? <span>In attesa di invio sul dispositivo. Riprovo appena possibile.</span>
      : states.includes('saving') ? <span>Salvataggio in corso…</span>
      : states.includes('saved') ? <span>Salvato sul dispositivo. Attendo la conferma.</span> : null}
    {(pending || warning) && <button type="button" onClick={()=>trainSender.retry()}>Riprova l’invio</button>}
  </div>;
}
