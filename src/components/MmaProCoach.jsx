import MmaDiaryStatus from './MmaDiaryStatus';
import { recordStudioWorkout } from '../utils/trainingLog';
import { reviewTurns } from '../../lib/mmaBodyTurn';
import { createBodyCheck, createVisibilityLog } from '../../lib/mmaFraming';
import MmaBodyCheck, { VisibilityReport } from './MmaBodyCheck';
import MmaTurnReport from './MmaTurnReport';
import MmaPreparationVideo from './MmaPreparationVideo';
import useScreenAwake from '../hooks/useScreenAwake';
import MmaCameraPreview from './MmaCameraPreview';
import React, { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft, ArrowRight, Camera, Check, ChevronRight, HelpCircle, Pause, Play, ShieldCheck, Volume2, VolumeX, X } from 'lucide-react';
import { activeWorkMs, advanceMmaClock, createMmaObserver, initialMmaClock, MMA_CUES, summarizeMmaRound, summarizeMmaSession } from '../../lib/mmaCoachEngine.js';
import { previousComparableSession, readMmaStore, saveMmaReport } from '../../lib/mmaCoachStorage.js';
import { mmaCoaching } from '../data/mmaCoaching';
import { mmaRoundPlans } from '../data/mmaPath';
import useMmaCamera from '../hooks/useMmaCamera';
import { createReadiness, observerPose, readPose } from '../../lib/mmaReadiness.js';
import { createComboJudge, rateGesture, strikeIdFor, visibleGestures } from '../../lib/mmaComboJudge.js';
import { CAMERA_CUES, loadPath, savePath, studioCameraTrial } from '../../lib/mmaSecretPath';
import { MmaExperienceComparison, MmaEffortReview } from './MmaExperienceComparison';
import useRoundCapture from '../hooks/useRoundCapture';
import MmaRoundPanel from './MmaRoundPanel';
import useMmaArchive from '../hooks/useMmaArchive';
import MmaVoiceBookmark from './MmaVoiceBookmark';
import MmaSessionReview from './MmaSessionReview';
import { unflip } from '../../lib/mmaStrikes.js';
import { ARM_STATUS, createArmContinuity, describeCapture, inspectArms } from '../../lib/armVisibility.js';
import { SYNC } from '../../lib/poseView.js';
import { framingSample, JOINT_NAMES } from '../../lib/mmaReviewFocus.js';
import MmaFrameReview from './MmaFrameReview';
import MmaSecretFocus from './MmaSecretFocus';
import MmaStrikeHud from './MmaStrikeHud';
import { readTorsoInfo } from './MmaBag';
import { createStrikeMeter, readSpeed, saveSpeed } from '../../lib/mmaMetrics.js';
import { loadTemplates } from '../../lib/mmaTemplates.js';
import MmaCameraSetup from './MmaCameraSetup';

const MmaTeach = lazy(() => import('./MmaTeach'));
import { MOVES } from '../data/mmaMoves';
import MmaTechnique from './MmaTechnique';
import '../styles/mma-pro.css';

const timeText = ms => `${Math.floor(Math.ceil(ms / 1000) / 60)}:${String(Math.ceil(ms / 1000) % 60).padStart(2, '0')}`;
const emptySignal = { pose: { visible: false }, calibration: 0, calibrated: false, cue: 'framing', stats: {}, hint: '' };
const LOST_PAUSE = 'Non ti vedo più. Rientra nell’inquadratura: riparto da solo.';
const VIDEO_PAUSE = 'Il video si è fermato un attimo. Resta in quadro: riparto da solo.';
const warmupCues = ['Cammina sul posto a ritmo facile, respira e sciogli le spalle.', 'Mobilizza dolcemente spalle e anche, senza cercare l’ampiezza massima.', 'Trova la guardia e fai passi corti in ogni direzione.'];

function readSides(points, judge) {
  if (!judge?.engine.isCalibrated() || ![11,12,23,24].every(i=>points?.[i])) return points;
  return unflip(points, null, judge.engine.order()).points;
}

