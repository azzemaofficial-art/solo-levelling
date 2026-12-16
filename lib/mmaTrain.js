// Registro degli allenamenti veri del coach MMA con camera. Ogni ripetizione della combo diventa un
// esempio ETICHETTATO: cosa ha capito il coach + il giudizio di Emanuele (👍/👎 e i colpi letti male).
// Solo lo scheletro (lib/mmaClips.js), niente video. Va nella lista mma_train:<chatId> (kind train,
// lib/mmaClipStore.js). La clip resta in sospeso finché arriva il giudizio; se la rete manca resta in
// coda sul telefono e riparte alla volta dopo. Niente qui può bloccare l'allenamento.
import { encodeClip, readChatId } from './mmaClips.js';
import { trainOutbox, flushReviews } from './mmaReplay.js';

export const TRAIN_VERSION = 'v7';
export const TRAIN_MAX_CHARS = 149000; // il server ne accetta 150.000, compresi kind e data
export const QUEUE_KEY = 'shadow_monarch_mma_train_queue';
const SWITCH_KEY = 'shadow_monarch_mma_train_log';

const r = Math.round;
const r3 = (x) => (Number.isFinite(x) ? Math.round(x * 1000) / 1000 : null);
const mil = (x) => (Number.isFinite(x) ? Math.round(x * 1000) : null); // 0–1 → millesimi

// Interruttore nel setup: acceso di default (l'ha chiesto Emanuele). Spento = nessuna clip train e la
// coda non ancora partita si butta.
export const readTrainLog = () => { try { return localStorage.getItem(SWITCH_KEY) !== '0'; } catch { return true; } };
export const saveTrainLog = (on) => {
  try { localStorage.setItem(SWITCH_KEY, on ? '1' : '0'); if (!on) { localStorage.removeItem(QUEUE_KEY); void trainSender.clear(readChatId()); } } catch { /* storage */ }
};

// ── La clip della ripetizione ──────────────────────────────────────────────────
// frames: judge.frames() (già con sinistra/destra raddrizzati); from/to: finestra della ripetizione;
// go: il momento del "VIA"; calib: fotogrammi della guardia in calibrazione (per rigiocare la clip
// col motore com'era in app); result: il giudizio del coach; gestures: i gesti visti (al sacco quelli
// abbinati ai contatti); bag: useMmaBag().snapshot(); bagScore: colpi a segno; phone: modello e numeri
// della camera. Tutti i tempi sono in ms dall'inizio della clip.
export function buildTrainClip({
  frames, from = -Infinity, to = Infinity, go = null, calib = [], aspect = null,
  rep = null, session = null, n = null, combo = {}, moves = [], stance = 'orthodox', templates = false,
  result = null, gestures = [], bag = null, bagScore = null, phone = null, series = null, motion = null,
} = {}) {
  const first = (frames || []).find((f) => f.t >= from && f.t <= to && Array.isArray(f.world) && f.world.length > 28);
  if (!first || !result) return null;
  const t0 = first.t;
  const rel = (t) => (Number.isFinite(t) ? r(t - t0) : null);
  const seen = (gestures || []).map((g) => ({
    move: g.move || null, kind: g.kind || null, limb: g.limb || null, S: g.S || null, side: g.side || null,
    start: rel(g.start), peakT: rel(g.peakT), end: rel(g.end), reach: r3(g.reach),
    // misure mostrate a Emanuele: servono a ritarare soglie e gradi sui colpi veri
    ...(g.speed != null ? { speed: g.speed, impactMs: g.impactMs, rot: g.rotation, ext: g.maxExt ?? null } : {}),
    ...(g.unsure ? { unsure: true } : {}),
    ...(g.hit != null ? { hit: Boolean(g.hit) } : {}),
    ...(g.sideFromContact ? { sideFromContact: g.sideFromContact } : {}),
    ...(g.heard != null ? { heard: rel(g.heard) } : {}), // colpo sentito dal microfono (orologio del microfono)
  }));
  const mv = result.moves || [];
  const coach = {
    total: result.total ?? null, grade: result.grade || null,
    st: mv.map((m) => m.status),             // stato di ogni colpo atteso (ok, partial, missing, guided)
    sc: mv.map((m) => r(m.score || 0)),      // voto di ogni colpo
    g: mv.map((m) => (m.gesture ? (gestures || []).indexOf(m.gesture) : -1)), // gesto abbinato (indice in seen)
    is: mv.map((m) => (m.issues || []).map((it) => it.key).filter(Boolean)),   // problemi trovati
  };
  const cal = calib?.length ? encodeClip(calib.map((f, i) => ({ ...f, t: Number.isFinite(f.t) ? f.t : i * 33 }))) : null;
  const clip = encodeClip(frames, {
    from, to,
    ver: TRAIN_VERSION, rep, session, n, series, motion,
    combo: combo?.id ?? null, name: combo?.name ?? null, expected: moves, stance, templates: Boolean(templates),
    bagOn: Boolean(bag), aspect: r3(aspect), go: rel(go),
    ok: null, wrong: [],
    coach, seen,
    bag: bag ? bagPart(bag, bagScore, rel, t0, to) : null,
    phone: phonePart(phone),
    cal: cal ? { j: cal.j, w: cal.w, p: cal.p } : null,
  });
  return clip;
}

