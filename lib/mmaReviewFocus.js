import { inspectArms } from './armVisibility.js';

// A peak or a time window is evidence from the original record. Never invent
// a single causal frame for a reading that was aggregated across a movement.
export const JOINT_NAMES = ['Spalla', 'Gomito', 'Polso'];
export function nearestFrame(frames, t) {
  return frames.reduce((best, f, i) => Math.abs(f.t - t) < Math.abs(frames[best].t - t) ? i : best, 0);
}

export function evidenceFor(mark, issue, frames) {
  if (!frames?.length || !mark || !issue) return null;
  let time = mark.start, joint, label = 'Inizio della finestra osservata';
  let side = mark.side;
  if (issue.key === 'guard') {
    side = side === 'R' ? 'L' : side === 'L' ? 'R' : null;
    joint = 'Polso';
    const sample = frames.find(f => f.t >= mark.start && f.t <= mark.end && f.guard?.[side] === false);
    if (Number.isFinite(issue.at) && issue.at>=mark.start && issue.at<=mark.end) {
      time=issue.at; label='Polso più basso durante il diretto';
    } else if (sample) { time = sample.t; label = 'Primo campione segnalato nella finestra'; }
  } else if (issue.key === 'load' && Number.isFinite(issue.at) && issue.at>=mark.start && issue.at<=mark.end) {
    time=issue.at; joint='Polso'; label='Preparazione del gancio';
  } else if (issue.key === 'return') {
    time = mark.end; joint = 'Polso'; label = 'Fine della finestra di rientro';
  } else if (Number.isFinite(mark.peak)) {
    time = mark.peak; label = 'Fotogramma di riferimento al picco';
    joint = { elbow:'Gomito', extend:'Gomito', rotate:'Spalla' }[issue.key];
  }
  if (!Number.isFinite(time) || time < frames[0].t || time > frames.at(-1).t) return null;
  return { index:nearestFrame(frames, time), side, joint, label, issue };
}

export function firstEvidence(rep, frames) {
  for (const mark of rep.marks || []) {
    for (const issue of mark.issues || []) {
      const match = evidenceFor(mark, issue, frames);
      if (match) return match;
    }
  }
  return null;
}

export function chooseReview(rows) {
  let best;
  for (const rep of rows) {
    if (!rep.count) continue;
    const visibility = rep.visibility;
    let rank = 0, reason = 'Ultima ripetizione disponibile';
    if (rep.verdict === 'disputed') { rank = 4; reason = 'Hai contestato questa lettura'; }
    else if (rep.bookmarked) { rank = 3; reason = 'L’hai segnata durante il round'; }
    else if (visibility?.samples && visibility.wrist < visibility.samples / 2) { rank = 2; reason = 'Il polso manca in oltre metà dei campioni osservati'; }
    else if (rep.verdict !== 'confirmed' && rep.marks?.some(m => m.issues?.length)) { rank = 1; reason = 'Contiene una correzione da rivedere'; }
    if (!best || rank > best.rank || (rank === best.rank && rep.first > best.rep.first)) best = { rep, reason, rank };
  }
  return best;
}

// Sample both arms over the preceding second, tolerating isolated missed frames.
export function framingSample(points, at, history, states = inspectArms(points)) {
  const visible = states.map(s=>s==='clear');
  const last = history.at(-1);
  if (last && (at <= last.at || at - last.at > 300)) history.length = 0;
  history.push({ at, visible });
  while (history[0].at < at - 1000) history.shift();
  if (history.length < 3 || at - history[0].at < 550) return null;
  return visible.map((now,i) => now && history.filter(f => f.visible[i]).length / history.length >= .75);
}
