// The training register receives the review payload. The separate private backup
// can also preserve original frames after the owner pairs this device.
import { roundCoverage } from './mmaRoundRecording.js';
import { inspectArms } from './armVisibility.js';
import { CLIP_JOINTS, readChatId } from './mmaClips.js';
import { rotationAnnotations, summarizeRotation } from './mmaRotationReview.js';

const DATABASE = 'solo_mma_replay_v1';
let opening;
function database() {
  if (!opening) opening = new Promise((resolve, reject) => {
    const req = indexedDB.open(DATABASE, 1);
    let expired = false;
    const timeout = setTimeout(() => { expired = true; reject(new Error('Archivio in attesa. Chiudi eventuali altre schede di Solo Levelling e riprova.')); }, 6000);
    req.onupgradeneeded = () => {
      for (const name of ['sessions', 'reps', 'frames', 'outbox']) {
        const store = req.result.createObjectStore(name, { keyPath: 'id' });
        if (name === 'reps') store.createIndex('session', 'session');
      }
    };
    req.onsuccess = () => { clearTimeout(timeout); if (expired) { req.result.close(); return; } req.result.onversionchange = () => { req.result.close(); opening = null; }; resolve(req.result); };
    req.onerror = () => { clearTimeout(timeout); reject(req.error); };
  }).catch(err => { opening = null; throw err; });
  return opening;
}

async function transaction(names, mode, work) {
  const db = await database();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(names, mode);
    const req = work(tx);
    const timeout = setTimeout(() => {
      try { tx.abort(); } catch { /* Already completed. */ }
      reject(new Error('Il salvataggio dei replay non risponde. Riprova.'));
    }, 10000);
    tx.oncomplete = () => {
      clearTimeout(timeout);
      if (mode === 'readwrite' && names !== 'outbox') globalThis.window?.dispatchEvent(new Event('solo-replay-changed'));
      resolve(req?.result);
    };
    tx.onabort = tx.onerror = () => { clearTimeout(timeout); reject(tx.error || new Error('Archivio indisponibile')); };
  });
}

export const sessions = async () => (await transaction('sessions', 'readonly', tx => tx.objectStore('sessions').getAll())).filter(row => row.owner === readChatId());
export async function getOwnSession(id) {
  if (!id) return null;
  const session=await transaction('sessions','readonly',tx=>tx.objectStore('sessions').get(id));
  return session?.owner===readChatId() ? session : null;
}
export const repetitions = id => transaction('reps', 'readonly', tx => tx.objectStore('reps').index('session').getAll(id));
// Conferma che anche i dati del replay siano qui. Una sincronizzazione
// parziale può avere ripristinato soltanto la scheda della ripetizione.
export async function localReplays(sessionId) {
  const owner=readChatId();
  if (!await getOwnSession(sessionId)) return [];
  const rows=await repetitions(sessionId);
  if (!rows.length) return [];
  const found=new Set();
  await transaction('frames','readonly',tx=>{
    const store=tx.objectStore('frames');
    for(const row of rows) {
      const match=store.getKey(row.id);
      match.onsuccess=()=>{ if (match.result===row.id) found.add(row.id); };
    }
  });
  return readChatId()===owner ? rows.filter(row=>found.has(row.id)) : [];
}
export const getFrames = id => transaction('frames', 'readonly', tx => tx.objectStore('frames').get(id));
export const newSession = (title, mode) => ({ id: crypto.randomUUID(), owner: readChatId(), at: Date.now(), title, mode, finished: false });
export const putSession = row => transaction('sessions', 'readwrite', tx => tx.objectStore('sessions').put(row));
export const getRep = id => transaction('reps','readonly',tx => tx.objectStore('reps').get(id));

