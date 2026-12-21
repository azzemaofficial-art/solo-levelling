import { localDateKey, plannedWorkoutDate, TRAINING_LOG_EVENT } from './trainingLog.js';
import { AURA_KEY, mergeAura } from '../../lib/mmaAura.js';
import { TEMPLATE_KEY } from '../../lib/mmaTemplates.js';

const prefix = 'shadow_monarch_';
export const ownerKey = prefix + 'tg_chat_id';
export const characterKey = prefix + 'stats';
export const workoutHistoryKey = prefix + 'workout_history';
export const archiveKey = prefix + 'archivio_verificato_v1';
export const progressRestoredEvent = 'solo-private-restored';
const training = prefix + 'training_log_v1', cut = prefix + 'cut_plan_v1', stats = characterKey;
const logs = prefix + 'logs', academy = prefix + 'mma_academy_v1', workouts = workoutHistoryKey;
const secret = prefix + 'mma_secret_path_v1', fighter = prefix + 'mma_fighter_v1', scores = prefix + 'mma_combo_scores_v1';
export const historyKeys = [prefix + 'auto_backups', prefix + 'daily_restore_points'];
const excluded = new Set([...historyKeys, prefix + 'auto_backup_meta', prefix + 'daily_restore_meta', prefix + 'mma_train_queue']);
const speed = prefix + 'mma_speed_v1', reflex = prefix + 'mma_reflex_v1', combos = prefix + 'mma_combos_v1', comic = prefix + 'comic_v1';
const recoveryKeys = [training, cut, stats, logs, workouts, academy, fighter, secret, scores, speed, reflex, combos, comic, AURA_KEY];
const obj = value => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
const array = value => Array.isArray(value) ? value : [];
const parse = (raw, fallback) => { try { return JSON.parse(raw) ?? fallback; } catch { return fallback; } };
// Piatti votati, piatti scelti e carichi: si uniscono voce per voce, il dato sul telefono vince.
const cutMaps = ['mealPrefs','mealPicks','lifts','liftWeeks','mmaChecks'];
const joinMaps = (older, newer) => Object.fromEntries(cutMaps.filter(k=>obj(older?.[k]) || obj(newer?.[k])).map(k=>{
  const joined = {...older?.[k],...newer?.[k]};
  if (k==='liftWeeks') for (const week of Object.keys(joined)) joined[week] = {...older?.[k]?.[week],...newer?.[k]?.[week]};
  return [k,joined];
}));
const isoDate = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);
export const backupKey = key => typeof key === 'string' && (key.startsWith(prefix) || key.startsWith('shadow_mma_club_review_') || key.startsWith('shadow_mma_friday_') || key.startsWith('shadow_mma_conditioning_dose_') || key==='shadow_body_zone_calibration') &&
  !excluded.has(key) && !key.startsWith(prefix + 'cloud_') && !/api[_-]?key|access_token|refresh_token|password/i.test(key);

// A Telegram link can bind a fresh installation. An existing installation keeps its owner.
export function bindIncomingOwner(storage, incoming) {
  const saved = storage.getItem(ownerKey);
  if (!saved && /^\d+$/.test(incoming || '')) storage.setItem(ownerKey,incoming);
  return saved || storage.getItem(ownerKey);
}

export function createBackupPayload(storage = localStorage) {
  const data = {};
  for (let i = 0; i < storage.length; i++) {
    const key = storage.key(i);
    const scoped = key?.match(/^shadow_mma_(?:club_review|friday_dose|friday_rounds|conditioning_dose)_(\d+)_/);
    if (backupKey(key) && (!scoped || scoped[1]===storage.getItem(ownerKey))) data[key] = storage.getItem(key);
  }
  const keys = Object.keys(data).sort();
  return { app:'solo-leveling-fit', version:1, exportedAt:new Date().toISOString(), keysCount:keys.length, keys, data };
}

