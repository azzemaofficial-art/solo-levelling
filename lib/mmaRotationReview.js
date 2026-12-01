import { CLIP_JOINTS } from './mmaClips.js';

export const ROTATION_JOINT = 'Rotazione del busto';
export const ROTATION_CHOICES = { matches: 'La lettura mi torna', differs: 'Vedo un movimento diverso', unclear: 'Il video è poco chiaro' };
export const ROTATION_CAUSES = { covered:'Una spalla o un’anca era coperta', camera:'Il telefono si è mosso', gap:'Il video è andato a scatti' };
export const ROTATION_MOVEMENTS = { cross:'Cross (diretto)', single:'Altro colpo singolo', combo:'Sequenza di una combo', mat:'Movimento sul tappeto' };
const core = [11, 12, 23, 24].map(id => CLIP_JOINTS.indexOf(id));
const names = ['della spalla sinistra', 'della spalla destra', 'dell’anca sinistra', 'dell’anca destra'];
const gapLimit = 150;
const minSpan = 120;
const maxSpan = 600;

// Coordinates and distances refer to the image plane of the saved replay.
export function torsoProjection(frame, aspect) {
  const points = core.map(i => frame?.points?.[i]);
  const missing = points.findIndex(p => !p || !(p[2] >= 65 && p[0] > 0 && p[0] < 1000 && p[1] > 0 && p[1] < 1000));
  if (missing >= 0) return { state: 'hidden', text: 'Il punto ' + names[missing] + ' è incerto o fuori quadro.' };
  if (!Number.isFinite(aspect) || aspect <= 0) return { state: 'scale', text: 'Mancano le proporzioni dell’immagine.' };
  const [a,b,c,d] = points;
  const torso = Math.hypot((a[0]+b[0]-c[0]-d[0])*aspect, a[1]+b[1]-c[1]-d[1])/2;
  if (torso < 40) return { state: 'scale', text: 'Il busto occupa troppo poco spazio per confrontare i punti.' };
  const distance = (p,q) => Math.hypot((p[0]-q[0])*aspect, p[1]-q[1]);
  if (Math.min(distance(a,b), distance(c,d)) < torso*.1)
    return { state: 'overlap', text: 'I punti dei due lati si sovrappongono sullo schermo.' };
  return { state: 'clear', points, shoulderWidth: Math.abs(a[0]-b[0])*aspect/torso, hipWidth: Math.abs(c[0]-d[0])*aspect/torso };
}

export function rotationAt(frames, index, aspect) {
  const end = frames[index];
  const last = torsoProjection(end, aspect);
  if (last.state !== 'clear') return last;
  let first = last, start = index;
  let reason = 'Servono almeno tre fotogrammi leggibili distribuiti su 120 ms.';
  while (start > 0 && end.t - frames[start-1].t <= maxSpan) {
    const gap = frames[start].t - frames[start-1].t;
    if (!(gap > 0 && gap <= gapLimit)) { reason = 'Il campionamento si interrompe prima di questo fotogramma.'; break; }
    const prev = torsoProjection(frames[start-1], aspect);
    if (prev.state !== 'clear') { reason = prev.text; break; }
    first = prev;
    start--;
  }
  if (index - start < 2 || end.t - frames[start].t < minSpan) return { state: 'short', text: reason, points: last.points };
  return { state: 'clear', start, end: index, fromMs: frames[start].t, toMs: end.t, points: last.points,
    shoulders: Math.round(100*(last.shoulderWidth-first.shoulderWidth)), hips: Math.round(100*(last.hipWidth-first.hipWidth)) };
}

// Keep a small index in the repetition so opening the week never loads camera photos.
export function summarizeRotation(frames, aspect) {
  let run = 0, bestMs = -1, index = 0, clear = 0;
  frames.forEach((f,i) => {
    if (torsoProjection(f, aspect).state !== 'clear') { run = i+1; return; }
    clear++;
    if (i && (f.t <= frames[i-1].t || f.t-frames[i-1].t > gapLimit)) run = i;
    const span = f.t-frames[run].t;
    if (i-run >= 2 && span >= minSpan && span > bestMs) { bestMs = span; index = i; }
  });
  return { index, usable: bestMs >= minSpan && rotationAt(frames,index,aspect).state === 'clear' && clear >= frames.length*.6 };
}

function legacyRotationNote(rep) {
  const notes = rep.notes?.length ? rep.notes : rep.feedback ? [rep.feedback] : [];
  for (const note of [...notes].sort((a,b)=>(b.updatedAt || 0)-(a.updatedAt || 0))) {
    const scoped = note.joint === 'Spalla' && rep.marks?.some(m => m.side === note.side &&
      m.start <= note.timeMs && note.timeMs <= m.end && m.issues?.length === 1 && m.issues[0].key === 'rotate');
    if (scoped || /rotazion/i.test(note.note || '')) return {note, contested:scoped && note.verdict === 'disputed'};
  }
  return null;
}

// Older archives kept just the most recently edited vote on the repetition.
export function rotationAnnotations(rep) {
  const byFrame=new Map();
  for (const note of [...(rep.notes || []),rep.rotationReview]) {
    if (!note || !Object.hasOwn(ROTATION_CHOICES,note.rotation)) continue;
    const prior=byFrame.get(note.frame);
    if (!prior || (note.updatedAt ?? 0)>=(prior.updatedAt ?? 0)) byFrame.set(note.frame,note);
  }
  return [...byFrame.values()].sort((a,b)=>(b.updatedAt ?? 0)-(a.updatedAt ?? 0));
}