// Verify the parent record inside the same transaction before importing a replay.
export async function restoreReplayRecord(kind, row, owner) {
  const storeName = {seduta:'sessions',ripetizione:'reps',fotogrammi:'frames'}[kind];
  if (!storeName || !owner || readChatId()!==owner || !row?.id) throw new Error('Profilo del replay non valido.');
  const db = await database();
  return new Promise((resolve,reject)=>{
    const tx = db.transaction(['sessions','reps','frames'],'readwrite');
    let changed = false;
    const read = (store,id,fn) => {const req=tx.objectStore(store).get(id); req.onsuccess=()=>fn(req.result);};
    const put = value => {tx.objectStore(storeName).put(value); changed=true;};
    const fail = () => tx.abort();
    const newest = (a,b) => (a?.updatedAt || 0)>=(b?.updatedAt || 0) ? a : b;
    function merge(old) {
      if (!old) return put(row);
      if (kind==='seduta') {
        if (old.owner!==owner) return fail();
        if (old.finished && !row.finished) return;
        if ((row.finished && !old.finished) || (row.updatedAt || row.at)>(old.updatedAt || old.at)) put(row);
      } else if (kind==='fotogrammi' && !old.movie && row.movie && old.saved?.length===row.saved?.length) {
        put({...old,movie:row.movie});
      } else if (kind==='ripetizione') {
        if (old.session!==row.session) return fail();
        const notes=new Map();
        for (const n of [...(old.notes || []),...(row.notes || [])]) {
          const key=feedbackKey(n); notes.set(key,newest(n,notes.get(key)) || n);
        }
        const next={...old,notes:[...notes.values()]};
        for (const field of ['feedback','rotationReview']) {
          const value=newest(old[field],row[field]); if (value) next[field]=value;
        }
        if ((row.verdictAt || 0)>(old.verdictAt || 0)) {next.verdict=row.verdict; next.verdictAt=row.verdictAt;}
        if (JSON.stringify(next)!==JSON.stringify(old)) put(next);
      }
    }
    if (kind==='seduta') {
      if (row.owner!==owner) return fail();
      read('sessions',row.id,merge);
    } else {
      const withParent = rep => {
        if (!rep?.session) return fail();
        read('sessions',rep.session,s=>s?.owner===owner ? read(storeName,row.id,merge) : fail());
      };
      if (kind==='ripetizione') withParent(row); else read('reps',row.id,withParent);
    }
    tx.oncomplete=()=>resolve(changed);
    tx.onabort=tx.onerror=()=>reject(tx.error || new Error('Replay senza una seduta del profilo.'));
  });
}
export const feedbackKey = f => f.rotation ? (f.movement ? 'torso-rotation-'+f.frame : 'torso-rotation') : [f.frame,f.side,f.joint].join('-');
export async function saveFeedback(id, feedback) {
  await transaction('reps','readwrite',tx => {
    const store=tx.objectStore('reps'), req=store.get(id);
    req.onsuccess=()=>{
      const row=req.result;
      if (!row) { tx.abort(); return; }
      if (feedback.rotation) {
        const ratings=rotationAnnotations(row), previous=ratings.find(f=>f.frame===feedback.frame);
        if (previous && previous.updatedAt>feedback.updatedAt) return;
        const notes=[...(row.notes || []).filter(f=>!f.rotation),...ratings.filter(f=>f.frame!==feedback.frame),feedback];
        const latest=!ratings.length || feedback.updatedAt>=ratings[0].updatedAt ? feedback : ratings[0];
        store.put({...row,notes,rotationReview:latest});
      } else {
        const notes=(row.notes || []).filter(f=>feedbackKey(f)!==feedbackKey(feedback));
        store.put({...row,feedback,verdict:feedback.verdict || row.verdict,verdictAt:feedback.verdict ? feedback.updatedAt : row.verdictAt,notes:[...notes,feedback]});
      }
    };
  });
  const updated = await getRep(id);
  globalThis.window?.dispatchEvent(new Event('mma-rotation-reviewed'));
  return updated;
}

export function packFrame(frame, first) {
  const guard = {};
  for (const side of ['L','R']) if (frame.guardKnown?.[side]) guard[side] = frame.guard[side];
  return { t: Math.round(frame.t - first), guard, points: CLIP_JOINTS.map(i => {
    const p = frame.points?.[i];
    if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.y)) return null;
    return [Math.round(p.x * 1000), Math.round(p.y * 1000), Math.round((p.visibility ?? 0) * 100)];
  }) };
}

// Some WebKit storage modes reject Blobs in an IndexedDB transaction. Keep
// the original image bytes and MIME type, and materialize only the open frame.
export async function encodeReplayPhoto(photo) {
  if (!photo) return null;
  try { return {bytes:await photo.arrayBuffer(),type:photo.type}; }
  catch { return null; } // The pose and the other frames are still available.
}

export function replayPhotoBlob(photo) {
  if (photo instanceof Blob) return photo;
  return photo?.bytes instanceof ArrayBuffer ? new Blob([photo.bytes],{type:photo.type}) : null;
}