// ── Clip libera: lezioni, round e riflessi ─────────────────────────────────────
// Stesso registro delle combo (kind train), ma senza giudizio del coach né 👍/👎: solo scheletro,
// gesti visti e da dove arriva (src = modo della seduta). Gli script di analisi la contano a parte.
export const FREE_LIMITS = { perSession: 15, gapMs: 6000 };
export function buildFreeClip({ frames, src, ex = null, sessionTitle = null, session = null, n = null, title = null, round = null, aspect = null, mirrored = null, gestures = [], bookmarked = false, phone = null } = {}) {
  if (!src) return null;
  const t0 = (frames || []).find((f) => Array.isArray(f.world) && f.world.length > 28)?.t;
  if (t0 == null) return null;
  const seen = (gestures || []).filter((x) => x.g).map(({ g, label }) => ({
    move: g.move || null, kind: g.kind || null, limb: g.limb || null, S: g.S || null, label: label || null,
    start: r(g.start - t0), peakT: Number.isFinite(g.peakT) ? r(g.peakT - t0) : null, end: r(g.end - t0), reach: r3(g.reach),
    ...(g.speed != null ? { speed: g.speed, impactMs: g.impactMs, rot: g.rotation, ext: g.maxExt ?? null } : {}),
    ...(g.unsure ? { unsure: true } : {}),
  }));
  return encodeClip(frames, {
    ver: TRAIN_VERSION, src, ex, sessionTitle, session, rep: `${src}${n}`, n, name: title, round, mirrored, aspect: r3(aspect),
    bookmarked: Boolean(bookmarked), ok: null, wrong: [], seen, phone: phonePart(phone),
  });
}

