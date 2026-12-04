import { useCallback, useEffect, useMemo, useState } from 'react';
import { repetitions, sessions } from '../../lib/mmaReplay.js';
import { FRIDAY_ID, fridayPlan, fridayWeekKey, latestFridayFeedback } from '../../lib/mmaFriday.js';
import { readChatId } from '../../lib/mmaClips.js';
import { weeklyRecommendation } from '../../lib/weeklyConditioning.js';
import { localDateKey } from '../utils/trainingLog.js';
const EMPTY_RECORDS = [];

function useStoredChoice(key) {
  const [selection, setSelection] = useState(null);
  let choice = selection?.key === key ? selection.value : null;
  try { choice ??= key && localStorage.getItem(key); } catch { /* The in-memory choice still works. */ }
  function choose(value) {
    if (!key) return;
    setSelection({ key, value });
    try { localStorage.setItem(key, value); return true; } catch { return false; }
  }
  return [choice, choose];
}

export default function useWeeklyConditioning(monday, enabled, fridayDate = null) {
  const owner = readChatId();
  const weekKey = localDateKey(monday);
  const key = 'shadow_mma_conditioning_dose_' + owner + '_' + weekKey;
  const [revision, setRevision] = useState(0);
  const [history, setHistory] = useState(null);
  const [choice, chooseDose] = useStoredChoice(key);
  const [fridayChoice, chooseFridayDose] = useStoredChoice(fridayDate && 'shadow_mma_friday_dose_' + owner + '_' + fridayDate);
  const [storedAssignment,storeAssignment] = useStoredChoice(fridayDate && 'shadow_mma_friday_rounds_' + owner + '_' + fridayDate);
  const assignment = useMemo(() => { try { return JSON.parse(storedAssignment) || {}; } catch { return {}; } }, [storedAssignment]);
  const saveAssignment = value => storeAssignment(JSON.stringify(value));
  const refresh = useCallback(() => setRevision(n => n + 1), []);
  useEffect(() => {
    if (!enabled || !fridayDate) return;
    window.addEventListener('mma-rotation-reviewed', refresh);
    return () => window.removeEventListener('mma-rotation-reviewed', refresh);
  }, [enabled, fridayDate, refresh]);
  useEffect(() => {
    if (!enabled) return;
    let active = true;
    sessions().then(async rows => {
      const previous = fridayDate ? rows.filter(s => s.exerciseId === FRIDAY_ID && s.weekKey === fridayWeekKey(fridayDate, true) && s.mode === 'camera') : [];
      const reps = await Promise.allSettled(previous.map(s => repetitions(s.id)));
      const feedback = latestFridayFeedback(reps.flatMap(r => r.status === 'fulfilled' ? r.value : []));
      if (active) setHistory({ owner, rows, fridayDate, feedback });
    }).catch(() => { if (active) setHistory({ owner, rows: [], fridayDate, unavailable: true }); });
    return () => { active = false; };
  }, [enabled, owner, revision, fridayDate]);
  const records = history?.owner === owner ? history.rows : EMPTY_RECORDS;
  const recommendation = weeklyRecommendation(records.filter(s => s.exerciseId !== FRIDAY_ID), monday);
  const dose = ['standard', 'light'].includes(choice) ? choice : recommendation.dose;
  const feedback = history?.owner === owner && history.fridayDate === fridayDate ? history.feedback : null;
  const friday = useMemo(() => fridayPlan(fridayDate, { records, choice: fridayChoice, feedback, assignment }), [fridayDate, records, fridayChoice, feedback, assignment]);
  return { weekKey, monday, dose, chooseDose, records, recommendation, refresh, friday, chooseFridayDose, assignment, saveAssignment,
    loading: enabled && (history?.owner !== owner || history.fridayDate !== fridayDate), unavailable: history?.owner === owner && history.unavailable };
}