export async function captureRep({ session, frames, photoAt, aspect, mirrored, title, gestures = [], explanation = '', round, bookmarked = false,
  packed, recording, movie, movieStart, first=frames?.[0]?.t }) {
  if (!session || (!frames?.length && !recording)) return null;
  // Copy the exact timestamp matches before the rolling camera buffer is released.
  const saved = packed ? await Promise.all(packed.map(async f => ({...f,photo:await f.photo || null}))) : await Promise.all(frames.map(async f => ({
    ...packFrame(f, first), photo: await encodeReplayPhoto(await photoAt?.(f.t)),
  })));
  const video = await movie;
  if (!saved.length && !video) return null;
  if (!saved.length) saved.push(packFrame({t:first},first)); // nessuna posizione stimata
  const row = { id: crypto.randomUUID(), session: session.id, sessionAt:session.at, at: Date.now(), first, title, round, bookmarked, explanation, aspect: aspect || 1, mirrored,
    ...(recording && {recording:{...recording,...roundCoverage(saved,recording.duration),video:!!video,incomplete:!!video?.incomplete}}),
    ...(video?.incomplete && {videoIncomplete:true}),
    ...(video && {videoType:video.type,videoBytes:video.bytes.byteLength,videoOffset:Number.isFinite(movieStart)?Math.round(movieStart-first):0}),
    count: saved.length, duration: recording?.duration ?? saved.at(-1).t, exerciseId:session.exerciseId, sessionMode:session.mode,
    marks: gestures.filter(x => x.g).map(({ g, label, issues = [] }) => ({
      label, side: g.S, start: Math.round(g.start - first), end: Math.round(g.end - first),
      peak: Number.isFinite(g.peakT) ? Math.round(g.peakT - first) : null,
      elbow: g.elbowAngle ?? null, shoulders: g.profileVerified ? g.rotation ?? null : null, guard: g.guardRatio ?? null,
      issues: issues.map(i => ({ key: i.key, text: i.text, measure: i.measure ?? null, ...(Number.isFinite(i.at) ? {at:Math.round(i.at-first)} : {}) })),
    })) };
  const visibility = { samples:0, shoulder:0, elbow:0, wrist:0 };
  for (const f of saved) {
    const active = row.marks.filter(m => (m.side==='L' || m.side==='R') && m.start<=f.t && f.t<=m.end);
    for (const side of new Set(active.map(m => m.side))) {
      const arm = armAt(f,side,row.aspect).points;
      visibility.samples++;
      if(arm[0]) visibility.shoulder++;
      if(arm[1]) visibility.elbow++;
      if(arm[2]) visibility.wrist++;
    }
  }
  row.visibility=visibility;
  row.rotationSample=summarizeRotation(saved,row.aspect);
  await transaction(['reps','frames'], 'readwrite', tx => {
    tx.objectStore('frames').put({ id: row.id, saved, ...(video && {movie:video}) });
    tx.objectStore('reps').put(row);
  });
  return row;
}

export function weekOf(time) {
  const date = new Date(time);
  date.setDate(date.getDate() - (date.getDay() + 6) % 7);
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2,'0'), String(date.getDate()).padStart(2,'0')].join('-');
}

export function armAt(frame, side, aspect) {
  const ids = side === 'R' ? [12, 14, 16] : [11, 13, 15];
  const points = ids.map(id => frame?.points[CLIP_JOINTS.indexOf(id)]).map(p =>
    p && p[2] >= 40 && p[0] > 0 && p[0] < 1000 && p[1] > 0 && p[1] < 1000 ? p : null);
  const image = [];
  for (const [k,p] of (frame?.points || []).entries()) {
    if (p) image[CLIP_JOINTS[k]] = {x:p[0]/1000,y:p[1]/1000,visibility:p[2]/100};
  }
  const offset = side === 'R' ? 3 : 0;
  const states = inspectArms(image,aspect).slice(offset,offset+3);
  if (!points.every(Boolean) || states.some(s=>s!=='clear')) return { points, states, angle:null };
  const [s, e, w] = points;
  const ax = (s[0]-e[0])*aspect, ay = s[1]-e[1], bx = (w[0]-e[0])*aspect, by = w[1]-e[1];
  const a = Math.hypot(ax, ay), b = Math.hypot(bx, by);
  return { points, states, angle: Math.min(a,b) < 12 ? null : Math.round(Math.acos(Math.max(-1, Math.min(1, (ax*bx+ay*by)/(a*b))))*180/Math.PI) };
}

export function feedbackPacket(rep, frames, feedback) {
  const i = feedback.frame;
  const first = feedback.rotation && Number.isFinite(feedback.fromMs) ? frames.findIndex(f=>f.t===feedback.fromMs) : -1;
  const from = Math.max(0, first>=0 ? Math.min(first,i-24) : i-24);
  return { type: 'annotation', id: rep.id + '/' + feedbackKey(feedback), rep:rep.id, session: rep.session, sessionAt:rep.sessionAt, at: rep.at, revision:feedback.updatedAt, title: rep.title,
    round: rep.round, exerciseId:rep.exerciseId, sessionMode:rep.sessionMode, explanation: rep.explanation, aspect: rep.aspect, marks: rep.marks, feedback, joints: CLIP_JOINTS,
    from, frames: frames.slice(from, i + 25).map(({ t, points }) => ({ t, points })) };
}