export default function MmaProCoach({ lesson, onClose }) {
  const archive = useMmaArchive();
  const [reviewing, setReviewing] = useState(null);
  const reviewCam = useRef(null), frameAspect = useRef(1), mirrorRef = useRef(true);
  const bodyRef=useRef(null);
  if (!bodyRef.current) bodyRef.current=createBodyCheck();
  const framingHistory = useRef([]), workSince = useRef(0);
  const recentFrames = useRef([]);
  const continuity = useRef(null);
  if (!continuity.current) continuity.current = createArmContinuity();
  const teaching = mmaCoaching[lesson.id];
  const [view, setView] = useState('setup'), [mode, setMode] = useState('guided');
  const [stance, setStance] = useState(() => readMmaStore().lastSession?.stance === 'southpaw' ? 'southpaw' : 'orthodox');
  const [dose, setDose] = useState(() => {
    if (lesson.weeklyDose) return lesson.weeklyDose;
    const last = readMmaStore().lastSession;
    return last?.effort >= 8 && Date.now() - Date.parse(last.date) < 172800000 ? 'light' : 'standard';
  });
  const [voice, setVoice] = useState(true), [warmedUp, setWarmedUp] = useState(Boolean(lesson.warmedUp));
  const [signal, setSignal] = useState(emptySignal), [clock, setClock] = useState(initialMmaClock);
  const visibilityLog=useRef(null);
  const [diary,setDiary]=useState(null);
  const [paused, setPaused] = useState(''), [report, setReport] = useState(null), [saved, setSaved] = useState(true);
  const [checks, setChecks] = useState([]), [effort, setEffort] = useState(null), [exitPrompt, setExitPrompt] = useState(false);
  const [facing, setFacing] = useState('user');
  mirrorRef.current = facing === 'user';
  const [hit, setHit] = useState(null), [scaleSource, setScaleSource] = useState('stima');
  const [secretFeedback, setSecretFeedback] = useState(() => ({ path: loadPath() }));
  const secretRef = useRef(secretFeedback.path);
  const meterRef = useRef(null);
  const [strike, setStrike] = useState(null), [teachOpen, setTeachOpen] = useState(false), [guardAlert, setGuardAlert] = useState('');
  const guardRef = useRef({ L: null, R: null, at: 0 }), lowGuardTold = useRef(false);
  const judgeRef = useRef(null), readinessRef = useRef(createReadiness()), seenRef = useRef(0), tipRef = useRef({ at: 0, clean: 0 }), hintRef = useRef({ text: '', at: 0 });
  const lostRef = useRef({ paused: false, back: null }), autoStartRef = useRef(false);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const rootRef = useRef(null), observerRef = useRef(createMmaObserver({ lessonId: lesson.id }));
  const live = useRef({}), clockRef = useRef(clock), lastFrame = useRef(0), lastUI = useRef(0), cueSpoken = useRef({ cue: '', at: 0 });
  const roundLog = useRef([]), roundStart = useRef({}), finalized = useRef(false), voiceRef = useRef(voice);
  voiceRef.current = voice;
  const config = { rounds: dose === 'light' ? 2 : lesson.rounds || 3, workMs: dose === 'light' ? 60000 : (lesson.roundSeconds || (lesson.id === 'sprawl' ? 60 : 120)) * 1000, restMs: 60000 };
  live.current = { view, mode, paused, config, stance };
  const speak = useCallback((message, interrupt = false) => {
    if (!voiceRef.current || !window.speechSynthesis) return;
    if (interrupt) window.speechSynthesis.cancel();
    else if (window.speechSynthesis.speaking || window.speechSynthesis.pending) return;
    const speech = new SpeechSynthesisUtterance(message);
    speech.lang = 'it-IT'; speech.rate = 1; speech.volume = .9;
    const italian = window.speechSynthesis.getVoices().find(v => v.lang.startsWith('it'));
    if (italian) speech.voice = italian;
    window.speechSynthesis.speak(speech);
  }, []);
  // colpo finito (giudice 3D): conta, mostra il voto e al massimo una correzione ogni 3,5 s
  const handleStrike = useCallback((g, at) => {
    const rate = rateGesture(g);
    if (g.limb === 'arm' && g.kind !== 'drop') {
      const label = MOVES[strikeIdFor(g)]?.name || (g.S === 'L' ? 'Braccio sinistro' : 'Braccio destro');
      archive.capture({ frames: judgeRef.current.frames().filter(f => f.t >= g.start-180 && f.t <= g.end+80),
        photoAt:reviewCam.current?.photoAt, aspect:frameAspect.current, mirrored:mirrorRef.current,
        round:clockRef.current.round, title:label, gestures:[{g,label,issues:rate?.issues}],
        explanation:g.reason === 'gap' ? 'Lettura interrotta da una perdita di fotogrammi.' : !rate ? 'Il coach non ha identificato questo gesto.' : '' });
    }
    if (!rate) {
      if (g.kind === 'unclear') {
        setHit(null);
        setStrike(prev => ({ name: 'Movimento poco chiaro', score: null, tip: 'Tieni il braccio visibile per tutto il movimento.', n: (prev?.n || 0) + 1 }));
        setSecretFeedback({ path: secretRef.current, trial: 'unreadable' });
      }
      return;
    }
    if (g.reason === 'gap') {
      setHit(null);
      setSecretFeedback({ path: secretRef.current, trial: 'unreadable' });
      setStrike(prev => ({ name: 'Lettura interrotta', score: null, tip: 'Inquadra il braccio per tutto il movimento.', n: (prev?.n || 0) + 1 }));
      return;
    }
    if (rate.id === 'jab' || rate.id === 'cross') observerRef.current.recordPunch(rate.id, at);
    const known = strikeIdFor(g), measured = meterRef.current?.add(g, known);
    if (measured) setHit(measured);
    let focusSpeech;
    if (g.limb === 'arm') {
      const previous = secretRef.current;
      const next = !g.unsure
        ? studioCameraTrial(previous, known, g, rate.issues)
        : { path: previous, trial: 'unreadable' };
      secretRef.current = next.path;
      if (next.path !== previous) savePath(next.path);
      setSecretFeedback(next);
      if (next.trial === 'start') focusSpeech = CAMERA_CUES[next.path.pending.issue];
      else if (next.event?.type === 'applied') focusSpeech = 'Segreto applicato. ' + next.reading;
    }
    // gamba avanti distesa: teep o calcio in cambio di guardia non si distinguono da una camera sola
    const name = g.limb === 'leg' && g.typeSure === false ? 'Calcio con la gamba avanti' : !known && g.limb === 'arm' ? `Braccio ${g.side === 'lead' ? 'avanti' : 'dietro'}` : MOVES[rate.id]?.name || rate.id, first = rate.issues[0], tip = first && (first.measure ? `${first.text} (${first.measure})` : first.text);
    const observed = g.limb !== 'arm' || Boolean(first) || [g.guardRatio, g.elbowAngle, g.rotation].some(Number.isFinite);
    const turns = reviewTurns(judgeRef.current.frames(), g, frameAspect.current);
    visibilityLog.current?.addTurns(turns);
    setStrike(prev => ({ name, turns, score: observed ? rate.score : null, tip: observed ? tip : 'Movimento visto. Misure di postura insufficienti.', n: (prev?.n || 0) + 1 }));
    const now = performance.now();
    if (focusSpeech) { tipRef.current.at = now; speak(focusSpeech); }
    else if (tip && now - tipRef.current.at > 3500) { tipRef.current.at = now; speak(`${name}: ${tip}.`); }
    else if (observed && !tip && ++tipRef.current.clean >= 4 && now - tipRef.current.at > 6000) { tipRef.current = { at: now, clean: 0 }; speak(g.limb === 'arm' && g.guardRatio >= 0.7 ? 'La mano libera è rimasta alta.' : 'Movimento registrato.'); }
  }, [speak, archive.capture]);
  const receiveFrame = useCallback((points, at, aspect, world) => {
    frameAspect.current = aspect;
    const state = live.current;
    const working = state.view === 'session' && clockRef.current.phase === 'work' && !state.paused;
    const recent = performance.now() - at <= SYNC.liveAfter;
    if (!recent) { points = []; world = []; }
    const judge = judgeRef.current;
    const displayed = readSides(points, judge);
    const armStates = inspectArms(displayed, aspect);
    const clearArms = armStates.every(status=>status==='clear');
    if (working && recent) {
      archive.roundSink.current?.({t:at,points:displayed,aspect});
      recentFrames.current.push({t:at,points:displayed,aspect});
      while (recentFrames.current[0].t < at-2000) recentFrames.current.shift();
    }
    const read = readPose(points, world, { aspect, needFeet: lesson.id === 'kick' || Boolean(lesson.phone), sideView: lesson.phone === 'side' });
    const body=bodyRef.current.update(displayed,at,aspect,state.view==='calibrate' && read.ok);
    if (working) visibilityLog.current?.addFrame(body.instant);
    if (at-lastFrame.current > SYNC.liveAfter) {
      judge?.abort(); setHit(null); setStrike(null);
      guardRef.current.L = guardRef.current.R = null;
    }
    const track = working && read.visible && world?.length>=29;
    if (!track) continuity.current.reset();
    const action = track ? continuity.current.update(displayed,armStates,at,world) : 'abort';
    if (action==='restart') judge?.abort();
    let busy = {}, guardNow = null;
    if (state.view === 'calibrate' && judge) {
      // niente pulsante da premere: quando ti vede in guardia per ~1,3 s parte da solo
      readinessRef.current.update(read.ok && Boolean(world?.length) && !body.adjusting, at);
      if (read.ok && world?.length && !body.adjusting) judge.calibrate(world, points, aspect);
      if (readinessRef.current.done && judge.isCalibrated()) {
        observerRef.current.setCalibrated();
        // guardia di partenza bassa (pugni più giù del mento, verso le spalle): un consiglio, una volta sola.
        // Misurata dal naso, non dalla spalla: in guardia la spalla sale e scattava sempre (7 serie su 7).
        // shortcut: 0,3 busti stimato (polso in guardia di Emanuele 0,15-0,20 sotto il naso, spalle 0,20-0,24); ritarare con clip di guardie basse vere
        const g2 = judge.base()?.g2;
        if (clearArms && g2 && !lowGuardTold.current && [g2.L, g2.R].some((v) => v && v[1] > 0.3)) { lowGuardTold.current = true; speak('Consiglio: guardia un po\' bassa. Porta i pugni all\'altezza degli zigomi.'); }
      }
      const now = performance.now();
      const hint=body.adjusting && body.stable ? body.hint : !read.ok ? read.hint : '';
      if (hint && (hint !== hintRef.current.text ? now - hintRef.current.at > 2500 : now - hintRef.current.at > 7000)) {
        hintRef.current = { text:hint, at:now };
        speak(hint, true);
      }
    } else if (track && clearArms && judge?.isCalibrated()) {
      const info = judge.push(world, at, points, aspect);
      if (info) {
        // "sta colpendo" solo per i primi 0,6 s: una mano che resta giù non è un colpo
        const striking = (key) => info.activeKeys.includes(key) && (info.activeAge[key] ?? 0) < 600;
        busy = { [judge.lead]: striking('leadArm'), [judge.rear]: striking('rearArm') };
        guardNow = info;
        // guardia bassa: mano per mano, pugno sotto la linea della spalla per più di 0,7 s di fila
        // (un colpo, anche al corpo, ci resta molto meno)
        const G = guardRef.current, now = performance.now();
        for (const S of ['L', 'R']) {
          const down = info.guardKnown[S] && !info.guard[S];
          G[S] = down ? (G[S] ?? now) : null;
        }
        const late = ['L', 'R'].filter((S) => G[S] != null && now - G[S] > 700);
        const text = late.length === 2 ? 'Mani su!' : late[0] === 'L' ? 'Mano sinistra su!' : late[0] === 'R' ? 'Mano destra su!' : '';
        setGuardAlert((prev) => (prev === text ? prev : text));
        if (text && now - G.at > 3500) { G.at = now; tipRef.current.at = now; speak(text, true); }
        // durante un calcio si aspetta che finisca: le braccia che bilanciano non sono pugni (visibleGestures)
        const kicking = info.activeKeys.some((k) => k.endsWith('Leg'));
        if (info.gestures > seenRef.current && !kicking) { visibleGestures([], judge.gestures().slice(seenRef.current)).forEach(g => handleStrike(g, at)); seenRef.current = info.gestures; }
      }
    } else if (working && action==='abort') judge?.abort();
    if (!guardNow) {
      guardRef.current.L = guardRef.current.R = null;
      setGuardAlert('');
    }
    if (!clearArms && !state.paused && action!=='skip') { setHit(null); setStrike(null); }
    if (!working) setGuardAlert((prev) => (prev ? '' : prev));
    const pose = observerPose(read, points, aspect, busy);
    // la guardia del giudice (calibrata su di te, pugno sopra la spalla) vale più del controllo di partenza
    if (guardNow && pose.visible) {
      for (const side of ['L', 'R']) {
        const arm = pose.arms[side];
        arm.known = Boolean(guardNow.guardKnown[side]);
        if (!arm.known) continue;
        arm.guard = guardNow.guard[side];
        arm.high = arm.guard;
      }
      pose.bothGuard = pose.arms.L.guard && pose.arms.R.guard;
    }
    if (!clearArms && pose.visible) {
      pose.arms.L.known = false; pose.arms.R.known = false;
    }
    const next = observerRef.current.update(points, at, { aspect, active: working, pose });
    if (state.view === 'calibrate') {
      next.calibration = readinessRef.current.progress;
      next.framing = framingSample(points, at, framingHistory.current, armStates);
    }
    next.body = body;
    next.frameTime = at; next.armStates = armStates; next.hint = body.adjusting ? body.hint : read.hint; next.ready = read.ok && Boolean(world?.length) && !body.adjusting;
    lastFrame.current = at;
    if (performance.now() - lastUI.current > 150) { lastUI.current = performance.now(); setSignal(next); }
    // inquadratura persa → pausa; quando ti rivede per 1 s riparte da solo
    if (working && next.lostFor > 2500) { lostRef.current = { paused: true, back: null }; setPaused(LOST_PAUSE); speak('Non ti vedo più. Rientra e riparto da solo.', true); }
    if (state.view === 'session' && [LOST_PAUSE, VIDEO_PAUSE].includes(state.paused) && lostRef.current.paused) {
      if (read.visible) {
        lostRef.current.back ??= at;
        if (at - lostRef.current.back > 1000) { workSince.current = performance.now(); lostRef.current = { paused: false, back: null }; judge?.abort(); setPaused(''); speak('Ti rivedo. Riprendiamo.', true); }
      } else lostRef.current.back = null;
    }
    if (working && clearArms && next.cue !== 'ready' && next.cue !== 'framing' && next.cue !== 'guard' && performance.now() - cueSpoken.current.at > 6500 && performance.now() - tipRef.current.at > 2500) {
      cueSpoken.current = { cue: next.cue, at: performance.now() }; speak(MMA_CUES[next.cue]);
    }
  }, [speak, handleStrike, lesson.id, lesson.phone]);
  const camera = useMmaCamera(receiveFrame, { recordFrame: () => live.current.view === 'session' && clockRef.current.phase === 'work' && !live.current.paused, minInterval: 33, canSwap: () => live.current.view !== 'session' || clockRef.current.phase !== 'work' || Boolean(live.current.paused) });
  const captureRound=useRoundCapture(archive,camera,{
    round:view==='session' && mode==='camera' && !paused && clock.phase==='work' ? clock.round : null,
    elapsed:config.workMs-clockRef.current.remaining,planned:config.workMs,mirrored:facing==='user',
  });
  reviewCam.current = camera;
  const close = useCallback(() => { saveSpeed(meterRef.current?.session()); camera.stop(); window.speechSynthesis?.cancel(); onCloseRef.current(); }, [camera.stop]);
  const requestExit = useCallback(() => {
    if (live.current.view === 'session') { setPaused('Sessione in pausa.'); setExitPrompt(true); }
    else close();
  }, [close]);
  useEffect(() => {
    const previousFocus = document.activeElement;
    const oldOverflow = document.body.style.overflow; document.body.style.overflow = 'hidden';
    rootRef.current?.focus();
    const keys = e => {
      if (e.key === 'Escape') { e.preventDefault(); requestExit(); }
      if (e.key === 'Tab') {
        const focusRoot = rootRef.current.querySelector('.mma-pro-exit') || rootRef.current;
        const nodes = [...focusRoot.querySelectorAll('button:not(:disabled),input:not(:disabled),summary,a[href]')].filter(el => el.getClientRects().length);
        if (!nodes.length) return;
        if (e.shiftKey && (document.activeElement === nodes[0] || document.activeElement === rootRef.current)) { e.preventDefault(); nodes.at(-1).focus(); }
        else if (!e.shiftKey && document.activeElement === nodes.at(-1)) { e.preventDefault(); nodes[0].focus(); }
      }
    };
    document.addEventListener('keydown', keys);
    return () => { document.body.style.overflow = oldOverflow; document.removeEventListener('keydown', keys); window.speechSynthesis?.cancel(); previousFocus?.focus?.(); };
  }, [requestExit]);
  useEffect(() => {
    const visibility = () => {
      if (document.hidden && live.current.view === 'session') { setPaused('App lasciata in background. Riprendi quando sei pronto.'); observerRef.current.resetGesture(); window.speechSynthesis?.cancel(); }
    };
    document.addEventListener('visibilitychange', visibility);
    return () => document.removeEventListener('visibilitychange', visibility);
  }, []);
  useEffect(() => { if (camera.error && camera.status === 'error' && view === 'session') setPaused(camera.error); }, [camera.error, camera.status, view]);
  useEffect(() => {
    if (!paused) return;
    judgeRef.current?.abort();
    observerRef.current.resetGesture();
  }, [paused]);
  useScreenAwake(view === 'calibrate' || (view === 'session' && !paused));
  const completeRound = useCallback((number) => {
    const stats = observerRef.current.snapshot(), before = roundStart.current;
    roundLog.current.push(summarizeMmaRound(stats, before, {
      round: number, mode: live.current.mode, workMs: live.current.config.workMs,
    }));
    roundStart.current = stats;
  }, []);
  const finish = useCallback(() => {
    if (finalized.current) return;
    finalized.current = true;
    const state = live.current;
    const result = summarizeMmaSession(observerRef.current.snapshot(), { lessonId: lesson.id, rounds: state.config.rounds, workMs: state.config.workMs, completed: clockRef.current.completed, mode: state.mode, activeMs: activeWorkMs(clockRef.current, state.config.workMs), stance: state.stance, dose, roundLog: roundLog.current });
    captureRound.finish();
    result.archiveId = archive.session.current?.id;
    archive.update({finished:true, activeMs:result.activeMs, completed:result.completed, rounds:result.rounds, coverage:result.coverage, guard:result.guard});
    setReviewing(null); camera.stop(); window.speechSynthesis?.cancel(); setExitPrompt(false);
    setReport(result); setSaved(saveMmaReport(result));
    setDiary(recordStudioWorkout(result,lesson.title));
    setView('report');
  }, [lesson.id, lesson.title, dose, camera.stop]);
  useEffect(() => {
    if (view !== 'session' || paused) return;
    let last = performance.now();
    const pauseVideo = () => { lostRef.current = { paused: true, back: null }; setPaused(VIDEO_PAUSE); };
    const tick = setInterval(() => {
      const now = performance.now(), delta = now - last; last = now;
      if (document.hidden) return;
      if (delta > 1500) { if (mode === 'camera') pauseVideo(); else setPaused('Il dispositivo si è fermato per un istante. Riprendi quando sei pronto.'); return; }
      const current = clockRef.current;
      if (mode === 'camera' && current.phase === 'work' && now - lastFrame.current > 2000) { pauseVideo(); return; }
      const next = advanceMmaClock(current, delta, config);
      if (current.phase === 'work' && next.phase !== 'work') { captureRound.finish(); completeRound(current.round); observerRef.current.resetGesture(); }
      if (current.phase !== 'work' && next.phase === 'work') {
        if (mode==='camera' && captureRound.enabled) next.remaining=config.workMs;
        workSince.current = now;
        // La taratura resta. Fotogrammi, avvisi e gesti del round
        // precedente non entrano nella prima ripetizione del successivo.
        judgeRef.current?.reset();
        continuity.current.reset();
        seenRef.current = 0;
        recentFrames.current = [];
        setStrike(null);
        setHit(null);
        roundStart.current = observerRef.current.snapshot();
      }
      clockRef.current = next;
      // lo schermo mostra i secondi: ridisegnare tutto il coach dieci volte al secondo non serve
      if (next.phase !== current.phase || next.round !== current.round || timeText(next.remaining) !== timeText(current.remaining)) setClock(next);
      if (next.phase === 'done') finish();
    }, 100);
    return () => clearInterval(tick);
  }, [view, paused, mode, config.rounds, config.workMs, config.restMs, completeRound, finish]);
  useEffect(() => { rootRef.current?.scrollTo({ top: 0 }); }, [view]);
  const spokenPhase = useRef('');
  useEffect(() => {
    if (view !== 'session' || paused) return;
    const key = `${clock.phase}-${clock.round}`;
    if (spokenPhase.current === key) return;
    spokenPhase.current = key;
    if (clock.phase === 'work') speak(`Round ${clock.round}. ${mmaRoundPlans[lesson.id]?.[clock.round - 1] || lesson.focus}`, true);
    if (clock.phase === 'rest') speak('Recupera un minuto. ' + (roundLog.current.at(-1)?.focus || 'Respira lentamente e rilassa le spalle.'), true);
    if (clock.phase === 'countdown') speak('Cinque secondi. Trova la guardia.', true);
    if (clock.phase === 'warmup') speak(warmupCues[0], true);
  }, [clock.phase, clock.round, view, paused, speak, lesson]);
  const warmupIndex = clock.phase === 'warmup' ? Math.min(2, Math.floor((180000 - clock.remaining) / 60000)) : -1;
  useEffect(() => { if (view === 'session' && warmupIndex > 0 && !paused) speak(warmupCues[warmupIndex], true); }, [warmupIndex, view, paused, speak]);
  // pronto in guardia → si parte da solo (niente corsa al telefono per toccare "Inizia")
  useEffect(() => {
    if (view !== 'calibrate' || performance.now()-signal.frameTime > SYNC.liveAfter || !camera.fresh || !signal.ready || !signal.calibrated || !signal.framing?.every(Boolean) || camera.status !== 'ready' || autoStartRef.current) return;
    autoStartRef.current = true;
    begin('camera');
  });
  const freshTracking = () => {
    continuity.current.reset(); bodyRef.current.reset(); framingHistory.current = []; recentFrames.current = [];
    observerRef.current = createMmaObserver({ lessonId: lesson.id, lead: stance === 'southpaw' ? 'R' : 'L', external: true });
    saveSpeed(meterRef.current?.session());
    const scale = readTorsoInfo();
    meterRef.current = createStrikeMeter({ torsoCm: scale.cm, records: readSpeed() }); setScaleSource(scale.source); setHit(null);
    judgeRef.current = createComboJudge({ stance, templates: loadTemplates(stance) }); readinessRef.current.reset(); guardRef.current = { L: null, R: null, at: 0 }; setGuardAlert(''); seenRef.current = 0; autoStartRef.current = false;
    secretRef.current = loadPath(); setSecretFeedback({ path: secretRef.current });
    setSignal(emptySignal); setStrike(null);
  };
  const enterCamera = () => {
    try { const u = new SpeechSynthesisUtterance(' '); u.volume = 0; window.speechSynthesis?.speak(u); } catch { /* sblocca la voce su iPhone */ }
    freshTracking(); setMode('camera'); setView('calibrate'); speak('Appoggia il telefono, allontanati e mettiti in guardia. Parto da solo appena ti vedo.', true); camera.start(facing);
  };
  const begin = chosenMode => {
    archive.begin(lesson.title, chosenMode, {exerciseId:lesson.id, cameraView:lesson.phone || null}); setReviewing(null);
    setEffort(null); setChecks([]);
    if (chosenMode === 'guided') { camera.stop(); observerRef.current = createMmaObserver({ lessonId: lesson.id }); }
    lostRef.current = { paused: false, back: null };
    visibilityLog.current=chosenMode==='camera' ? createVisibilityLog() : null;
    setMode(chosenMode); setPaused(''); finalized.current = false; roundLog.current = []; roundStart.current = {};
    const start = warmedUp ? initialMmaClock() : { phase: 'warmup', round: 1, remaining: 180000, completed: 0 };
    clockRef.current = start; setClock(start); setView('session');
    speak(`${chosenMode === 'camera' ? 'Ti vedo. ' : ''}${warmedUp ? 'Preparati. Cinque secondi.' : warmupCues[0]}`, true);
  };
  const togglePauseForReview = () => {
    lostRef.current = {paused:false,back:null}; judgeRef.current?.abort();
    observerRef.current.resetGesture(); setPaused('Replay in pausa.'); window.speechSynthesis?.cancel();
  };
  async function saveWindow(bookmarked) {
    if (live.current.paused || clockRef.current.phase !== 'work') return null;
    const judge = judgeRef.current;
    const now = performance.now(), start = Math.max(now - 2000, workSince.current);
    const judged = new Map((judge?.frames() || []).filter(f=>f.t>=start).map(f=>[f.t,f]));
    const frames = recentFrames.current.filter(f=>f.t>=start && f.aspect===frameAspect.current).map(f=>judged.get(f.t) || f);
    if (!frames.length) return null;
    const end = frames.at(-1).t;
    const gestures = visibleGestures([], judge.gestures().filter(g => g.start >= frames[0].t && g.end <= end && g.limb === 'arm'))
      .map(g => ({g, label:MOVES[strikeIdFor(g)]?.name || 'Movimento del braccio', issues:rateGesture(g)?.issues || []}));
    return archive.capture({frames, bookmarked, gestures, round:clockRef.current.round, photoAt:camera.photoAt,
      aspect:frameAspect.current, mirrored:mirrorRef.current, title:'Sequenza scelta da te',
      explanation:(gestures.length ? 'Gesti riconosciuti nella finestra scelta. ' : 'Il coach non ha identificato il movimento. ') + describeCapture(frames,frameAspect.current)});
  }
  const togglePause = () => {
    setReviewing(null);
    observerRef.current.resetGesture(); judgeRef.current?.abort(); lostRef.current = { paused: false, back: null };
    if (!paused) { setPaused('Prenditi il tempo che serve.'); window.speechSynthesis?.cancel(); }
    else { workSince.current = performance.now(); setPaused(''); speak('Riprendi con controllo.', true); }
  };
  const updateReflection = (nextChecks, nextEffort) => {
    setChecks(nextChecks); setEffort(nextEffort);
    const next = { ...report, selfCheck: nextChecks, effort: nextEffort };
    archive.update({effort:nextEffort}); setReport(next); setSaved(saveMmaReport(next));
  };
  const punchLesson = ['jab','cross','one-two','defense','tactics','rounds'].includes(lesson.id);
  const canResume = mode !== 'camera' || (camera.status === 'ready' && camera.fresh && signal.pose.visible);
  const history = report ? readMmaStore().history : null;
  const prior = previousComparableSession(report, history, 'guard');
  const readyCamera = camera.status === 'ready';
  const showTracking = readyCamera && camera.fresh && performance.now()-signal.frameTime <= SYNC.liveAfter && signal.pose.visible;
  const cameraHint = camera.status === 'permission' ? 'Attendo il permesso' :
    camera.status === 'loading' ? camera.loadingHint : !readyCamera ? 'Camera non disponibile' :
    !camera.fresh ? 'Attendo il video' : !showTracking ? 'Rientra nell’inquadratura' :
    !signal.body?.stable ? 'Controllo la posa…' : signal.body.hint ? 'Lettura parziale' : 'Corpo in quadro';
  const armsReadable = showTracking && signal.armStates?.every(s=>s==='clear');
  const readingHint = mode === 'camera' && !armsReadable && (!showTracking ? 'Attendo un’immagine leggibile.' :
    signal.armStates?.includes('overlap') ? 'I lati si sovrappongono. Prova a spostare il telefono di lato.' : 'Lettura parziale. Controlla i punti del braccio indicati qui sotto.');
  const activeCue = paused || readingHint || (mode === 'camera' && guardAlert ? `${guardAlert} Pugni sopra la linea delle spalle, vicino al viso.` : null) || (mode === 'guided' ? 'Segui la consegna del round, al tuo ritmo.' : !signal.pose.visible ? MMA_CUES.framing : teaching.guidedOnly || ['kick'].includes(lesson.id) ? 'Esegui con controllo. Questa tecnica richiede una verifica umana.' : MMA_CUES[signal.cue]);
  const phaseLabel = { warmup: 'RISCALDAMENTO', countdown: 'PREPARATI', work: `ROUND ${clock.round}`, rest: `RECUPERO / POI ROUND ${clock.round}`, done: 'COMPLETATO' }[clock.phase];
  const roundCue = clock.phase === 'warmup' ? warmupCues[warmupIndex] : clock.phase === 'rest' ? (roundLog.current.at(-1)?.focus || '') + ' Prossimo round: ' + (mmaRoundPlans[lesson.id]?.[clock.round - 1] || lesson.focus) : mmaRoundPlans[lesson.id]?.[clock.round - 1] || lesson.focus;
  return createPortal(<div className={`mma-pro mma-pro--${view}`} role="dialog" aria-modal="true" aria-labelledby="mma-pro-title" ref={rootRef} tabIndex={-1}>
    <div className="mma-pro-shell">
      <header className="mma-pro-header"><button className="mma-pro-icon" onClick={requestExit} aria-label="Chiudi Coach Studio"><ArrowLeft size={19} /></button><div><small>SHADOW / COACH STUDIO</small><span>Il tuo angolo. Una correzione alla volta.</span></div><button className={`mma-pro-icon ${voice ? 'on' : ''}`} aria-label={voice ? 'Disattiva voce del coach' : 'Attiva voce del coach'} aria-pressed={voice} onClick={() => { setVoice(v => !v); window.speechSynthesis?.cancel(); }} >{voice ? <Volume2 size={18} /> : <VolumeX size={18} />}</button></header>
      {archive.error && <p role="alert">{archive.error}</p>}
      {mode==='camera' && view!=='setup' && <MmaRoundPanel capture={captureRound}/>}
      <div className="mma-pro-heading"><div><span className="mma-pro-eyebrow">{teaching.tag}</span><h1 id="mma-pro-title">{view === 'report' ? 'Porta avanti questo.' : lesson.title}</h1></div><span className="mma-pro-pill"><ShieldCheck size={13} />{view === 'setup' ? 'TECNICA / CONTROLLO' : mode === 'camera' ? 'ANALISI LOCALE' : 'GUIDA A ROUND'}</span></div>
      {view === 'report' ? <div className="mma-pro-report">
        <section className="mma-pro-report-lead"><span className="mma-pro-eyebrow">{report.completed === report.rounds ? 'SESSIONE TERMINATA' : 'SESSIONE INTERROTTA'}</span><h2>{report.focus}</h2><p>{report.completed}/{report.rounds} round completati · {timeText(report.activeMs)} di lavoro{report.mode === 'camera' ? ` · ${report.coverage}% del lavoro osservato` : ' · senza valutazione della camera'}</p></section>
        <div className="mma-pro-report-metrics"><div><small>TEMPO OSSERVATO</small><strong>{report.mode === 'camera' ? timeText(report.observedMs) : '—'}</strong><span>fotogrammi utilizzabili</span></div><div><small>MANO LIBERA ALTA</small><strong>{report.guard == null ? '—' : `${report.guard}%`}</strong><span>del tempo osservabile{prior?.guard != null && report.guard != null ? ` · ${report.guard - prior.guard >= 0 ? '+' : ''}${report.guard - prior.guard} punti vs ultima seduta comparabile` : ''}</span></div>{punchLesson && <div><small>{lesson.id === 'one-two' ? 'SEQUENZE 1–2' : 'CICLI COMPLETI'}</small><strong>{report.enough ? lesson.id === 'one-two' ? report.combinations : report.jab + report.cross : '—'}</strong><span>estensione + ritorno visibili</span></div>}</div>
        <MmaDiaryStatus status={diary}/>
        <VisibilityReport rows={visibilityLog.current?.report()}/>
        {report.feetCoverage != null && <p>Entrambe le caviglie visibili per il {report.feetCoverage}% del tempo osservato.</p>}
        {report.roundLog.length > 0 && <section className="mma-pro-card"><h3>Round per round</h3>{report.roundLog.map(row => <div className="mma-pro-round-result" key={row.round}><b>0{row.round}</b><span>{report.mode === 'camera' ? `${timeText(row.observedMs)} osservati` : 'Pratica guidata'}</span>{punchLesson && report.mode === 'camera' && <span>{row.jab} jab · {row.cross} cross</span>}{row.focus && <span>{row.focus}</span>}<Check size={15} /></div>)}</section>}
        <section className="mma-pro-card"><span className="mma-pro-eyebrow">LA TUA VALUTAZIONE</span><h3>Cosa sei riuscito a controllare?</h3><p>Questi aspetti completano ciò che la camera può vedere.</p><div className="mma-pro-checks">{teaching.checklist.map((text, index) => <label key={text}><input type="checkbox" checked={checks.includes(index)} onChange={() => updateReflection(checks.includes(index) ? checks.filter(i => i !== index) : [...checks,index], effort)} /><span>{text}</span></label>)}</div></section>
        <MmaSessionReview sessionId={report.archiveId} latest={archive.latest} revision={reviewing?.id} onOpen={setReviewing}/>
        {archive.latest && <button className="mma-pro-secondary" onClick={()=>setReviewing(archive.latest)}>Rivedi ultima ripetizione</button>}
        {reviewing && <MmaFrameReview key={reviewing.id} rep={reviewing} onClose={()=>setReviewing(null)} />}
        <MmaEffortReview report={report} prior={previousComparableSession(report, history, 'effort')} onChange={n => updateReflection(checks, n)} />
        <MmaExperienceComparison />
        <p className="mma-pro-note">{saved ? 'Riepilogo salvato sul dispositivo.' : 'Memoria del browser piena o non disponibile: il riepilogo non è stato salvato.'} Le misure sono stime visive, non un voto sulla tua abilità MMA.</p>
        <button className="mma-pro-primary" onClick={close}>Torna al percorso <ArrowRight size={17} /></button>
      </div> : <div className="mma-pro-workspace">
        <section className="mma-pro-visual">
          {mode === 'camera' && view !== 'setup' ? <>
            <div className="mma-capture-line">
              <div className={`mma-pro-tracking ${showTracking && signal.body?.stable && !signal.body.hint ? 'good' : ''}`}>
                <i/>{cameraHint}
                {readyCamera && camera.profile && <em className="mma-pro-precision">{camera.profile.model === 'full' ? 'Full' : 'Lite'}</em>}
              </div>
              {view==='session' && <div className="mma-live-clock">
                <span>{paused ? 'Pausa' : clock.phase==='rest' ? 'RECUPERO' : phaseLabel} · <b>{timeText(clock.remaining)}</b></span>
                <button aria-label={paused?'Riprendi il timer':'Metti in pausa il timer'} disabled={Boolean(paused) && !canResume} onClick={togglePause}>
                  {paused?<Play size={18}/>:<Pause size={18}/>}
                </button>
              </div>}
            </div>
            <div className="mma-pro-camera">
              <MmaCameraPreview camera={camera} mirrored={facing === 'user'} onReconnect={()=>camera.start(facing)} quiet/>
              <canvas ref={camera.canvasRef} style={{transform:facing==='user'?'scaleX(-1)':undefined}}/>
              {view==='session' && armsReadable && strike && <div key={strike.n} className={`mma-live-label ${strike.score == null ? 'unclear' : strike.tip ? 'fix' : ''}`}>{strike.score == null ? '?' : strike.name}</div>}
            </div>
            <MmaBodyCheck reading={signal.body} fresh={showTracking} showHint={view==='session' && !paused}/>
            {view==='calibrate' && <div className="mma-pro-calibration" role="status">
              <strong>{camera.fresh && signal.ready && signal.calibrated ? (signal.framing?.every(Boolean) ? 'Ti vedo. Si parte!' : 'Controlla i punti visibili') : signal.hint || 'Mettiti in guardia davanti al telefono.'}</strong>
              <div role="progressbar" aria-label="Preparazione inquadratura" aria-valuenow={Math.round(signal.calibration * 100)} aria-valuemin={0} aria-valuemax={100}><i style={{width:`${signal.calibration*100}%`}}/></div>
            </div>}
          </> : <MmaTechnique kind={teaching.demo} steps={teaching.steps} stance={stance} compact={view==='session'}/>}
          {view === 'session' && <div className={`mma-pro-correction ${paused ? 'paused' : ''}`} role="status"><small>{paused ? 'PAUSA' : mode === 'guided' ? 'FOCUS' : 'IL COACH OSSERVA'}</small><strong>{activeCue}</strong>{mode === 'camera' && punchLesson && <span>{signal.stats.jab || 0} jab · {signal.stats.cross || 0} cross{lesson.id === 'one-two' ? ` · ${signal.stats.combos || 0} sequenze 1–2` : ''}</span>}{mode === 'camera' && armsReadable && strike && <div className={`mma-pro-strike ${strike.tip ? 'fix' : 'clean'}`} key={strike.n} aria-live="polite"><b>{strike.name}</b><i>{strike.score}</i><small>{strike.tip || 'Movimento registrato'}</small></div>}</div>}
          {view==='session' && mode==='camera' && hit && (armsReadable || paused) && <MmaStrikeHud hit={hit} source={scaleSource} onInspect={() => { if (!paused && clock.phase==='work') togglePauseForReview(); }}/>}
          {view==='session' && mode==='camera' && <section className="mma-framing-check" aria-label="Lettura della camera">
            <h3>Punti osservati in diretta</h3>
            {showTracking && signal.armStates ? ['Sinistro','Destro'].map((side,n)=><p key={side}><b>{side}</b> · {JOINT_NAMES.map((name,i)=>name+' ('+ARM_STATUS[signal.armStates[n*3+i]]+')').join(' · ')}</p>) : <p>In attesa di un fotogramma leggibile.</p>}
            {strike?.turns && <MmaTurnReport name={'Ultimo gesto · '+strike.name} turns={strike.turns}/>}
          </section>}
          {view !== 'session' && <div className="mma-pro-observation"><ShieldCheck size={18} /><div><strong>Cosa osserviamo</strong><p>{teaching.measured}</p></div></div>}
        </section>
        <aside className="mma-pro-controls">
          {!teaching.guidedOnly && (view === 'setup' || mode === 'camera') && <MmaVoiceBookmark canMark={view==='session' && clock.phase==='work' && !paused} onMark={()=>saveWindow(true)}/>}
          {view === 'setup' && <>
            {!teaching.guidedOnly && <MmaRoundPanel capture={captureRound} setup/>}
            <section><span className="mma-pro-eyebrow">L’OBIETTIVO DI OGGI</span><h2>{teaching.objective}</h2></section>
            <MmaPreparationVideo lowerBody={lesson.id === 'kick'}/>
            <MmaExperienceComparison />
            <fieldset className="mma-pro-choice"><legend>La tua guardia</legend><div>{[['orthodox','Sinistro avanti','Guardia destra'],['southpaw','Destro avanti','Guardia mancina']].map(([value,label,note]) => <button key={value} aria-pressed={stance === value} onClick={() => setStance(value)}><strong>{label}</strong><small>{note}</small></button>)}</div></fieldset>
            {lesson.weeklyDose ? <p className="mma-pro-note">Seduta {dose === 'light' ? 'leggera' : 'in programma'} · {config.rounds} × {timeText(config.workMs)} · recupero {timeText(config.restMs)}</p> :
              <fieldset className="mma-pro-choice"><legend>La sessione di oggi</legend><div>{[['standard','Completa',`${lesson.rounds || 3} round tecnici`],['light','Breve','2 × 1 min · recupero 1 min']].map(([value,label,note]) => <button key={value} aria-pressed={dose === value} onClick={() => setDose(value)}><strong>{label}</strong><small>{note}</small></button>)}</div></fieldset>}
            <div className="mma-pro-plan">{Array.from({ length: config.rounds }, (_, i) => <div key={i}><b>0{i+1}</b><span>{mmaRoundPlans[lesson.id]?.[i] || lesson.focus}</span><small>{timeText(config.workMs)}</small></div>)}</div>
            <label className="mma-pro-warmed"><input type="checkbox" checked={warmedUp} onChange={e => setWarmedUp(e.target.checked)} />Ho già fatto riscaldamento</label>
            <p className="mma-pro-note">{warmedUp ? '5 secondi di preparazione, poi il primo round.' : 'Iniziamo con 3 minuti di riscaldamento guidato.'} 60 secondi di recupero fra i round.</p>
            {/* i colpi si leggono bene solo dopo l'insegnamento: per le lezioni di pugni è il primo passo */}
            {!teaching.guidedOnly && punchLesson && !loadTemplates(stance) && <button className="mma-pro-primary" onClick={() => setTeachOpen(true)}>🎓 Prima insegna i tuoi colpi (2 min) <ArrowRight size={17} /></button>}
            {!teaching.guidedOnly && <button className={punchLesson && !loadTemplates(stance) ? 'mma-pro-secondary' : 'mma-pro-primary'} onClick={enterCamera}><Camera size={18} />{punchLesson && !loadTemplates(stance) ? 'Prepara la fotocamera · meno preciso' : 'Prepara la fotocamera'} <ArrowRight size={17} /></button>}
            {!teaching.guidedOnly && (loadTemplates(stance) || !punchLesson) && <button className="mma-pro-secondary" onClick={() => setTeachOpen(true)}>🎓 {loadTemplates(stance) ? 'Rifai: insegna i tuoi colpi' : 'Insegna i tuoi colpi al coach (2 min)'}</button>}
            <button className={teaching.guidedOnly ? 'mma-pro-primary' : 'mma-pro-secondary'} onClick={() => begin('guided')}><Play size={16} />{teaching.guidedOnly ? 'Inizia la guida a round' : 'Allenati senza fotocamera'}</button>
            <p className="mma-pro-privacy">Puoi rivedere i fotogrammi sul telefono e salvarli attivando il Cloud personale. Con il registro allenamenti attivo il coach riceve i riepiloghi sul profilo collegato. Il riconoscimento richiede il download iniziale del modello.</p>
          </>}
          {view === 'calibrate' && <>
            <span className="mma-pro-eyebrow">PRIMA DI COMINCIARE</span><h2>Metti il coach nella posizione giusta.</h2><MmaCameraSetup stance={stance} compact /><ol className="mma-pro-placement"><li>Telefono fermo, all’altezza del petto, <b>{lesson.phone === 'front' ? 'davanti a te' : 'di lato'}</b>, a 2 metri.</li><li><b>Colpisci davanti a te, non verso il telefono</b>: il pugno che arriva dritto alla camera non si vede.</li><li>Luce davanti a te, niente controluce.</li><li>Di profilo puoi leggere il gomito in gradi e la variazione della distanza tra le anche in percentuale del busto.</li></ol>
            <section className="mma-framing-check"><h3>Visibilità delle braccia</h3>
              {camera.fresh && signal.framing ? ['Sinistro','Destro'].map((side,n)=>{
                const missing=JOINT_NAMES.filter((_,i)=>!signal.framing[n*3+i]);
                return <p key={side}>{side} · {missing.length ? 'Lettura intermittente: '+missing.join(', ').toLowerCase() : 'Tre punti visibili'}</p>;
              }) : <p>Attendo una breve sequenza di fotogrammi.</p>}
              {camera.fresh && signal.framing?.includes(false) && <p>Sposta leggermente il telefono per separare le braccia nell’immagine.</p>}
            </section>
            {camera.error && <p role="alert" className="mma-pro-error">{camera.error}</p>}
            <button className="mma-pro-primary" disabled={!signal.calibrated || !signal.ready || !camera.fresh || !readyCamera} onClick={() => begin('camera')}>Inizia la sessione <Play size={16} /></button>
            <p className="mma-pro-note">Quando vedo le braccia e la posa è stabile parto da solo. Se i piedi sono poco visibili, ti lascio qualche secondo per sistemare l’inquadratura. Puoi poi partire con i punti disponibili.</p>
            <div className="mma-pro-inline-actions"><button onClick={() => { freshTracking(); camera.start(facing); }}>Riprova camera</button><button onClick={() => { const next = facing === 'user' ? 'environment' : 'user'; setFacing(next); freshTracking(); camera.start(next); }}>Cambia camera</button></div>
            <button className="mma-pro-secondary" onClick={() => begin('guided')}>Continua senza fotocamera</button><button className="mma-pro-text" onClick={() => { camera.stop(); setView('setup'); }}>Modifica la sessione</button>
          </>}
          {view === 'session' && <>
            {mode === 'camera' && <>
              <button className="mma-pro-secondary" disabled={!archive.latest} onClick={()=>{togglePauseForReview();setReviewing(archive.latest);}}>Ferma e rivedi la ripetizione</button>
              <button className="mma-pro-secondary" onClick={async ()=>{
                const r = await saveWindow(false);
                if (r && live.current.view==='session') { togglePauseForReview(); setReviewing(r); }
              }} disabled={Boolean(paused) || clock.phase!=='work' || !recentFrames.current.length}>Ferma gli ultimi 2 secondi</button>
              {clock.phase==='work' && !reviewing && <small>Usa il segnalibro per ritrovare subito un passaggio.</small>}
              {clock.phase==='rest' && <MmaSessionReview sessionId={archive.session.current?.id} latest={archive.latest} round={clock.completed} onOpen={r=>{togglePauseForReview();setReviewing(r);}}/>}
              {reviewing && <MmaFrameReview key={reviewing.id} rep={reviewing} onClose={()=>setReviewing(null)}/>}
            </>}
            <div className="mma-pro-round-dots">{Array.from({ length: config.rounds },(_, i) => <span className={i < clock.completed ? 'done' : i + 1 === clock.round ? 'current' : ''} key={i}>{i < clock.completed ? <Check size={12} /> : String(i + 1).padStart(2,'0')}</span>)}<small>{clock.completed}/{config.rounds} COMPLETATI</small></div>
            <div className={`mma-pro-clock ${clock.phase === 'rest' ? 'rest' : ''}`}><small>{paused ? 'IN PAUSA' : phaseLabel}</small><strong>{timeText(clock.remaining)}</strong><div><i style={{ width: `${Math.max(0,Math.min(100,clock.remaining / (clock.phase === 'warmup' ? 180000 : clock.phase === 'work' ? config.workMs : clock.phase === 'rest' ? config.restMs : 5000) * 100))}%` }} /></div></div>
            {mode === 'camera' && <MmaSecretFocus pending={secretFeedback.path.pending}
              trial={secretFeedback.trial} reading={secretFeedback.reading} event={secretFeedback.event} onClear={() => {
                const path = { ...secretRef.current, pending: null };
                secretRef.current = path; savePath(path); setSecretFeedback({ path });
              }} />}
            <div className="mma-pro-current-drill"><small>LA CONSEGNA</small><h2>{roundCue}</h2></div>
            <button className="mma-pro-primary" disabled={Boolean(paused) && !canResume} onClick={togglePause}>{paused ? <Play size={17} /> : <Pause size={17} />}{paused ? 'Riprendi' : 'Pausa'}</button>
            {paused && mode === 'camera' && !canResume && <button className="mma-pro-secondary" onClick={() => { camera.start(facing); }}>Riapri la fotocamera</button>}
            <button className="mma-pro-text" onClick={() => { setPaused('Sessione in pausa.'); setExitPrompt(true); }}>Termina e salva il riepilogo</button>
            <p className="mma-pro-note">{mode === 'camera' ? 'Se esci dal quadro, il timer si ferma dopo pochi secondi. Riparte quando torni visibile.' : 'La guida scandisce il lavoro. Nessuna valutazione automatica della tecnica.'}</p>
          </>}
        </aside>
      </div>}
      <details className="mma-pro-method"><summary><HelpCircle size={14} /> Metodo e limiti del Coach <ChevronRight size={13} /></summary><p>Le basi di guardia e pugni fanno riferimento ai <a href="https://www.englandboxing.org/wp-content/uploads/2022/03/EB_Boxing-Coaching-Handbook-Part-1_v8-002.pdf" target="_blank" rel="noreferrer">manuali England Boxing</a>. Il rilevamento usa <a href="https://developers.google.com/edge/mediapipe/solutions/vision/pose_landmarker/web_js" target="_blank" rel="noreferrer">MediaPipe Pose Landmarker</a>. Le nostre regole di lettura dei movimenti sono euristiche e non sono state validate come valutazione professionale. Lavora lentamente: occlusioni, prospettiva e velocità possono far perdere colpi. Sparring, clinch e grappling richiedono un istruttore.</p></details>
    </div>
    {teachOpen && <Suspense fallback={null}><MmaTeach initialStance={stance} onClose={() => { setTeachOpen(false); if (judgeRef.current) judgeRef.current.setTemplates(loadTemplates(stance)); }} /></Suspense>}
    {exitPrompt && <div className="mma-pro-exit" role="alertdialog" aria-label="Termina sessione"><div><span className="mma-pro-eyebrow">SESSIONE IN PAUSA</span><h2>Chiudiamo qui?</h2><p>Salvo il lavoro effettivamente completato. Puoi ripartire dalla stessa lezione la prossima volta.</p><button className="mma-pro-primary" autoFocus onClick={finish}>Salva e termina</button><button className="mma-pro-secondary" onClick={() => setExitPrompt(false)}>Resta nella sessione</button><button className="mma-pro-text" onClick={close}>Scarta senza salvare</button></div></div>}
  </div>, document.body);
}
