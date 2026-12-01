import { useEffect } from 'react';

export default function useScreenAwake(enabled) {
  useEffect(() => {
    if (!enabled || !navigator.wakeLock) return;
    let active = true, pending = false, lock;
    async function acquire() {
      if (document.hidden || pending || (lock && !lock.released)) return;
      pending = true;
      try {
        const value = await navigator.wakeLock.request('screen');
        if (active) lock = value;
        else await value.release();
      } catch { /* Il timer resta disponibile se il browser risparmia energia. */ }
      finally { pending = false; }
    }
    acquire();
    document.addEventListener('visibilitychange', acquire);
    return () => {
      active = false;
      document.removeEventListener('visibilitychange', acquire);
      lock?.release().catch(() => {});
    };
  }, [enabled]);
}
