// ─────────────────────────────────────────────────────────────────────────────
//  Export dati per l'Alveare Obsidian — usato dal ponte (tools/obsidian-hive.mjs).
//  Auth: ?secret=<HIVE_SECRET>. Ritorna progresso apprendimento + campioni coach.
// ─────────────────────────────────────────────────────────────────────────────
import { GATES, GATE_IDS, normalize, levelOf, initLearn } from '../../lib/learn.js';
import { kvGet, kvCommand, progressRetention } from '../../lib/kv.js';
import { safeEqual } from '../../lib/secrets.js';
import { archiveVerifiedSource, personalBackupStatus, readVerifiedSource } from '../../lib/personalVault.js';
import { EMANUELE_CHAT_ID } from '../../src/utils/fuelPlan.js';

const LEARN_TTL = 2592000; // 30 giorni, come il resto del flusso learn

export default async function handler(req, res) {
  try {
    return await dispatch(req, res);
  } catch (err) {
    // KV irraggiungibile → 503: il ponte Obsidian abortisce invece di scrivere
    // nel vault uno snapshot pieno di zeri (che avvelenerebbe la memoria AI).
    if (err?.name === 'KvError') return res.status(503).json({ ok: false, error: 'kv offline', detail: err.message });
    throw err;
  }
}

