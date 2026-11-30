import { useEffect, useState } from 'react';

const endpoint = '/api/telegram/remind?task=meal-dislikes';
const deviceKey = 'solo_meal_vote_device';
const prefix = 'solo_pending_meal_vote:';
const changed = 'solo-meal-vote-updated';

export function queueDislike(id, down) {
  const key = prefix + id;
  const clockKey = 'solo_meal_vote_clock';
  const version = Math.max(Date.now(), Number(localStorage.getItem(clockKey) || 0) + 1);
  localStorage.setItem(clockKey, String(version));
  if (!localStorage.getItem(deviceKey)) localStorage.setItem(deviceKey, crypto.randomUUID());
  localStorage.setItem(key, JSON.stringify({ id, down, version }));
  window.dispatchEvent(new Event(changed));
}

export function useSharedDislikes(enabled) {
  const [counts, setCounts] = useState({});
  const [error, setError] = useState(false);
  useEffect(() => {
    if (!enabled) return;
    let active = true, running = false, again = false;
    const controller = new AbortController();
    async function sync() {
      if (!active || document.hidden) return;
      if (running) { again = true; return; }
      running = true;
      try {
        const votes = Object.keys(localStorage).filter(k => k.startsWith(prefix))
          .map(k => JSON.parse(localStorage.getItem(k))).filter(Boolean);
        const response = await fetch(endpoint, {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: controller.signal,
          body: JSON.stringify({ votes, device: localStorage.getItem(deviceKey) }),
        });
        if (!response.ok) throw new Error('Voti indisponibili');
        const data = await response.json();
        if (!active) return;
        if (!data.counts || typeof data.counts !== 'object') throw new Error('Risposta voti incompleta');
        setCounts(data.counts);
        setError(false);
        for (const vote of votes) {
          const key = prefix + vote.id;
          if (localStorage.getItem(key) === JSON.stringify(vote)) localStorage.removeItem(key);
        }
      } catch {
        if (active) setError(true);
      } finally {
        running = false;
        if (again && active) { again = false; sync(); }
      }
    }
    sync();
    const timer = setInterval(sync, 30000);
    window.addEventListener(changed, sync);
    window.addEventListener('online', sync);
    document.addEventListener('visibilitychange', sync);
    return () => {
      active = false;
      controller.abort();
      clearInterval(timer);
      window.removeEventListener(changed, sync);
      window.removeEventListener('online', sync);
      document.removeEventListener('visibilitychange', sync);
    };
  }, [enabled]);
  return { counts, error };
}