// sacco: rettangolo e asse (millesimi dell'immagine), zone, contatti e movimento per fotogramma
function bagPart(bag, score, rel, t0, to) {
  const box = bag.box || {}, axis = bag.axis || {}, z = bag.zones;
  const motion = (bag.motion || []).filter((m) => m[0] >= t0 && m[0] <= to);
  return {
    rect: [mil(box.x0), mil(box.y0), mil(box.x1), mil(box.y1)], axis: [mil(axis.xTop), mil(axis.xBot)], width: mil(bag.width),
    zones: z ? [mil(z.head), mil(z.body), mil(z.low)] : null,
    hits: score ? score.hits : null, total: score ? score.total : null, hit: score ? score.hit.map((h) => (h ? 1 : 0)) : null,
    // zona giusta per colpo (1/0, null = non si sa) e colpi a segno sentiti dal microfono
    zone: score?.zone ? score.zone.map((z) => (z == null ? null : z ? 1 : 0)) : null, heard: score?.heard ?? null,
    // microfono: stato (on, denied, none, off) e i colpi sentiti, solo tempo e livelli in dB (db sopra il
    // fondo, a attacco, d discesa, ok colpo o quasi-colpo): servono a ritarare lib/mmaBagSound.js. Mai audio.
    mic: bag.mic ?? null,
    sounds: Array.isArray(bag.sounds) ? bag.sounds.filter((s) => s.t >= t0 - 100 && s.t <= to).map((s) => ({ t: rel(s.t), db: s.db, a: s.a, d: s.d, ok: s.ok })) : null,
    contacts: (bag.contacts || []).map((c) => ({ t: rel(c.t), S: c.S, limb: c.limb === undefined ? 'arm' : c.limb, zone: c.zone, strength: c.strength, sure: c.sure !== false, by: c.by || null })),
    // per fotogramma: x spostamento e v velocità (centesimi di pixel della miniatura 32×32), e tremolio
    // (centesimi), u sacco visibile (1/0), z impulso (centesimi, 0 = niente)
    motion: {
      t: motion.map((m) => rel(m[0])),
      x: motion.map((m) => r((m[1] || 0) * 100)),
      v: motion.map((m) => r((m[2] || 0) * 100)),
      e: motion.map((m) => (Number.isFinite(m[3]) ? r(m[3] * 100) : null)),
      u: motion.map((m) => (m[4] ? 1 : 0)),
      z: motion.map((m) => r((m[5] || 0) * 100)),
    },
  };
}

function phonePart(phone) {
  if (!phone) return null;
  const s = phone.stats || {};
  return {
    model: phone.model || null, cam: phone.cam || null,
    rps: Number.isFinite(s.resultsPerSec) ? Math.round(s.resultsPerSec * 10) / 10 : null, ...(s.camFps != null ? { camFps: s.camFps } : {}),
    waitMs: s.waitMs ?? null, delayMs: s.imageDelayMs ?? null, synced: s.synced ?? null,
  };
}

export const clipChars = (clip) => JSON.stringify(clip).length;

// Sotto il limite del server: prima via il 3D (w), poi il movimento del sacco per fotogramma, poi un
// fotogramma sì e uno no. "cut" dice cosa è stato tolto. Troppo grande comunque → null (non parte).
export function fitClip(clip, max = TRAIN_MAX_CHARS) {
  if (!clip) return null;
  let c = clip;
  if (clipChars(c) <= max) return c;
  c = { ...c, w: null, cut: ['w'] };
  if (clipChars(c) <= max) return c;
  if (c.bag?.motion) {
    c = { ...c, bag: { ...c.bag, motion: null }, cut: [...c.cut, 'bagMotion'] };
    if (clipChars(c) <= max) return c;
  }
  const half = (a) => (Array.isArray(a) ? a.filter((_, i) => i % 2 === 0) : a);
  c = { ...c, t: half(c.t), p: half(c.p), cut: [...c.cut, 'half'] };
  return clipChars(c) <= max ? c : null;
}

// ── Il giudizio di Emanuele ────────────────────────────────────────────────────
// ok: true (👍 ha capito), false (👎 non ha capito), null (nessun giudizio).
// wrong: indici dei colpi attesi letti male (si segnano toccando i colpi dopo il 👎).
export const NO_VOTE = Object.freeze({ ok: null, wrong: [] });
export const castVote = (vote, ok) => (ok ? { ok: true, wrong: [] } : { ok: false, wrong: [...(vote?.ok === false ? vote.wrong || [] : [])] });
export function toggleWrong(vote, i) {
  if (vote?.ok !== false || !Number.isInteger(i) || i < 0) return vote;
  const s = new Set(vote.wrong || []);
  if (s.has(i)) s.delete(i); else s.add(i);
  return { ok: false, wrong: [...s].sort((a, b) => a - b) };
}
export const withVote = (clip, vote) => (clip ? { ...clip, ok: vote?.ok ?? null, wrong: vote?.ok === false ? [...(vote.wrong || [])] : [] } : null);