async function dispatch(req, res) {
  const secret = process.env.HIVE_SECRET;
  if (!secret) return res.status(403).json({ error: 'HIVE_SECRET non impostato su Vercel' });
  const provided = req.query?.secret || (req.headers?.authorization || '').replace('Bearer ', '');
  if (!safeEqual(String(provided || ''), secret)) return res.status(401).json({ error: 'unauthorized' });

  // SHADOW_BOT_CHAT_ID può contenere più ID (allow-list multi-utente, separati
  // da virgola): senza ?chat_id esplicito, l'alveare Obsidian sincronizza solo
  // il proprietario (primo ID), non la stringa intera come chiave letterale.
  const chatId = req.query?.chat_id || String(process.env.SHADOW_BOT_CHAT_ID || '').split(/[\s,]+/)[0];
  if (!chatId) return res.status(400).json({ error: 'chat_id mancante' });
  res.setHeader('Cache-Control','private, no-store');
  if (req.query?.history === '1') {
    if (chatId !== EMANUELE_CHAT_ID || !safeEqual(String(req.headers?.authorization || ''),'Bearer '+secret))
      return res.status(403).json({error:'Profilo non abilitato.'});
    if (req.method === 'POST') {
      const source = req.body;
      const journal=source?.format==='storico-personale-v1' && Array.isArray(source.meals) &&
        Array.isArray(source.coachSamples) && Array.isArray(source.learning);
      const motion=source?.format==='registro-camera-v1' && Array.isArray(source.records) && source.records.length>0 &&
        source.records.length<=24 && source.records.every(r=>typeof r.id==='string' && Array.isArray(r.clip?.t));
      if (source?.owner !== EMANUELE_CHAT_ID || (!journal && !motion))
        return res.status(400).json({error:'Fonte storica non valida.'});
      return res.status(200).json(await archiveVerifiedSource(source));
    }
    if (req.method !== 'GET') return res.status(405).end();
    if (req.query?.summary === '1') return res.status(200).json(await personalBackupStatus());
    if (req.query?.verify) {
      const source=await readVerifiedSource(req.query.verify);
      return source ? res.status(200).json(source) : res.status(404).end();
    }
    const start = Number(req.query?.offset || 0);
    if (!Number.isSafeInteger(start) || start<0) return res.status(400).end();
    const list={review:'mma_review',train:'mma_train',clips:'mma_clips'}[req.query?.list || 'review'];
    if (!['mma_review','mma_train','mma_clips'].includes(list)) return res.status(400).end();
    const raw = await kvCommand(['LRANGE',list+':'+chatId,start,start+15]);
    const items = raw.map(v=>JSON.parse(v)).filter(v=>!v.owner || String(v.owner)===chatId);
    const cut = start ? null : await kvGet('cut_state:'+chatId);
    return res.status(200).json({items,next:raw.length===16 ? start+16 : null,cut:cut && {
      sessionDoneDate:cut.sessionDoneDate,creatineDate:cut.creatineDate,lastWeighDate:cut.lastWeighDate
    }});
  }

  // ── Modalità RIPRISTINO (?restore=1) ──────────────────────────────────────
  // Recupera lo stato learn da uno snapshot noto (es. dataset/learning.csv
  // dell'alveare), dopo un azzeramento accidentale. Merge-only e monotono:
  // prende il MAX tra stato attuale e valori forniti, non riduce mai nulla,
  // non tocca srs/pending/boss. Vive DENTRO learn-export (funzione già
  // esistente) perché questo progetto Vercel rifiuta i deploy che aggiungono
  // nuove funzioni serverless.
  if (req.query?.restore === '1') {
    const KEY = `tg_learn:${chatId}`;
    const xp = Number(req.query?.xp || 0), streak = Number(req.query?.streak || 0);
    if (![xp,streak].every(v=>Number.isSafeInteger(v) && v>=0)) return res.status(400).json({error:'Valori non validi'});
    // Compare and swap the untouched JSON so a concurrent lesson and empty JSON arrays both survive.
    let cur;
    for (let attempt=0; attempt<4; attempt++) {
      const [old] = await kvCommand(['EVAL',"return {redis.call('GET',KEYS[1]) or ''}",1,KEY]);
      cur = normalize(old ? JSON.parse(old) : initLearn());
      cur.xp = Math.max(Number(cur.xp) || 0,xp);
      cur.streak = Math.max(Number(cur.streak) || 0,streak);
      const [ok] = await kvCommand(['EVAL',`
        if (redis.call('GET',KEYS[1]) or '')~=ARGV[1] then return {0} end
        if ARGV[3]=='0' then redis.call('SET',KEYS[1],ARGV[2]) else redis.call('SET',KEYS[1],ARGV[2],'EX',ARGV[3]) end
        return {1}`,1,KEY,old,JSON.stringify(cur),progressRetention(KEY,LEARN_TTL) || 0]);
      if (ok) break;
      if (attempt===3) return res.status(409).json({error:'Una lezione è in corso. Riprova.'});
    }
    return res.status(200).json({
      ok: true,
      chatId,
      restored: { xp: cur.xp, level: levelOf(cur.xp), streak: cur.streak,
        expiresIn:(await kvCommand(['EVAL',"return {redis.call('TTL',KEYS[1])}",1,KEY]))[0] },
      note: 'merge-only: nessun valore ridotto',
    });
  }

  const learn = normalize((await kvGet(`tg_learn:${chatId}`)) || {});
  const samples = (await kvGet(`coach_samples:${chatId}`)) || [];
  const sessions = (await kvGet(`coach_sessions:${chatId}`)) || [];
  const meals = (await kvGet(`tg_meals:${chatId}`)) || [];
  const profile = (await kvGet(`tg_profile:${chatId}`)) || {};
  const webPrefs = (await kvGet(`web_prefs:${chatId}`)) || {};
  const coachProgress = (await kvGet(`coach_progress:${chatId}`)) || {};

  const gates = GATE_IDS.map((g) => {
    const p = learn.prog?.[g] || { done: 0, correct: 0, total: 0 };
    return { id: g, name: GATES[g].name, emoji: GATES[g].emoji, done: p.done || 0, correct: p.correct || 0, total: p.total || 0, size: GATES[g].course.length };
  });

  return res.status(200).json({
    chatId: String(chatId),
    exportedAt: new Date().toISOString(),
    learn: { xp: learn.xp || 0, level: levelOf(learn.xp), streak: learn.streak || 0, srsDue: (learn.srs || []).length, activeGate: learn.activeGate, gates },
    samples: Array.isArray(samples) ? samples : [],
    sessions: Array.isArray(sessions) ? sessions : [],
    meals: Array.isArray(meals) ? meals : [],
    profile: profile && typeof profile === 'object' ? profile : {},
    webPrefs: webPrefs && typeof webPrefs === 'object' ? webPrefs : {},
    coachProgress: coachProgress && typeof coachProgress === 'object' ? coachProgress : {},
  });
}
