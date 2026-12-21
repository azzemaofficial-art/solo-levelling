// Azioni del Protocollo Cut arrivate da Telegram (bottoni 💊/✅ dei promemoria,
// lib/cutReminders.js) e ritirate dall'app tramite la coda tg_queue.
// Stesse chiavi XP della pagina: un premio già preso in app non si ripaga.
import { trainingDays } from '../data/cutPlan.js';
import { personalSessionForDate } from '../data/cutTrainingWeek.js';
import { usesFixedMenu } from './fuelPlan.js';
import { durationMinutes, kindForSession, logWorkout } from './trainingLog.js';
export const CUT_PLAN_KEY = 'shadow_monarch_cut_plan_v1';
export const CUT_SYNC_EVENT = 'shadow_cut_sync';
export const CUT_XP = { session: 40, creatine: 10, measure: 15 };

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const mondayIndex = (isoDate) => (new Date(`${isoDate}T12:00:00`).getDay() + 6) % 7;

// A second tab may have recorded a workout since this screen was opened.
// Apply just this screen's edits to the latest stored version.
function mergeEdits(old, value, stored, nested = false) {
  const field = {...stored};
  for (const id of new Set([...Object.keys(old || {}), ...Object.keys(value)])) {
    if (JSON.stringify(old?.[id]) === JSON.stringify(value[id])) continue;
    if (!Object.hasOwn(value, id)) delete field[id];
    else if (nested && value[id]) field[id] = mergeEdits(old?.[id], value[id], stored?.[id]);
    else field[id] = value[id];
  }
  return field;
}

export function updateCutSnapshot(before, after, stored) {
  const result = {...stored};
  for (const [key,value] of Object.entries(after)) {
    const old = before[key];
    if (JSON.stringify(value) === JSON.stringify(old)) continue;
    if (['completed','xpAwarded','mealPicks','mealPrefs','lifts','liftWeeks','mmaChecks'].includes(key) && value && !Array.isArray(value) && typeof value === 'object') {
      result[key] = mergeEdits(old, value, stored[key], key === 'liftWeeks');
    } else if (key === 'progress' && Array.isArray(value)) {
      const prior = new Set((Array.isArray(old) ? old : []).map(r=>JSON.stringify(r)));
      const incoming = new Set(value.map(r=>JSON.stringify(r)));
      const rows = (Array.isArray(stored.progress) ? stored.progress : []).filter(r=>!prior.has(JSON.stringify(r)) || incoming.has(JSON.stringify(r)));
      const kept = new Set(rows.map(r=>JSON.stringify(r)));
      result.progress = [...rows,...value.filter(r=>!prior.has(JSON.stringify(r)) && !kept.has(JSON.stringify(r)))];
    } else result[key] = value;
  }
  return result;
}

export function applyCutRemote(payload, grantXp) {
  const date = payload?.date;
  if (!DATE_RE.test(date || '')) return;
  let saved = {}, chatId = null;
  try {
    chatId = localStorage.getItem('shadow_monarch_tg_chat_id');
    saved = JSON.parse(localStorage.getItem(CUT_PLAN_KEY) || '{}');
  } catch { return; }
  if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return;

  let workout;
  let xpKey;
  let amount;
  let label;
  if (payload.type === 'cut_creatine') {
    if (!saved.creatineDate || date > saved.creatineDate) saved.creatineDate = date;
    xpKey = `creatine-${date}`; amount = CUT_XP.creatine; label = 'Creatina (da Telegram)';
  } else if (payload.type === 'cut_session') {
    const planned = usesFixedMenu(chatId) && personalSessionForDate(date);
    const week = planned?.weekIndex ?? (Number(saved.trainingWeek) || 0);
    const slot = planned?.fridayDate ? 'mma-friday-' + date : `${week}-${mondayIndex(date)}`;
    saved.completed = { ...(saved.completed || {}), [slot]: true };
    xpKey = `session-${slot}`; amount = CUT_XP.session; label = 'Allenamento (da Telegram)';
    const session = planned || trainingDays[mondayIndex(date)];
    workout = { date, kind: kindForSession(session.type), title: session.short, minutes: session.scheduledMinutes ?? durationMinutes(session.duration), source: 'telegram' };
  } else {
    return;
  }

  const alreadyPaid = Boolean(saved.xpAwarded?.[xpKey]);
  saved.xpAwarded = { ...(saved.xpAwarded || {}), [xpKey]: true };
  try { localStorage.setItem(CUT_PLAN_KEY, JSON.stringify(saved)); } catch { return; }
  if (workout) logWorkout(workout);
  if (!alreadyPaid) grantXp?.(amount, label);
  try { window.dispatchEvent(new CustomEvent(CUT_SYNC_EVENT)); } catch { /* nessun listener */ }
}