// quanto aspettare prima di mandare: col 👍 poco (un ripensamento), col 👎 il tempo di toccare i colpi
export const WAIT = { none: 20000, up: 1500, down: 12000 };
export const voteWait = (vote) => (vote?.ok === true ? WAIT.up : vote?.ok === false ? WAIT.down : WAIT.none);

// Clip in sospeso della ripetizione appena finita. Parte: col giudizio (dopo l'attesa qui sopra),
// all'inizio della ripetizione dopo o alla chiusura (flush), o dopo 20 s senza giudizio. Se il
// giudizio cambia dopo l'invio, riparte la clip intera (l'analisi tiene l'ultima della ripetizione).
export function createTrainPending({ send, stage, later = (fn, ms) => setTimeout(fn, ms), cancel = (id) => clearTimeout(id) } = {}) {
  let p = null;
  const flush = () => {
    if (!p) return false;
    if (p.timer != null) { cancel(p.timer); p.timer = null; }
    if (p.sent) return false;
    p.sent = true;
    try { send([fitClip(withVote(p.clip, p.vote))]); } catch { /* mai bloccare l'allenamento */ }
    return true;
  };
  const arm = (ms) => {
    // Il voto può arrivare dopo. La ripetizione va su disco subito.
    stage?.([fitClip(withVote(p.clip, p.vote))]);
    if (p.timer != null) cancel(p.timer);
    p.timer = later(flush, ms);
  };
  return {
    hold: (clip) => { flush(); p = clip ? { clip, vote: NO_VOTE, sent: false, timer: null } : null; if (p) arm(WAIT.none); },
    vote: (vote) => { if (!p) return; p.vote = vote; p.sent = false; arm(voteWait(vote)); },
    flush,
    waiting: () => Boolean(p && !p.sent),
  };
}

// Ogni ripetizione ha un'identità stabile. Un nuovo voto sostituisce la
// versione in attesa, ma una risposta tardiva non può cancellarlo.
export async function postTrain(items, chatId) {
  try {
    const res = await fetch('/api/nvidia/visual', {
      method:'POST', headers:{'Content-Type':'application/json'},
      signal:globalThis.AbortSignal?.timeout?.(20000),
      body:JSON.stringify({chatId,poseClip:{kind:'train',items}}),
    });
    if (!res.ok) return 'retry';
    const receipt=await res.json();
    return receipt.ok===true && receipt.stored===items.length ? 'ok' : 'retry';
  } catch { return 'retry'; }
}

