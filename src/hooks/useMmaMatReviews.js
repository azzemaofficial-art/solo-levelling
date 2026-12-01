import { useEffect, useState } from 'react';
import { repetitions, weekOf } from '../../lib/mmaReplay.js';
import { readChatId } from '../../lib/mmaClips.js';
import { rotationDecision } from '../../lib/mmaRotationReview.js';

export default function useMmaMatReviews(weekly) {
  const owner = readChatId();
  const previous = new Date(weekly.monday);
  previous.setDate(previous.getDate()-7);
  const previousKey = weekOf(previous), currentKey = weekly.weekKey;
  const key = owner + '/' + currentKey;
  const [revision, refresh] = useState(0), [history, setHistory] = useState(null);
  useEffect(() => {
    const changed = () => refresh(n => n+1);
    window.addEventListener('mma-rotation-reviewed', changed);
    window.addEventListener('focus', changed);
    return () => { window.removeEventListener('mma-rotation-reviewed', changed); window.removeEventListener('focus', changed); };
  }, []);
  useEffect(() => {
    let active = true;
    if (weekly.loading) return;
    const selected = weekly.records.filter(s => s.owner === owner && [previousKey,currentKey].includes(weekOf(s.at)) &&
      !['guidato','guided'].includes(s.mode));
    Promise.all(selected.map(async s => ({ week:weekOf(s.at), reps:await repetitions(s.id) })))
      .then(groups => {
        if (!active) return;
        const forWeek = week => rotationDecision(groups.filter(s=>s.week===week).flatMap(s=>s.reps));
        setHistory({ key, previous:forWeek(previousKey), current:forWeek(currentKey) });
      })
      .catch(() => { if (active) setHistory({ key, unavailable:true }); });
    return () => { active = false; };
  }, [owner, key, currentKey, previousKey, weekly.records, weekly.loading, revision]);
  return history?.key === key ? history : {loading:true};
}
