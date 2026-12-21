import { durationLabel } from '../../lib/weeklyConditioning.js';
import { fridayDateFor, fridayPlan, fridayTrainingDay } from '../../lib/mmaFriday.js';
import { durationMinutes } from '../utils/trainingLog.js';
import { trainingWeekIndex, isWinterWeek } from '../utils/planWeeks.js';
import { winterStrength } from './winterStrength.js';
import { weekPlan } from '../../lib/mmaFighterPath.js';
import { trainingDays } from './cutPlan.js';
import { unicaProgression, unicaStrengthSession } from './unicaTraining.js';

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

function strengthDay(day, week, light, equipment) {
  if (equipment) day = {...day,...equipment,unica:true};
  const progression = strengthWeeks[week];
  const full = day.unica && week >= 13 && week <= 15; // sedute da un'ora: serie intere
  const rows = light ? day.exercises.filter(([, , info]) => info.light) : day.exercises;
  const exercises = rows.map(([name, prescription, info]) => {
    const cap = light ? 2 : info.block === 'Esplosività' && week === 11 ? 2 : full ? null : progression.cap;
    if (cap && setsOf(prescription) > cap) prescription = prescription.replace(setsPattern, cap + ' ×');
    if (!light && week === 11 && info.deloadMinutes) prescription = info.deloadMinutes+' min';
    return [name, prescription, info];
  });
  // Keep the original estimate for a full session. Only untimed working sets vary.
  const timedMinutes = list => list.reduce((sum, [, line]) => sum + (/^\d+ min$/.test(line) ? parseInt(line, 10) : 0), 0);
  const sets = list => list.reduce((sum, [, line]) => sum + setsOf(line), 0);
  const minutes = timedMinutes(exercises) + (durationMinutes(day.duration) - timedMinutes(day.exercises)) * sets(exercises) / sets(day.exercises);
  const coaching = day.unica ? unicaProgression[week] : progression.goal;
  return { ...day, exercises, duration: '≈ ' + Math.round(minutes) + ' min', weeklyStrength: true,
    coaching: light ? 'Due serie al massimo sui fondamentali. Scegli un carico che ti lasci tre ripetizioni di margine.' : coaching };
}

// Wednesday's calendar is built from the same blocks that the Academy actually opens.
export function cutTrainingForWeek(days, mma, lightDay = -1, withUnica = false, friday = null) {
  if (!mma?.conditioning) return days;
  const winter = withUnica && mma.winter;
  return days.map((day, i) => {
    if (i === 4 && friday) return fridayTrainingDay(friday);
    if (winter) {
      const session = winterStrength(mma.week, i, i === lightDay);
      if (session) return session;
      if (i === 2) day = {...day, type:'mma', short:'MMA · '+mma.title};
    }
    if (i === 1 || i === 5) {
      const session = withUnica && unicaStrengthSession(mma.week, i);
      return strengthDay(day, mma.week, i === lightDay, session);
    }
    if (i !== 2) return day;
    return { ...day, weeklyMma: true, duration:durationLabel(mma.totalSec), scheduledMinutes:mma.minutes, detail:mma.blocks.find(b=>b.shadow)?.shadow.focus || mma.conditioning.focus,
      exercises: mma.blocks.map(block => [block.title, (block.kind === 'combo' ? '≈ ' : '') + durationLabel(block.minutes * 60), { cue: block.why }]) };
  });
}

// Telegram receives a civil date, including when a check-in is delivered late.
export function unicaStrengthForDate(isoDate) {
  const date = new Date(isoDate+'T12:00:00');
  const index = (date.getDay()+6)%7, weekIndex = trainingWeekIndex(date);
  if (isWinterWeek(weekIndex+1)) {
    const workout = winterStrength(weekIndex+1,index);
    return workout ? {...workout, weekIndex} : null;
  }
  const week = Math.min(16, weekIndex+1);
  const equipment = unicaStrengthSession(week,index);
  return equipment ? {...strengthDay(trainingDays[index],week,false,equipment), weekIndex} : null;
}

export function personalSessionForDate(isoDate) {
  const date = new Date(isoDate + 'T12:00:00');
  if (date.getDay() === 3 && isWinterWeek(trainingWeekIndex(date)+1)) {
    const mma = weekPlan({}, +date, undefined, 'standard', true);
    return {...cutTrainingForWeek(trainingDays, mma, -1, true)[2], weekIndex:mma.week-1};
  }
  if (date.getDay() === 5 && fridayDateFor(date)) return fridayTrainingDay(fridayPlan(isoDate));
  return unicaStrengthForDate(isoDate);
}

export function previousLift(liftWeeks, week, name, baselineWeek = 10) {
  if (week === 16 && liftWeeks?.[baselineWeek]?.[name]) return { week: baselineWeek, value: liftWeeks[baselineWeek][name] };
  for (let previous = week - 1; previous >= 10; previous--) {
    if (liftWeeks?.[previous]?.[name]) return { week: previous, value: liftWeeks[previous][name] };
  }
  return null;
}
