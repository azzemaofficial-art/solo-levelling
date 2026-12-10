// «Riduci movimento» dell'iPhone si rispetta, ma Emanuele può riaccendere le animazioni solo in questa app.
const KEY = 'shadow_monarch_motion';
const reduced = () => { try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; } };
const on = () => { try { return localStorage.getItem(KEY) === 'on'; } catch { return false; } };

export const motionAllowed = () => on() || !reduced();
export const motionBlocked = () => !motionAllowed();
export const applyMotion = () => document.documentElement.classList.toggle('motion-on', on());
export const setMotionOn = () => { try { localStorage.setItem(KEY, 'on'); } catch { /* storage bloccato */ } applyMotion(); };