export function readLegacyPoints(storage, key, compact = false) {
  const raw = storage.getItem(key);
  if (!raw || compact && !historyKeys.some(k => raw.includes(JSON.stringify(k)))) return [];
  const original = JSON.parse(raw);
  if (!Array.isArray(original)) throw new Error('Formato della copia locale sconosciuto.');
  const result = [], seen = new Set(), visited = new Set();
  let nested = false, valid = true;
  function collect(points) {
    for (const point of points) {
      if (!obj(point?.payload?.data)) { valid = false; continue; }
      for (const k of historyKeys) {
        const embedded = point.payload.data[k];
        if (!embedded || visited.has(embedded)) continue;
        nested = true; visited.add(embedded);
        const children = parse(embedded, null);
        if (Array.isArray(children)) collect(children); else valid = false;
      }
      const data = Object.fromEntries(Object.entries(point.payload.data).filter(([k]) => backupKey(k)));
      const keys = Object.keys(data).sort();
      const id = JSON.stringify([point.id || point.createdAt, data]);
      if (seen.has(id)) continue;
      seen.add(id);
      result.push({...point, payload:{...point.payload, data, keys, keysCount:keys.length}});
    }
  }
  collect(original);
  result.sort((a,b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  if (compact && nested && valid) {
    const clean = JSON.stringify(result);
    if (clean.length < raw.length) storage.setItem(key, clean);
  }
  return result;
}

export function compactLegacyBackups(storage = localStorage) {
  for (const key of historyKeys) {
    try { readLegacyPoints(storage, key, true); } catch { /* Leave an unreadable original in place. */ }
  }
}

// Reserve space for live entries. Keep the existing history if a larger copy would crowd it out.
export function storeRestoreHistory(key, points, storage = localStorage) {
  const serialized = JSON.stringify(points), previous = storage.getItem(key) || '';
  if (serialized.length > previous.length) {
    let chars = serialized.length;
    for (let i=0; i<storage.length; i++) {
      const field = storage.key(i);
      if (field !== key) chars += (storage.getItem(field) || '').length;
    }
    if (chars > 1500000) return false;
  }
  storage.setItem(key, serialized);
  return true;
}

const meaningfulLog = row => obj(row) && row.date && Object.entries(row).some(([k,v]) =>
  k !== 'date' && !k.startsWith('_') && (v === true || typeof v === 'number' && v > 0));
const finite = n => Number.isFinite(n) ? n : 0;
const level = s => Math.max(1, finite(s?.level));
const byXp = (a,b) => level(a) - level(b) || finite(a?.exp) - finite(b?.exp);
export function readCharacterProgress(storage = localStorage) {
  const saved = parse(storage.getItem(characterKey), null);
  return {level:level(saved), exp:Math.max(0,finite(saved?.exp))};
}
function union(current, saved, id, valid = obj) {
  const result = [...array(current)], seen = new Set(result.filter(valid).map(id));
  for (const row of array(saved).filter(valid)) {
    const key = id(row);
    if (key && !seen.has(key)) { seen.add(key); result.push(row); }
  }
  return result;
}
const rowId = row => row.id || row.ts || JSON.stringify(row);
function mergeKey(key, current, saved) {
  if (key===AURA_KEY) return mergeAura(current,saved);
  if (key === training) {
    const valid = row => obj(row) && isoDate(row.date) && typeof row.title === 'string';
    const rows = union(current, saved, r => [r.kind, plannedWorkoutDate(r), r.title].join('/'), valid);
    return rows.sort((a,b) => String(b?.date).localeCompare(String(a?.date)));
  }
  if (key === workouts) return union(current, saved, rowId);
  if (key === logs) {
    const rows = array(current).map(r => ({...r}));
    for (const r of array(saved).filter(meaningfulLog)) {
      const match = rows.find(v => v.date === r.date);
      if (!match) rows.push(r);
      else if (!meaningfulLog(match)) Object.assign(match,r);
      else for (const [field,value] of Object.entries(r)) {
        if (!field.startsWith('_') && typeof value==='number' && value>0 && !match[field]) match[field]=value;
      }
    }
    return rows;
  }
  if (!obj(saved)) return current;
  const now = obj(current) ? current : {};
  if (key === stats) {
    if (byXp(saved, now) <= 0) return current ?? saved;
    const higher = {...saved,...now};
    for (const field of ['level','exp','gold','ap','str','vit','agi','streak','bestStreak','completedWorkouts','keys']) {
      if (saved[field] != null) higher[field] = saved[field];
    }
    return higher;
  }
  if (key === speed) return {...saved,...now,best:Object.fromEntries(Object.keys({...saved.best,...now.best}).map(id=>[id,Math.max(finite(saved.best?.[id]),finite(now.best?.[id]))])),
    sessions:union(now.sessions,saved.sessions,r=>r.at).sort((a,b)=>a.at-b.at)};
  if (key === reflex) {
    const drills = {...saved.drills,...now.drills};
    for (const id of Object.keys(drills)) drills[id]=union(now.drills?.[id],saved.drills?.[id],r=>r.at || rowId(r)).sort((a,b)=>a.at-b.at);
    return {...saved,...now,drills};
  }
  if (key === cut) return {...saved,...now, ...joinMaps(saved,now), completed:{...saved.completed,...now.completed},
    xpAwarded:{...saved.xpAwarded,...now.xpAwarded},
    progress:union(now.progress, saved.progress, r=>r.id || JSON.stringify([r.date,r.weight,r.waist,r.pushups,r.pullups,r.load]), r=>obj(r)&&isoDate(r.date)).sort((a,b)=>a.date.localeCompare(b.date))};
  if (key === academy) return {...saved,...now, done:{...saved.done,...now.done},
    history:union(now.history, saved.history, rowId).sort((a,b)=>String(b.date).localeCompare(String(a.date)))};
  if (key === comic) { // gettoni, casse e record dei giochi: vince sempre il più alto
    const most = (a, b) => Object.fromEntries(Object.keys({...a,...b}).map(k=>[k,Math.max(finite(a?.[k]),finite(b?.[k]))]));
    return {...saved,...now, spent:Math.max(finite(saved.spent),finite(now.spent)), best:most(saved.best,now.best), chests:{...saved.chests,...now.chests}, seen:{...saved.seen,...now.seen}};
  }
  if (key === secret) return {...saved,...now, learned:{...saved.learned,...now.learned}};
  if (key === fighter) return {...saved,...now, gym:{...saved.gym,...now.gym}, reached:Math.max(finite(now.reached),finite(saved.reached))};
  return {...saved,...now};
}

export function progressCounts(data) {
  const read = key => parse(data?.[key], null);
  const c = read(cut), a = read(academy), s = read(stats);
  return { workouts:array(read(training)).length, measures:array(c?.progress).length, level:level(s), exp:finite(s?.exp),
    loggedDays:array(read(logs)).filter(meaningfulLog).length, sessions:array(a?.history).length,
    metrics:array(read(logs)).filter(meaningfulLog).reduce((n,r)=>n+Object.entries(r).filter(([k,v])=>!k.startsWith('_') && (v===true || typeof v==='number' && v>0)).length,0),
    other:mergeAura(read(AURA_KEY),[]).length + array(read(workouts)).length + array(read(speed)?.sessions).length + Object.values(read(reflex)?.drills || {}).reduce((n,v)=>n+array(v).length,0) + [c?.completed,c?.xpAwarded,a?.done,read(secret)?.learned,read(fighter)?.gym,read(scores),read(combos),read(comic)?.chests,read(comic)?.best,...cutMaps.map(k=>c?.[k])].reduce((n,m)=>n+Object.values(m || {}).filter(Boolean).length,0) + finite(read(fighter)?.reached) };
}
export const hasProgress = data => Object.entries(progressCounts(data)).some(([key, n]) => n > (key === 'level' ? 1 : 0));
export function mergedProgress(current, copies, owner) {
  const data = {...current};
  for (const payload of copies) {
    if (!obj(payload?.data) || !owner || payload.data[ownerKey] && payload.data[ownerKey] !== owner) continue;
    for (const key of recoveryKeys) {
      if (key===AURA_KEY && payload.data[ownerKey]!==owner) continue;
      if (typeof payload.data[key] !== 'string') continue;
      const saved = parse(payload.data[key], null);
      if (saved == null || !hasProgress({[key]:payload.data[key]})) continue;
      const value = mergeKey(key, parse(data[key], null), saved);
      if (value != null) data[key] = JSON.stringify(value);
    }
  }
  restoreWorkoutDiary(data);
  return data;
}

// Earlier versions logged completed workouts in the training lab only. Bring
// those dated records into the diary while retaining their original detail.
function restoreWorkoutDiary(data) {
  const journal = array(parse(data[training],null));
  const lab = array(parse(data[workouts],null));
  if (!lab.length && !journal.some(row=>row?.source==='archivio-camera')) return;
  const additions=[];
  for (const row of lab) {
    if (!row?.id || !row.title || typeof row.date!=='string') continue;
    const time=new Date(row.date);
    if (!Number.isFinite(time.getTime())) continue;
    const date=isoDate(row.date) ? row.date : localDateKey(time);
    if (journal.some(item=>item?.workoutId===row.id || item?.title===row.title && item.date===date)) continue;
    const minutes=finite(row.activeMinutes) || finite(row.cardio?.durationMin);
    additions.push({id:'storico-'+row.id,workoutId:row.id,date,ts:row.date,title:row.title,
      kind:/corsa|cardio/i.test(row.title) || minutes>0 && row.cardio?.sportId && row.cardio.sportId!=='none' ? 'cardio' : 'strength',
      minutes:finite(row.activeMinutes) || null,source:'backup-allenamenti',
      note:finite(row.plannedMinutes)>0 ? 'Durata prevista nel piano: '+row.plannedMinutes+' min.' : ''});
  }
  const namedMmaDays=new Set(journal.filter(row=>row?.kind==='mma' && row.source!=='archivio-camera').map(row=>row.date));
  const rows=mergeKey(training,journal.filter(row=>row?.source!=='archivio-camera' || !namedMmaDays.has(row.date)),additions);
  data[training]=JSON.stringify(rows);
}

export function announceProgressRestore() {
  for (const name of [progressRestoredEvent,TRAINING_LOG_EVENT,'shadow_cut_sync']) globalThis.window?.dispatchEvent(new Event(name));
}

export function missingProgress(current, candidate) {
  const before = progressCounts(current), after = progressCounts(candidate);
  return Object.keys(after).some(k => k === 'exp' ? after.level === before.level && after.exp > before.exp : after[k] > before[k]);
}

function applyValues(values, storage) {
  const done = [];
  try {
    for (const [key,value] of Object.entries(values)) {
      const was = storage.getItem(key);
      if (value === was) continue;
      if (value === null) storage.removeItem(key); else storage.setItem(key,value);
      done.push({key,was,value});
    }
  } catch (error) {
    for (const {key,was,value} of done.reverse()) {
      if (storage.getItem(key) !== value) continue;
      if (was === null) storage.removeItem(key); else storage.setItem(key,was);
    }
    throw error;
  }
  return done.length;
}

export function restoreProgress(copies, storage = localStorage) {
  const current = createBackupPayload(storage).data;
  const merged = mergedProgress(current, copies, current[ownerKey]);
  const changes = Object.fromEntries(recoveryKeys.filter(k=>merged[k] !== current[k]).map(k=>[k,merged[k]]));
  return applyValues(changes,storage);
}

// Merge private snapshots from this owner. An initialized empty game often already
// has default settings, so use the paired backup as the base on a fresh install.
export function restorePrivateData(copies, storage = localStorage) {
  const current = createBackupPayload(storage).data, owner=current[ownerKey];
  if (!owner) throw new Error('Scegli il tuo profilo.');
  const compatible=copies.filter(c=>c?.data?.[ownerKey]===owner);
  const base={...current}, fresh=!hasProgress(current);
  for (const copy of [...compatible].reverse()) {
    for (const [k,v] of Object.entries(copy.data)) {
      if (k===AURA_KEY) continue; // unione per ripetizione anche su un telefono vuoto
      if (k===TEMPLATE_KEY && parse(current[k],null)?.items?.length) continue;
      if (!backupKey(k) || k===ownerKey || typeof v!=='string') continue;
      if (k===archiveKey || !(k in current) || fresh) base[k]=v;
    }
    if (copy.data[cut]) {
      const saved=parse(copy.data[cut],{}), local=parse(current[cut],{});
      const merged=fresh ? {...local,...saved} : {...saved,...local};
      Object.assign(merged,fresh ? joinMaps(local,saved) : joinMaps(saved,local));
      for (const k of ['completed','xpAwarded'])
        merged[k]=fresh ? {...local[k],...saved[k]} : {...saved[k],...local[k]};
      base[cut]=JSON.stringify(merged);
    }
  }
  const fuel=prefix+'fuel_log_v1';
  if (compatible.some(c=>c.data[fuel])) {
    const days={...parse(current[fuel],{})};
    for (const copy of compatible) for (const [date,items] of Object.entries(parse(copy.data[fuel],{}))) {
      if (isoDate(date) && Array.isArray(items)) days[date]=union(days[date],items,rowId);
    }
    base[fuel]=JSON.stringify(days);
  }
  const data=mergedProgress(base,[{data:current},...compatible],owner);
  return applyValues(data,storage);
}

export function importDeviceBackup(payload, storage = localStorage) {
  if (!obj(payload?.data)) throw new Error('Backup non valido.');
  const currentOwner = storage.getItem(ownerKey), fileOwner = payload.data[ownerKey];
  if (currentOwner && fileOwner && fileOwner !== currentOwner) throw new Error('La copia appartiene a un altro profilo.');
  const entries = Object.entries(payload.data).filter(([key,value])=>backupKey(key) && (key!==ownerKey || value) && (typeof value==='string' || value===null));
  return applyValues(Object.fromEntries(entries),storage);
}

// A separate IndexedDB database survives a reset of localStorage on the same origin.
let opened;
function openCopies() {
  if (!opened) opened = new Promise((resolve,reject) => {
    const req = indexedDB.open('solo_progress_copies_v1', 1);
    let expired = false;
    const timer = setTimeout(()=>{expired=true;reject(new Error('Archivio in attesa.'));},6000);
    req.onupgradeneeded = () => req.result.createObjectStore('copies', {keyPath:'id'}).createIndex('owner','owner');
    req.onsuccess = () => { clearTimeout(timer); const db = req.result; if (expired) { db.close(); return; } db.onversionchange = () => { db.close(); opened = null; }; resolve(db); };
    req.onerror = () => { clearTimeout(timer); reject(req.error); };
  }).catch(e => { opened = null; throw e; });
  return opened;
}
export async function savedCopies(owner) {
  const db = await openCopies();
  return new Promise((resolve,reject) => {
    const req = db.transaction('copies').objectStore('copies').index('owner').getAll(owner);
    req.onsuccess = () => resolve(req.result.reverse()); req.onerror = () => reject(req.error);
  });
}
export async function ownedLocalCopies(owner, storage = localStorage) {
  const points=[];
  for (const key of historyKeys) {
    try {points.push(...readLegacyPoints(storage,key));} catch { /* Older copies may be unreadable. */ }
  }
  try {points.push(...await savedCopies(owner));} catch { /* Available copies can still be recovered. */ }
  return points.sort((a,b)=>String(b.createdAt).localeCompare(String(a.createdAt)))
    .map(p=>p.payload).filter(p=>p?.data?.[ownerKey]===owner);
}
export async function checkpoint(storage = localStorage) {
  const owner = storage.getItem(ownerKey);
  if (!owner) return;
  const data = Object.fromEntries([ownerKey,...recoveryKeys].map(k=>[k,storage.getItem(k)]).filter(([,v])=>v != null));
  if (!hasProgress(data)) return;
  const id = owner + '/' + localDateKey(), db = await openCopies();
  return new Promise((resolve,reject) => {
    const tx = db.transaction('copies','readwrite'), store = tx.objectStore('copies');
    const req = store.index('owner').getAll(owner);
    req.onsuccess = () => {
      const previous = req.result.find(p=>p.id === id);
      const merged = mergedProgress(data, previous ? [previous.payload] : [], owner);
      if (previous && recoveryKeys.every(k=>previous.payload.data[k] === merged[k])) return;
      const createdAt = new Date().toISOString();
      store.put({id,owner,createdAt,payload:{app:'solo-leveling-fit',exportedAt:createdAt,data:merged}});
      for (const old of req.result.filter(p=>p.id !== id).slice(0,-29)) store.delete(old.id);
    };
    tx.oncomplete = resolve; tx.onabort = tx.onerror = () => reject(tx.error);
  });
}

let checkpointTimer, reportedAt = 0;
export function scheduleCheckpoint() {
  clearTimeout(checkpointTimer);
  checkpointTimer = setTimeout(()=>checkpoint().catch(()=>{}), 350);
}
export function writeLocal(key, value, storage = localStorage) {
  try {
    if (storage.getItem(key) === value) return true;
    storage.setItem(key, value);
    if (recoveryKeys.includes(key)) scheduleCheckpoint();
    if (backupKey(key)) globalThis.window?.dispatchEvent(new Event('solo-backup-changed'));
    return true;
  } catch {
    if (Date.now() - reportedAt > 6000 && typeof window !== 'undefined') {
      reportedAt = Date.now();
      window.dispatchEvent(new CustomEvent('solo-save-failed'));
    }
    return false;
  }
}

export function archivedWorkouts(rows, owner) {
  const list = [];
  for (const row of rows) {
    if (row.owner !== owner || !row.finished || !Number.isFinite(row.at) || !(row.activeMs>0) || !row.title) continue;
    const date = localDateKey(new Date(row.at));
    if (row.exerciseId === 'mma-friday' && !row.routineComplete) continue;
    const friday = row.exerciseId === 'mma-friday';
    const title = friday ? 'MMA del venerdì' : row.mode === 'riflessi' ? 'Riflessi · '+row.title
      : row.cameraView ? 'Lezione MMA · '+row.title : row.title;
    const total = friday && row.routineSeconds > 0 ? Math.round(row.routineSeconds/60) : null;
    list.push({id:'replay-'+row.id, ts:new Date(row.at).toISOString(), date, kind:'mma',
      title, minutes:total || Math.round(row.activeMs/60000) || null, note:total ? 'Durata della seduta salvata nel replay.' : 'Minuti di lavoro registrati nel replay.',
      ...(isoDate(row.scheduledDate) && {scheduledDate:row.scheduledDate}), source:'replay'});
  }
  return {data:{[ownerKey]:owner,[training]:JSON.stringify(list)}};
}
