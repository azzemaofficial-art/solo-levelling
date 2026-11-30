export const MMA_STORE_KEY = 'shadow_monarch_mma_academy_v1';
export function readMmaStore(storage = globalThis.localStorage) {
  try { const value = JSON.parse(storage.getItem(MMA_STORE_KEY) || '{}'); return value && typeof value === 'object' && !Array.isArray(value) ? value : {}; } catch { return {}; }
}
export function saveMmaReport(report, storage = globalThis.localStorage) {
  const previous = readMmaStore(storage);
  const history = Array.isArray(previous.history) ? previous.history : [];
  const next = { ...previous, lastSession: report, history: [report, ...history.filter(item => item.id !== report.id)].slice(0, 80),
    done: { ...(previous.done || {}), ...(report.practiced ? { [report.lessonId]: true } : {}) } };
  try { storage.setItem(MMA_STORE_KEY, JSON.stringify(next)); return true; } catch { return false; }
}

// Older complete reports only stored active time. Allow for the clock tick at round boundaries.
export function previousComparableSession(report, history, metric) {
  const full = r => r && Number.isInteger(r.rounds) && r.rounds > 0 && r.completed === r.rounds && r.activeMs > 0;
  if (!full(report) || !Array.isArray(history)) return null;
  const duration = r => r.workMs ?? r.activeMs / r.rounds;
  return history.find(r => full(r) && r.id !== report.id && Date.parse(r.date) < Date.parse(report.date)
    && ['lessonId', 'mode', 'dose', 'stance', 'rounds', 'version'].every(key => r[key] === report[key])
    && (metric === 'guard' ? r.mode === 'camera' && r.enough && Number.isFinite(r.guard)
      : Number.isInteger(r.effort) && r.effort >= 0 && r.effort <= 10)
    && Math.abs(duration(r) - duration(report)) <= 250) ?? null;
}