export function rotationReferenceFrame(rep, frames) {
  const annotated = [rotationAnnotations(rep)[0]?.frame, legacyRotationNote(rep)?.note.frame]
    .find(i=>Number.isInteger(i) && i>=0 && i<frames.length);
  if (annotated!=null) return annotated;
  const sample = frames[rep.rotationSample?.index] ? rep.rotationSample : summarizeRotation(frames,rep.aspect);
  if (sample.usable || frames[sample.index]?.photo) return sample.index;
  const withPhoto = frames.findIndex(f=>f.photo);
  return withPhoto>=0 ? withPhoto : sample.index;
}

// Only a mark covering the selected instant identifies a move within a combo.
// The athlete can supply the context for an unrecognised or ambiguous frame.
export function movementAt(rep, timeMs) {
  const marks=(rep.marks || []).filter(m=>Number.isFinite(timeMs) && m.start<=timeMs && timeMs<=m.end);
  const isCross=label=>/^(cross|diretto)(\s*\(.*\))?$/i.test(String(label || '').trim());
  if (marks.length && marks.every(m=>isCross(m.label))) return 'cross';
  if (rep.sessionMode==='combo' || rep.exerciseId==='weekly-shadow-combo') return 'combo';
  if (rep.exerciseId==='cross' || isCross(rep.title)) return 'cross';
  if (rep.exerciseId==='weekly-shadow-single' || ['jab','kick'].includes(rep.exerciseId) || marks.length===1) return 'single';
  return 'mat';
}

export function weeklyRotationDecisions(rows) {
  const groups={mat:[],single:[],combo:[]};
  const units=new Map();
  for (const rep of rows) {
    const notes=rotationAnnotations(rep);
    if (!notes.length) {
      if (!units.has(rep.id)) units.set(rep.id,rep);
      continue;
    }
    for (const note of notes) {
      const key=rep.id+'#'+note.frame, prior=units.get(key);
      if (!prior || (note.updatedAt ?? 0)>=(prior.rotationReview.updatedAt ?? 0))
        units.set(key,{...rep,rotationReview:note,rotationUnit:key});
    }
  }
  const annotated=new Set([...units.values()].filter(r=>r.rotationUnit).map(r=>r.id));
  for (const rep of units.values()) {
    if (!rep.rotationUnit && annotated.has(rep.id)) continue;
    const note=rep.rotationReview || legacyRotationNote(rep)?.note;
    const movement=Object.hasOwn(ROTATION_MOVEMENTS,note?.movement) ? note.movement : movementAt(rep,note?.timeMs);
    if (movement==='cross') { groups.single.push(rep); groups.combo.push(rep); }
    else groups[movement].push(rep);
  }
  return Object.fromEntries(Object.entries(groups).map(([lane,reps])=>{
    const decision=rotationDecision(reps), rep=decision.source;
    const note=rep && (rep.rotationReview || legacyRotationNote(rep)?.note);
    if (note && Number.isInteger(note.frame) && note.frame>=0 && Number.isFinite(note.timeMs)) {
      const movement=Object.hasOwn(ROTATION_MOVEMENTS,note.movement) ? note.movement : movementAt(rep,note.timeMs);
      decision.reference={repId:rep.id,session:rep.session,frame:note.frame,timeMs:note.timeMs,movement,title:rep.title};
    }
    return [lane,decision];
  }));
}

// The weekly planner groups latest votes by frame. Old callers supplying a
// repetition-wide assessment keep the original one-vote-per-repetition rule.
export function rotationDecision(rows = []) {
  const counts = { matches: 0, differs: 0, unclear: 0, unreviewed: 0, legacy: 0 };
  const sources = {};
  const seen = new Set();
  const unclearRounds = new Set();
  for (const rep of rows.slice().sort((a,b) => (b.rotationReview?.updatedAt || b.at) - (a.rotationReview?.updatedAt || a.at))) {
    const unit=rep.rotationUnit || rep.id;
    if (!rep.id || seen.has(unit)) continue;
    seen.add(unit);
    const note = rep.rotationReview;
    let status;
    if (note && Object.hasOwn(ROTATION_CHOICES, note.rotation)) {
      status = note.rotation === 'matches' && note.reading !== 'clear' ? 'unclear' : note.rotation;
    } else {
      const older = legacyRotationNote(rep);
      if (older?.contested) status = 'differs';
      else if (older) status = 'legacy';
      else if (rep.rotationSample?.usable === false) status = 'unreviewed';
    }
    if (status) {
      counts[status]++; sources[status] ??= rep;
      if (status === 'unreviewed') unclearRounds.add(rep.session + '/' + (rep.round ?? rep.id));
    }
  }
  if (counts.differs || counts.unclear) {
    const source=sources.differs || sources.unclear;
    const cause=source.rotationReview?.cause;
    return { kind:'check', counts, source, cause: Object.hasOwn(ROTATION_CAUSES,cause) ? cause : undefined,
      reason: counts.differs ? 'Hai segnalato una lettura diversa da ciò che vedi.' : 'Un tuo replay lascia incerta la lettura del busto.' };
  }
  if (counts.matches) return { kind:'matched', counts, source:sources.matches,
    reason:'Hai confermato una lettura con spalle e anche distinguibili per più fotogrammi.' };
  if (unclearRounds.size >= 2) return { kind:'check', counts, source:sources.unreviewed,
    reason:'In due round diversi mancava una sequenza continua con entrambe le spalle e le anche distinguibili.' };
  return { kind:'scheduled', counts, source:sources.legacy,
    reason: sources.legacy ? 'Hai una nota precedente sulla rotazione. Apri il replay per indicare come leggi il tratto.' : '' };
}
