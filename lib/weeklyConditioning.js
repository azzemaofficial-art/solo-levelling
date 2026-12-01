import { localDateKey } from '../src/utils/trainingLog.js';

const march = 'Marcia sul posto a un ritmo che puoi mantenere fino alla fine. Lascia oscillare le braccia.';
const sideStep = 'Fai un passo di lato, avvicina l’altro piede e torna al centro. Alterna destra e sinistra.';
const balance = 'Fai due passi laterali e una pausa in equilibrio con entrambi i piedi a terra. Riparti dall’altro lato.';

export const conditioningWeeks = [
  { week: 10, title: 'Ritmo di partenza', movement: march, rounds: 3, workSec: 45, restSec: 30, effort: 4, focus: 'Trova una cadenza regolare. Segna quanto ti costa mantenerla.' },
  { week: 11, title: 'Scarico', movement: 'Cammina piano sul posto, con passi corti e spalle rilassate.', rounds: 2, workSec: 40, restSec: 40, effort: 3, focus: 'Due intervalli facili, in linea con lo scarico delle sedute di forza.' },
  { week: 12, title: 'Passi laterali', movement: sideStep, rounds: 3, workSec: 45, restSec: 30, effort: 4, focus: 'Ritrova il tempo della settimana 10 e cambia la direzione dei passi.' },
  { week: 13, title: 'Tenuta del ritmo', movement: sideStep, rounds: 3, workSec: 60, restSec: 30, effort: 5, focus: 'Stessi passi della settimana 12. Ogni intervallo dura 15 secondi in più.' },
  { week: 14, title: 'Equilibrio in movimento', movement: balance, rounds: 3, workSec: 60, restSec: 30, effort: 5, focus: 'Il tempo resta quello della settimana 13. Aggiungi un arresto controllato.' },
  { week: 15, title: 'Continuità', movement: balance, rounds: 3, workSec: 75, restSec: 30, effort: 5, focus: 'Mantieni gli stessi passi e lo stesso recupero per 15 secondi di lavoro in più a intervallo.' },
  { week: 16, title: 'Ripeti la prova iniziale', movement: march, rounds: 3, workSec: 45, restSec: 30, effort: 4, focus: 'Riprendi la marcia alla cadenza della settimana 10 e confronta lo sforzo percepito.' },
];

const preparation = [
  { text: 'Cammina sul posto a passo comodo.', sec: 60, phase: 'prep' },
  { text: 'Alterna piccoli passi laterali. Lascia le braccia rilassate.', sec: 60, phase: 'prep' },
  { text: 'Riprendi la marcia e aumenta poco alla volta il ritmo.', sec: 45, phase: 'prep' },
];

export function conditioningPlan(week, dose = 'standard') {
  const scheduled = conditioningWeeks.find(item => item.week === week);
  if (!scheduled) return null;
  const plan = dose === 'light'
    ? { ...scheduled, rounds: 2, workSec: 30, restSec: 45, effort: 3, movement: march,
        focus: 'Scegli una marcia comoda. Tra i due intervalli cammina lentamente.' }
    : scheduled;
  const steps = [...preparation];
  for (let round = 1; round <= plan.rounds; round++) {
    steps.push({ phase: 'work', round, text: plan.movement, sec: plan.workSec });
    if (round < plan.rounds) steps.push({ phase: 'rest', round, text: 'Cammina lentamente. Se fai fatica a dire una frase intera, rallenta o prolunga la pausa.', sec: plan.restSec });
  }
  return { ...plan, dose, steps, prepSec: preparation.reduce((sum, step) => sum + step.sec, 0),
    totalSec: steps.reduce((sum, step) => sum + step.sec, 0) };
}

export function durationLabel(seconds) {
  const whole = Math.max(0, Math.round(seconds));
  const minutes = Math.floor(whole / 60), remainder = whole % 60;
  return [minutes && minutes + ' min', (remainder || !minutes) && remainder + ' s'].filter(Boolean).join(' ');
}

// Only the preceding calendar week informs the automatic choice. Started previews carry no workload.
export function weeklyRecommendation(sessions, monday) {
  const previous = new Date(monday);
  previous.setDate(previous.getDate() - 7);
  const records = sessions.filter(row => row && row.at >= +previous && row.at < +monday && row.activeMs > 0);
  const latest = rows => rows.reduce((last, row) => !last || row.at > last.at ? row : last, null);
  const last = latest(records.filter(row => row.exerciseId === 'weekly-conditioning' &&
    (row.completed > 0 || (row.finished && Number.isInteger(row.effort)) || row.activeMs >= row.workSec * 1000))) ||
    latest(records.filter(row => row.finished && Number.isInteger(row.effort)));
  if (last && last.effort >= 7) return { dose: 'light', reason: 'La settimana scorsa hai segnato uno sforzo di ' + last.effort + '/10. Ti propongo il blocco leggero.' };
  if (last?.exerciseId === 'weekly-conditioning' && last.completed < last.rounds)
    return { dose: 'light', reason: 'Nell’ultimo blocco hai completato ' + last.completed + ' intervalli su ' + last.rounds + '. Riparti con la versione leggera.' };
  return { dose: 'standard', reason: last && Number.isInteger(last.effort)
    ? 'Nell’ultima seduta della settimana scorsa hai segnato ' + last.effort + '/10. Puoi seguire il programma previsto.' : '' };
}

export function comparableBaseline(records, plan, monday) {
  if (plan.week !== 16) return null;
  const first = new Date(monday);
  first.setDate(first.getDate() - 6 * 7);
  return records.filter(row => row.exerciseId === 'weekly-conditioning' && row.weekKey === localDateKey(first) &&
    row.finished && row.completed === plan.rounds && row.rounds === plan.rounds && row.workSec === plan.workSec &&
    row.restSec === plan.restSec && row.dose === plan.dose && Number.isInteger(row.effort))
    .sort((a, b) => b.at - a.at)[0] || null;
}

export const initialGuidedClock = () => ({ index: 0, stepMs: 0, activeMs: 0, prepMs: 0, completed: 0, ended: false });

// Delta comes from a monotonic clock while visible. Skipping a work step never earns a completed interval.
export function advanceGuidedClock(steps, current, deltaMs, skip = false) {
  if (current.ended) return current;
  const next = { ...current };
  let delta = Math.max(0, deltaMs);
  while (!next.ended) {
    const step = steps[next.index], remaining = step.sec * 1000 - next.stepMs;
    const spent = Math.min(delta, remaining);
    if (step.phase === 'work') next.activeMs += spent;
    if (step.phase === 'prep') next.prepMs += spent;
    next.stepMs += spent;
    delta -= spent;
    if (spent < remaining && !skip) break;
    if (step.phase === 'work' && spent === remaining) next.completed++;
    if (next.index + 1 === steps.length) next.ended = true;
    else { next.index++; next.stepMs = 0; }
    if (!delta || skip) break;
  }
  return next;
}
