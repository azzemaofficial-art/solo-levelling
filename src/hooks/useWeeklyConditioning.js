import { useCallback, useEffect, useState } from 'react';
import { sessions } from '../../lib/mmaReplay.js';
import { readChatId } from '../../lib/mmaClips.js';
import { weeklyRecommendation } from '../../lib/weeklyConditioning.js';
import { localDateKey } from '../utils/trainingLog.js';
const EMPTY_RECORDS = [];

export default function useWeeklyConditioning(monday, enabled) {
  const owner = readChatId();
  const weekKey = localDateKey(monday);
  const key = 'shadow_mma_conditioning_dose_' + owner + '_' + weekKey;
  const [revision, setRevision] = useState(0);
  const [history, setHistory] = useState(null);
  const [selection, setSelection] = useState(null);
  const refresh = useCallback(() => setRevision(n => n + 1), []);
  useEffect(() => {
    if (!enabled) return;
    let active = true;
    sessions().then(rows => {
      if (active) setHistory({ owner, rows });
    }).catch(() => { if (active) setHistory({ owner, rows: [], unavailable: true }); });
    return () => { active = false; };
  }, [enabled, owner, revision]);
  const records = history?.owner === owner ? history.rows : EMPTY_RECORDS;
  const recommendation = weeklyRecommendation(records, monday);
  let choice = selection?.key === key ? selection.value : null;
  try { choice ??= localStorage.getItem(key); } catch { /* The in-memory choice still works. */ }
  const dose = ['standard', 'light'].includes(choice) ? choice : recommendation.dose;
  function chooseDose(value) {
    setSelection({ key, value });
    try { localStorage.setItem(key, value); } catch { /* Session-only when storage is full. */ }
  }
  return { weekKey, monday, dose, chooseDose, records, recommendation, refresh,
    loading: enabled && history?.owner !== owner, unavailable: history?.owner === owner && history.unavailable };
}
