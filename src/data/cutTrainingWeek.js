import { durationLabel } from '../../lib/weeklyConditioning.js';
import { durationMinutes } from '../utils/trainingLog.js';

const strengthWeeks = {
  10: { goal: 'Segna il carico e le ripetizioni del primo giro. Fermati con circa due ripetizioni di margine.' },
  11: { cap: 2, goal: 'Scarico. Fai al massimo due serie per esercizio e tieni tre ripetizioni di margine.' },
  12: { cap: 3, goal: 'Riparti con i carichi della settimana 10, fino a tre serie. Lascia due ripetizioni di margine.' },
  13: { goal: 'Ripristina i giri previsti. Se le serie sono regolari, prova una ripetizione in più su un esercizio della prima superserie.' },
  14: { cap: 3, goal: 'Consolida il carico su un massimo di tre serie. Conta solo le ripetizioni che riesci a controllare fino in fondo.' },
  15: { cap: 3, goal: 'Se hai raggiunto il limite alto in tutte le serie con due ripetizioni di margine, prova il successivo carico disponibile. Altrimenti ripeti il carico.' },
  16: { cap: 3, goal: 'Nel primo giro usa il carico della settimana 10 e lo stesso margine. Confronta le ripetizioni che hai annotato.' },
};

const setsPattern = /^(\d+)(?:–(\d+))? ×/;
function setsOf(prescription) {
  const match = prescription.match(setsPattern);
  return match ? Number(match[2] || match[1]) : 0;
}

function strengthDay(day, week, light) {
  const progression = strengthWeeks[week];
  const rows = light ? day.exercises.filter(([, , info]) => info.light) : day.exercises;
  const exercises = rows.map(([name, prescription, info]) => {
    const cap = light ? 2 : info.block === 'Esplosività' && week === 11 ? 2 : progression.cap;
    if (cap && setsOf(prescription) > cap) prescription = prescription.replace(setsPattern, cap + ' ×');
    return [name, prescription, info];
  });
  // Keep the original estimate for a full session. Only untimed working sets vary.
  const fixedMinutes = day.exercises.reduce((sum, [, line]) => sum + (/^\d+ min$/.test(line) ? parseInt(line, 10) : 0), 0);
  const sets = list => list.reduce((sum, [, line]) => sum + setsOf(line), 0);
  const minutes = fixedMinutes + (durationMinutes(day.duration) - fixedMinutes) * sets(exercises) / sets(day.exercises);
  return { ...day, exercises, duration: '≈ ' + Math.round(minutes) + ' min', weeklyStrength: true,
    coaching: light ? 'Due serie al massimo sui fondamentali. Scegli un carico che ti lasci tre ripetizioni di margine.' : progression.goal };
}

// Wednesday's calendar is built from the same blocks that the Academy actually opens.
export function cutTrainingForWeek(days, mma, lightDay = -1) {
  if (!mma?.conditioning) return days;
  return days.map((day, i) => {
    if (i === 1 || i === 5) return strengthDay(day, mma.week, i === lightDay);
    if (i !== 2) return day;
    return { ...day, weeklyMma: true, duration:durationLabel(mma.totalSec), scheduledMinutes:mma.minutes, detail:mma.blocks.find(b=>b.shadow)?.shadow.focus || mma.conditioning.focus,
      exercises: mma.blocks.map(block => [block.title, (block.kind === 'combo' ? '≈ ' : '') + durationLabel(block.minutes * 60), { cue: block.why }]) };
  });
}

export function previousLift(liftWeeks, week, name) {
  if (week === 16 && liftWeeks?.[10]?.[name]) return { week: 10, value: liftWeeks[10][name] };
  for (let previous = week - 1; previous >= 10; previous--) {
    if (liftWeeks?.[previous]?.[name]) return { week: previous, value: liftWeeks[previous][name] };
  }
  return null;
}