export function createTrainSender({outbox=trainOutbox, post=postTrain, chatId=readChatId,
  enabled=readTrainLog, storage=()=>globalThis.localStorage, group=6}={}) {
  const listeners=new Set();
  const memory=new Map();
  let writes=Promise.resolve(), uploads=Promise.resolve(), revision=0;
  const active=owner=>Boolean(owner && owner===chatId() && enabled());
  const emit=(rows,state)=>{
    for (const fn of listeners) for (const row of rows) fn(row.clip,state,row.owner);
  };
  const idFor=(owner,c)=>'train/'+owner+'/'+c.session+'/'+c.rep;
  const makeRow=(owner,clip)=>({id:idFor(owner,clip),owner,clip,token:crypto.randomUUID()});
  const enqueue=work=>(writes=writes.then(work).catch(()=>false));

  function stage(items) {
    const owner=chatId();
    if (!active(owner)) return Promise.resolve(false);
    const rows=items.filter(Boolean).map(clip=>{
      revision=Math.max(Date.now(),revision+1);
      return makeRow(owner,{...clip,revision});
    });
    if (!rows.length) return Promise.resolve(false);
    emit(rows,'saving');
    return enqueue(async()=>{
      if (!active(owner)) return false;
      try {
        await outbox.put(rows);
        for (const row of rows) memory.delete(row.id);
        emit(rows,'saved');
      } catch {
        // Mantieni una possibilità di invio anche se iOS rifiuta la scrittura.
        for (const row of rows) memory.set(row.id,row);
        emit(rows,'volatile');
      }
      return true;
    });
  }

  async function pending(owner) {
    const map=new Map();
    try {
      for (const row of await outbox.list(owner)) map.set(row.id,row);
      // Importa la coda della versione precedente una sola volta. Se
      // IndexedDB è pieno o manca il profilo, lascia intatto l'originale.
      const local=storage(), raw=local?.getItem(QUEUE_KEY);
      if (raw && active(owner) && local.getItem('shadow_monarch_tg_chat_id')===owner) {
        const clips=JSON.parse(raw);
        if (Array.isArray(clips) && clips.every(c=>c?.rep!=null)) {
          const rows=clips.filter(c=>!map.has(idFor(owner,c))).map(c=>makeRow(owner,c));
          if (rows.length) await outbox.put(rows);
          if (active(owner) && local.getItem(QUEUE_KEY)===raw) local.removeItem(QUEUE_KEY);
          for (const row of rows) map.set(row.id,row);
        }
      }
    } catch { /* l'originale non viene cancellato */ }
    for (const [id,row] of memory) if (row.owner===owner) map.set(id,row);
    return [...map.values()].sort((a,b)=>(a.clip.revision||0)-(b.clip.revision||0));
  }

  async function drain(owner) {
    await writes;
    if (!active(owner)) return;
    const rows=await pending(owner);
    for (let i=0;i<rows.length;i+=group) {
      if (!active(owner)) return;
      const batch=rows.slice(i,i+group);
      const result=await post(batch.map(r=>r.clip),owner).catch(()=>'retry');
      if (result!=='ok') {
        emit(rows.slice(i).filter(r=>!memory.has(r.id)),'queued');
        break;
      }
      // Le scritture continuano anche durante un invio lento. Elimina solo
      // la revisione confermata, inclusa l'eventuale vecchia copia su disco.
      await enqueue(async()=>{
        const confirmed=batch.filter(r=>!memory.has(r.id) || memory.get(r.id).token===r.token);
        try {
          const current=new Map((await outbox.list(owner)).map(r=>[r.id,r]));
          const stale=confirmed.filter(r=>memory.has(r.id) && current.has(r.id) &&
            (current.get(r.id).clip.revision||0)<r.clip.revision).map(r=>current.get(r.id));
          await outbox.remove([...confirmed,...stale]);
          emit(confirmed.filter(r=>!current.has(r.id) || current.get(r.id).token===r.token || memory.has(r.id)),'confirmed');
        } catch { emit(confirmed,'confirmed'); }
        for(const row of confirmed) memory.delete(row.id);
      });
    }
  }
  function retry() {
    const owner=chatId();
    return uploads=uploads.then(()=>drain(owner)).catch(()=>{});
  }
  function clear(owner) {
    return enqueue(async()=>{
      for (const [id,row] of memory) if (row.owner===owner) memory.delete(id);
      await outbox.remove(await outbox.list(owner));
    });
  }
  return {stage, retry, clear,
    send:items=>stage(items).then(ok=>ok && retry()),
    subscribe(fn){listeners.add(fn);return ()=>listeners.delete(fn);},
  };
}

export const trainSender=createTrainSender();

export function startTrainingSync() {
  const sync=()=>{
    if (!readChatId() || !readTrainLog() || navigator.onLine===false || document.hidden) return;
    void trainSender.retry();
    void flushReviews().catch(()=>{});
  };
  const timer=setInterval(sync,60000);
  window.addEventListener('online',sync);
  document.addEventListener('visibilitychange',sync);
  sync();
  return ()=>{
    clearInterval(timer);
    window.removeEventListener('online',sync);
    document.removeEventListener('visibilitychange',sync);
  };
}