export async function queueReview(packet, chatId = readChatId()) {
  if (!chatId) throw new Error('Collega il profilo Telegram per inviare al tuo registro privato.');
  await transaction('outbox','readwrite',tx => tx.objectStore('outbox').put({
    id: chatId + '/' + packet.id, chatId, token: crypto.randomUUID(), packet: { ...packet, revision: Date.now() },
  }));
}
let flushing;
export function flushReviews() {
  if (flushing) return flushing.then(() => flushReviews());
  flushing = (async () => {
    const entries = await transaction('outbox','readonly',tx => tx.objectStore('outbox').getAll());
    const sent = [];
    for (const entry of entries.filter(e => e.chatId === readChatId())) {
      const res = await fetch('/api/nvidia/visual', { method:'POST', headers:{'Content-Type':'application/json'},
        body:JSON.stringify({ chatId:entry.chatId, poseClip:{ kind:'review', items:[entry.packet] } }) });
      if (!res.ok || (await res.json()).stored !== 1) break;
      await transaction('outbox','readwrite',tx => {
        const s = tx.objectStore('outbox'), req = s.get(entry.id);
        req.onsuccess = () => { if (req.result?.token === entry.token) s.delete(entry.id); };
      });
      sent.push(entry.token);
    }
    return sent;
  })().finally(() => { flushing = null; });
  return flushing;
}
export const pendingReview = (id, chatId = readChatId()) => transaction('outbox','readonly',tx => tx.objectStore('outbox').get(chatId + '/' + id));

// Stesso archivio locale, senza migrare i replay. Le clip non hanno il
// campo chatId usato dalle vecchie versioni per spedire le sole recensioni.
export const trainOutbox = {
  put(rows) {
    return transaction('outbox','readwrite',tx=>{
      const store=tx.objectStore('outbox');
      for (const row of rows) store.put(row);
    });
  },
  async list(owner) {
    const rows=await transaction('outbox','readonly',tx=>tx.objectStore('outbox').getAll());
    return rows.filter(r=>r.owner===owner && r.clip && r.id.startsWith('train/'));
  },
  remove(rows) {
    return transaction('outbox','readwrite',tx=>{
      const store=tx.objectStore('outbox');
      for (const row of rows) {
        const request=store.get(row.id);
        request.onsuccess=()=>{ if (request.result?.token===row.token) store.delete(row.id); };
      }
    });
  },
};

export function reviewCounts(rows) {
  const issues = {}, visibility={samples:0,shoulder:0,elbow:0,wrist:0};
  const verdicts = {confirmed:0, disputed:0, unreviewed:0};
  const confirmedIssues = {}, reviewedReps = [];
  let annotated = 0, corrections = 0, frameCount = 0;
  for (const row of rows) {
    for(const key of Object.keys(visibility)) visibility[key]+=row.visibility?.[key] || 0;
    const verdict = ['confirmed','disputed'].includes(row.verdict) ? row.verdict : 'unreviewed';
    verdicts[verdict]++;
    if (row.feedback || row.rotationReview) annotated++;
    frameCount += row.count;
    const keys = new Set(row.marks.flatMap(m => m.issues.map(i => i.key)));
    if (verdict !== 'unreviewed') reviewedReps.push({id:row.id,verdict,revision:row.verdictAt || 0,issues:[...keys]});
    if (keys.size) corrections++;
    for (const key of keys) {
      issues[key] = (issues[key] || 0) + 1;
      if (verdict === 'confirmed') confirmedIssues[key] = (confirmedIssues[key] || 0) + 1;
    }
  }
  const rotationSamples = rows.filter(r=>r.rotationSample).map(r=>({ id:r.id, round:r.round, usable:r.rotationSample.usable }));
  return { reps:rows.length, annotated, corrections, frames:frameCount, visibility, issues, confirmedIssues, verdicts, reviewedReps, rotationSamples };
}

export async function exportWeek(rows) {
  const items=[];
  for (const session of rows) {
    const reps=await repetitions(session.id);
    const {owner, ...metadata}=session;
    items.push({type:'session',...metadata,revision:metadata.updatedAt,counts:reviewCounts(reps)});
    for (const r of reps.filter(r=>r.notes?.length)) {
      const frames=(await getFrames(r.id))?.saved || [];
      for (const note of r.notes) items.push(feedbackPacket(r,frames,note));
    }
  }
  return {format:'solo-mma-review-v1',items};
}
