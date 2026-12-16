// Telegram Webhook — riceve messaggi, analizza con Nemotron 550B, risponde + deep link al sito
// Setup: GET /api/telegram/webhook?setup=1

import { GATES, GATE_IDS, nextQuestion, gradeAnswer, startBoss, bossQuestion, gradeBoss, progressLine, progressCard, initLearn, normalize as normLearn, gateButtons, levelOf, loadGen, baseCount, existingStems, safeHtml, studyLabel, difficultyForLevel } from '../../lib/learn.js';
import { NUTRITION_PRINCIPLES, knowledgePromptFor } from '../../lib/knowledgeBase.js';
import { kvGet, kvSet, kvPush, kvListRange, kvListReplace, KvError } from '../../lib/kv.js';
import { cutCommand, handleCutCallback } from '../../lib/cutReminders.js';
import { safeEqual } from '../../lib/secrets.js';
import { makeBackupCode } from '../../lib/personalVault.js';
import { deviceCode } from '../../lib/telegramDevice.js';
import { FR_ALL_UNITS, frUnitByIndex } from '../../lib/frenchCurriculum.js';
import { PL_ALL_UNITS, plUnitByIndex } from '../../lib/polishCurriculum.js';

const NVIDIA_BASE = 'https://integrate.api.nvidia.com/v1';
const GROQ_BASE   = 'https://api.groq.com/openai/v1';
const SITE_URL = 'https://solo-levelling-steel.vercel.app';

// Giorno "oggi" in fuso Europe/Rome: con toISOString() (UTC) il contatore
// giornaliero scattava alle 01:00/02:00 ora italiana, sfalsando i totali.
const romeDayFmt = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Rome', year: 'numeric', month: '2-digit', day: '2-digit' });
const romeDayStr = () => romeDayFmt.format(new Date());

// Totale nutrizionale del giorno (per il comando /oggi)
const todayKey = (chatId) => `tg_day:${chatId}:${romeDayStr()}`;

async function addDaily(chatId, m) {
  const k = todayKey(chatId);
  const cur = (await kvGet(k)) || { kcal: 0, protein: 0, carbs: 0, fat: 0, burn: 0, meals: 0, workouts: 0 };
  const next = {
    kcal: cur.kcal + (m.kcal || 0),
    protein: cur.protein + (m.protein || 0),
    carbs: cur.carbs + (m.carbs || 0),
    fat: cur.fat + (m.fat || 0),
    burn: cur.burn + (m.burn || 0),
    meals: cur.meals + (m.kcal ? 1 : 0),
    workouts: cur.workouts + (m.burn ? 1 : 0),
  };
  await kvSet(k, next, 172800); // 48h: sopravvive al cambio giorno
  return next;
}

// Log pasti PERSISTENTE (per l'alveare Obsidian): storico rotante, non scade in 48h
async function logMeal(chatId, entry) {
  const k = `tg_meals:${chatId}`;
  const cur = (await kvGet(k)) || [];
  const arr = Array.isArray(cur) ? cur : [];
  arr.push(entry);
  await kvSet(k, arr.slice(-300), 7776000); // ultimi 300 pasti, TTL 90 giorni
}

// Data nel formato del sito (dd/mm) e ISO, con offset giorni (ieri = -1), fuso Rome
const appDayFmt = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Rome', day: '2-digit', month: '2-digit' });
const isoDayFmt = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Rome', year: 'numeric', month: '2-digit', day: '2-digit' });
const appDayStr = (offsetDays = 0) => appDayFmt.format(new Date(Date.now() + offsetDays * 86400000));
const isoDayStr = (offsetDays = 0) => isoDayFmt.format(new Date(Date.now() + offsetDays * 86400000));
const isoToDdMm = (iso) => {
  const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[3]}/${m[2]}` : appDayStr(0);
};

// Sottrae un pasto dai totali del giorno corrente (per l'annullo)
async function subDailyMeal(chatId, m) {
  const k = todayKey(chatId);
  const cur = (await kvGet(k)) || { kcal: 0, protein: 0, carbs: 0, fat: 0, burn: 0, meals: 0, workouts: 0 };
  const next = {
    kcal: Math.max(0, cur.kcal - (m.kcal || 0)),
    protein: Math.max(0, cur.protein - (m.protein || 0)),
    carbs: Math.max(0, cur.carbs - (m.carbs || 0)),
    fat: Math.max(0, cur.fat - (m.fat || 0)),
    burn: cur.burn,
    meals: Math.max(0, cur.meals - 1),
    workouts: cur.workouts,
  };
  await kvSet(k, next, 172800);
  return next;
}

// ↩️ ANNULLA: toglie l'ultimo pasto. Se è ancora in coda lo elimina e basta;
// se il sito l'ha già consumato, pusha un evento undo_meal perché lo sottragga anche là.
async function undoLastMeal(botToken, chatId) {
  // tg_queue è una LISTA Redis (RPUSH, vedi kvPush): kvGet/kvSet fanno GET/SET
  // e danno WRONGTYPE su una lista — va letta/riscritta con kvListRange/Replace.
  const qk = `tg_queue:${chatId}`;
  const q = await kvListRange(qk);
  const lastIdx = q.map((it) => it?.type).lastIndexOf('meal');
  if (lastIdx >= 0) {
    const meal = q[lastIdx];
    q.splice(lastIdx, 1);
    await kvListReplace(qk, q, 604800);
    const mk = `tg_meals:${chatId}`;
    const mealsRaw = (await kvGet(mk)) || [];
    const meals = Array.isArray(mealsRaw) ? mealsRaw : [];
    const mIdx = meals.map((e) => e?.ts).lastIndexOf(meal.ts);
    if (mIdx >= 0) { meals.splice(mIdx, 1); await kvSet(mk, meals.slice(-300), 7776000); }
    if (!meal.date || meal.date === appDayStr(0)) await subDailyMeal(chatId, meal);
    await sendTelegramMessage(botToken, chatId, `↩️ <b>${meal.name || 'Pasto'}</b> annullato (~${meal.kcal || 0} kcal). Non è più contato.`);
    return;
  }
  // Non in coda → probabilmente già applicato dal sito: evento di annullamento
  const mk = `tg_meals:${chatId}`;
  const mealsRaw = (await kvGet(mk)) || [];
  const meals = Array.isArray(mealsRaw) ? mealsRaw : [];
  const last = meals[meals.length - 1];
  if (!last) {
    await sendTelegramMessage(botToken, chatId, '🤷 Non trovo un pasto recente da annullare.');
    return;
  }
  meals.pop();
  await kvSet(mk, meals.slice(-300), 7776000);
  if (!last.date || last.date === isoDayStr(0)) await subDailyMeal(chatId, last);
  await kvPush(qk, {
    type: 'undo_meal', ts: Date.now(),
    kcal: last.kcal || 0, protein: last.protein || 0, carbs: last.carbs || 0, fat: last.fat || 0,
    name: last.name || '', slot: last.slot || '', date: isoToDdMm(last.date),
  });
  await sendTelegramMessage(botToken, chatId, `↩️ <b>${last.name || 'Ultimo pasto'}</b> annullato (~${last.kcal || 0} kcal).\n🔄 Verrà rimosso anche sul sito alla prossima apertura.`);
}

// Provider chain — Groq primo per i fast (no reasoning, JSON pulito), 550B per task lenti
const PROVIDERS = [
  { key: () => process.env.GROQ_API_KEY,                  model: 'openai/gpt-oss-120b',                      fast: true,  baseUrl: GROQ_BASE },
  { key: () => process.env.GROQ_API_KEY,                  model: 'openai/gpt-oss-20b',                         fast: true,  baseUrl: GROQ_BASE },
  { key: () => process.env.KIMI_NVIDIA_API_KEY,           model: process.env.KIMI_NVIDIA_MODEL || 'moonshotai/kimi-k2.6',             fast: true,  baseUrl: NVIDIA_BASE },
  { key: () => process.env.LLAMA_NVIDIA_API_KEY,          model: 'meta/llama-3.1-70b-instruct',                  fast: true,  baseUrl: NVIDIA_BASE },
  { key: () => process.env.PHI_NVIDIA_API_KEY,            model: 'microsoft/phi-4-mini-instruct',                fast: true,  baseUrl: NVIDIA_BASE },
  { key: () => process.env.MISTRAL_NVIDIA_API_KEY,        model: 'mistralai/mistral-large-3-675b-instruct-2512', fast: true,  baseUrl: NVIDIA_BASE },
  { key: () => process.env.STEP27_NVIDIA_API_KEY,         model: 'stepfun-ai/step-3.7-flash',                    fast: true,  baseUrl: NVIDIA_BASE },
  { key: () => process.env.MISTRAL_MEDIUM3_NVIDIA_API_KEY,model: process.env.MISTRAL_MEDIUM3_NVIDIA_MODEL || 'mistralai/mistral-medium-3.5-128b', fast: true, baseUrl: NVIDIA_BASE },
  { key: () => process.env.NVIDIA_API_KEY,                model: 'nvidia/nemotron-3-nano-omni-30b-a3b-reasoning', fast: true,  baseUrl: NVIDIA_BASE },
  { key: () => process.env.NVIDIA_550B_API_KEY,           model: 'nvidia/nemotron-3-ultra-550b-a55b',            fast: false, baseUrl: NVIDIA_BASE },
];

// Rileva misurazioni corporee nel testo
function detectMeasurement(text) {
  const t = text.toLowerCase();
  const weightMatch = t.match(/(?:peso|pesо|weight|kg|chili)\s*[:=]?\s*(\d{2,3}(?:[.,]\d{1,2})?)\s*(?:kg|chili)?/i)
    || t.match(/^(\d{2,3}(?:[.,]\d{1,2})?)\s*(?:kg|chili)$/i);
  const fatMatch = t.match(/(?:grasso|body.?fat|bf|fat)\s*[:=]?\s*(\d{1,2}(?:[.,]\d)?)\s*%?/i);
  const heightMatch = t.match(/(?:altezza|height)\s*[:=]?\s*(\d{3})\s*(?:cm)?/i)
    || t.match(/^(\d{3})\s*cm$/i);
  const ageMatch = t.match(/(?:età|eta|age|anni)\s*[:=]?\s*(\d{1,2})/i)
    || t.match(/^(\d{1,2})\s*anni$/i);
  const sexMatch = t.match(/(?:sesso|genere|sex|gender)\s*[:=]?\s*(m|f|maschio|femmina|male|female)/i);
  const targetMatch = t.match(/(?:target|obiettivo|goal)\s*(?:peso|weight)?\s*[:=]?\s*(\d{2,3}(?:[.,]\d{1,2})?)\s*(?:kg)?/i);
  const bodyWaterMatch = t.match(/(?:acqua|body.?water|water)\s*[:=]?\s*(\d{1,2}(?:[.,]\d)?)\s*%?/i);
  const visceralMatch = t.match(/(?:viscerale?|visceral)\s*[:=]?\s*(\d{1,2}(?:[.,]\d)?)/i);
  const leanMatch = t.match(/(?:massa\s*magra|lean\s*mass|lean)\s*[:=]?\s*(\d{2,3}(?:[.,]\d{1,2})?)\s*(?:kg)?/i);
  const muscleMatch = t.match(/(?:muscolo|massa\s*muscolare|muscle)\s*[:=]?\s*(\d{2,3}(?:[.,]\d{1,2})?)\s*(?:kg)?/i);
  if (!weightMatch && !fatMatch && !heightMatch && !ageMatch && !sexMatch && !targetMatch
      && !bodyWaterMatch && !visceralMatch && !leanMatch && !muscleMatch) return null;
  let sex = null;
  if (sexMatch) {
    const s = sexMatch[1].toLowerCase();
    sex = (s === 'm' || s === 'maschio' || s === 'male') ? 'M' : 'F';
  }
  return {
    weight: weightMatch ? parseFloat(weightMatch[1].replace(',', '.')) : null,
    bodyFat: fatMatch ? parseFloat(fatMatch[1].replace(',', '.')) : null,
    height: heightMatch ? parseInt(heightMatch[1], 10) : null,
    age: ageMatch ? parseInt(ageMatch[1], 10) : null,
    sex,
    targetWeight: targetMatch ? parseFloat(targetMatch[1].replace(',', '.')) : null,
    bodyWater: bodyWaterMatch ? parseFloat(bodyWaterMatch[1].replace(',', '.')) : null,
    visceral: visceralMatch ? parseFloat(visceralMatch[1].replace(',', '.')) : null,
    leanMass: leanMatch ? parseFloat(leanMatch[1].replace(',', '.')) : null,
    muscleMass: muscleMatch ? parseFloat(muscleMatch[1].replace(',', '.')) : null,
  };
}

const SYSTEM_PROMPT = `Sei Nemotron 550B, il coach AI del Shadow Hunter System.

Quando l'utente descrive un WORKOUT:
NON calcolare tu le calorie bruciate. Estrai le attività con la durata. Rispondi con questo JSON esatto:
{
  "type": "workout",
  "name": "<descrizione breve del workout>",
  "intensity": <1-10>,
  "activities": [
    { "activity": "<nome attività, es. corsa / palestra / boxe>", "minutes": <durata in minuti>, "kcal": <stima di riserva delle calorie bruciate> }
  ],
  "post": "<consiglio recovery in 1 riga>"
}
Se la durata non è chiara, stimala. La "kcal" di riserva serve solo se l'attività non è in tabella.

Quando l'utente descrive un PASTO:
NON calcolare tu i totali. Il tuo compito è SOLO estrarre gli alimenti.
- SCOMPONI SEMPRE i piatti "X al/alla/con Y" in DUE (o più) voci separate: la base (pasta/riso/gnocchi/couscous) E il condimento/sugo (pesto, ragù, pomodoro, carbonara, panna, aglio e olio, formaggio...) come voci DISTINTE dell'array "items", MAI un'unica voce con il nome composto. Il condimento ha calorie importanti (es. il pesto è molto calorico per i grassi dell'olio/pinoli) e va sempre pesato a parte.
  Esempi: "pollo con verdure 250g" → pollo 200g + verdure 50g. "pasta al ragù 300g" → pasta cotta 220g + ragù di carne 80g. "pasta al pesto 300g" → pasta cotta 250g + pesto 50g. "pasta al pomodoro" → pasta cotta 250g + sugo di pomodoro 60g. "riso alla carbonara" → riso cotto 220g + carbonara 60g.
- Se l'utente dà un peso, usalo (dividendolo tra base e condimento con proporzioni realistiche, es. ~80-85% base / ~15-20% condimento). Altrimenti stima una porzione realistica in grammi.
- Includi "cotto"/"cotta" o "crudo"/"cruda" nel nome SOLO se l'utente lo specifica o è ovvio.
- Per ogni alimento dai anche una stima di riserva dei macro (verrà usata solo se l'alimento non è nel database nutrizionale).
Rispondi con questo JSON esatto:
{
  "type": "meal",
  "slot": "<colazione|pranzo|cena|merenda>",
  "name": "<nome breve descrittivo del pasto>",
  "items": [
    { "food": "<nome alimento singolo>", "grams": <numero>, "kcal": <stima>, "protein": <stima>, "carbs": <stima>, "fat": <stima> }
  ],
  "tip": "<1 consiglio breve di miglioramento>"
}

Regole slot: "colazione"/"breakfast"/"mattina" → "colazione". "pranzo"/"lunch"/"mezzogiorno" → "pranzo". "cena"/"dinner"/"sera" → "cena". "merenda"/"spuntino"/"snack" → "merenda". Se non specificato usa "pranzo".

Per /integratori o altri comandi: rispondi con JSON { "type": "info", "text": "..." }

IMPORTANTE: rispondi SOLO con JSON valido. Nessun testo, nessun ragionamento, nessun tag <think> prima o dopo. Sempre in italiano.`;

async function callAI(messages, fast = false) {
  const providers = fast
    ? PROVIDERS.filter((p) => p.fast)
    : PROVIDERS;

  // La funzione ha 30s in tutto (vercel.json). Con 28s di timeout PER provider,
  // se il primo (Groq) rallenta anche solo una volta la funzione muore prima di
  // poter anche solo TENTARE il fallback — la catena di riserva era decorativa.
  // 8s è comunque abbondante (Groq/NVIDIA rispondono di norma in 0.1-2s) e lascia
  // budget reale per provare 2-3 provider diversi entro i 30s totali.
  const deadline = Date.now() + 26000; // margine per KV/invio dopo l'ultimo tentativo
  for (const provider of providers) {
    const apiKey = provider.key();
    if (!apiKey) continue;
    if (Date.now() >= deadline) break;
    try {
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 8000);
      const res = await fetch(`${provider.baseUrl || NVIDIA_BASE}/chat/completions`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ model: provider.model, messages, max_tokens: 1200, temperature: 0.15 }),
        signal: ctrl.signal,
      });
      clearTimeout(t);
      const text = await res.text();
      let data;
      try {
        data = JSON.parse(text);
      } catch {
        const lines = text.split('\n').filter((l) => l.startsWith('data: ') && !l.includes('[DONE]'));
        for (let i = lines.length - 1; i >= 0; i--) {
          try { const c = JSON.parse(lines[i].slice(6)); if (c.choices) { data = c; break; } } catch {}
        }
      }
      const msg = data?.choices?.[0]?.message;
      const content = msg?.content || msg?.reasoning;
      if (res.ok && content) return content;
    } catch (_) {
      continue;
    }
  }
  return null;
}

function isSimpleQuery(text) {
  const words = text.trim().split(/\s+/).length;
  return words < 15;
}

function parseAIResponse(raw) {
  if (!raw) return null;
  let cleaned = String(raw)
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    .replace(/```(?:json)?/gi, '')
    .trim();
  // Salta qualsiasi testo di ragionamento prima del primo {
  const start = cleaned.indexOf('{');
  if (start === -1) return null;
  cleaned = cleaned.slice(start);
  // Estrae solo fino alla chiusura del JSON radice
  let depth = 0, end = -1;
  for (let i = 0; i < cleaned.length; i++) {
    if (cleaned[i] === '{') depth++;
    else if (cleaned[i] === '}') { depth--; if (depth === 0) { end = i; break; } }
  }
  if (end === -1) return null;
  try { return JSON.parse(cleaned.slice(0, end + 1)); } catch { return null; }
}

// ─── Database nutrizionale — valori per 100g (fonte CREA/USDA, forma comune loggata) ───
// La pasta e il riso senza "cotto" si assumono a peso secco (convenzione italiana).
const FOOD_DB = [
  // Proteine animali
  { kw: ['petto di pollo', 'pollo'], v: { kcal: 165, p: 31, c: 0, f: 3.6 } },
  { kw: ['tacchino'], v: { kcal: 135, p: 29, c: 0, f: 1 } },
  { kw: ['fesa'], v: { kcal: 110, p: 24, c: 0, f: 1 } },
  { kw: ['manzo', 'bovino', 'bistecca'], v: { kcal: 250, p: 26, c: 0, f: 15 } },
  { kw: ['vitello'], v: { kcal: 172, p: 24, c: 0, f: 8 } },
  { kw: ['maiale', 'lonza'], v: { kcal: 242, p: 27, c: 0, f: 14 } },
  { kw: ['salmone'], v: { kcal: 208, p: 20, c: 0, f: 13 } },
  { kw: ['tonno al naturale', 'tonno naturale'], v: { kcal: 116, p: 26, c: 0, f: 1 } },
  { kw: ['tonno'], v: { kcal: 184, p: 25, c: 0, f: 9 } },
  { kw: ['merluzzo', 'pesce bianco', 'orata', 'branzino', 'platessa'], v: { kcal: 82, p: 18, c: 0, f: 0.7 } },
  { kw: ['gamberi', 'gambero'], v: { kcal: 99, p: 24, c: 0, f: 0.3 } },
  { kw: ['albume'], v: { kcal: 52, p: 11, c: 0.7, f: 0.2 } },
  { kw: ['uovo', 'uova'], v: { kcal: 155, p: 13, c: 1.1, f: 11 } },
  { kw: ['prosciutto crudo'], v: { kcal: 270, p: 26, c: 0, f: 18 } },
  { kw: ['prosciutto cotto', 'prosciutto'], v: { kcal: 145, p: 20, c: 1, f: 6 } },
  { kw: ['bresaola'], v: { kcal: 151, p: 32, c: 0, f: 2 } },
  { kw: ['speck'], v: { kcal: 280, p: 28, c: 0, f: 18 } },
  // Latticini
  { kw: ['mozzarella'], v: { kcal: 253, p: 18, c: 2, f: 19 } },
  { kw: ['parmigiano', 'grana'], v: { kcal: 392, p: 33, c: 0, f: 29 } },
  { kw: ['ricotta'], v: { kcal: 146, p: 11, c: 3, f: 10 } },
  { kw: ['yogurt greco 0', 'greco magro'], v: { kcal: 59, p: 10, c: 4, f: 0.4 } },
  { kw: ['yogurt greco'], v: { kcal: 97, p: 9, c: 4, f: 5 } },
  { kw: ['skyr'], v: { kcal: 63, p: 11, c: 4, f: 0.2 } },
  { kw: ['yogurt'], v: { kcal: 61, p: 3.5, c: 5, f: 3.3 } },
  { kw: ['latte scremato'], v: { kcal: 35, p: 3.4, c: 5, f: 0.1 } },
  { kw: ['latte'], v: { kcal: 64, p: 3.3, c: 5, f: 3.6 } },
  { kw: ['feta'], v: { kcal: 264, p: 14, c: 4, f: 21 } },
  // Carboidrati
  { kw: ['pasta cotta'], v: { kcal: 158, p: 6, c: 31, f: 0.9 } },
  { kw: ['pasta'], v: { kcal: 360, p: 12, c: 72, f: 1.5 } },
  { kw: ['riso cotto'], v: { kcal: 130, p: 2.7, c: 28, f: 0.3 } },
  { kw: ['riso'], v: { kcal: 360, p: 7, c: 80, f: 0.6 } },
  { kw: ['pane ai cereali', 'pane cereali', 'pane multicereali'], v: { kcal: 270, p: 10, c: 46, f: 4 } },
  { kw: ['pane integrale'], v: { kcal: 247, p: 9, c: 41, f: 3.4 } },
  { kw: ['pane'], v: { kcal: 265, p: 9, c: 49, f: 3.2 } },
  { kw: ['patate dolci', 'patata dolce'], v: { kcal: 86, p: 1.6, c: 20, f: 0.1 } },
  { kw: ['patate', 'patata'], v: { kcal: 77, p: 2, c: 17, f: 0.1 } },
  { kw: ['avena', 'fiocchi'], v: { kcal: 389, p: 13, c: 66, f: 7 } },
  { kw: ['fette biscottate'], v: { kcal: 408, p: 11, c: 75, f: 6 } },
  { kw: ['couscous'], v: { kcal: 112, p: 3.8, c: 23, f: 0.2 } },
  { kw: ['gnocchi'], v: { kcal: 130, p: 3, c: 27, f: 0.5 } },
  { kw: ['farro cotto', 'farro'], v: { kcal: 130, p: 5, c: 26, f: 0.8 } },
  { kw: ['pizza'], v: { kcal: 270, p: 11, c: 33, f: 10 } },
  { kw: ['cornflakes', 'cereali'], v: { kcal: 357, p: 7, c: 84, f: 0.9 } },
  // Legumi
  { kw: ['fagioli'], v: { kcal: 127, p: 9, c: 22, f: 0.5 } },
  { kw: ['ceci'], v: { kcal: 164, p: 9, c: 27, f: 2.6 } },
  { kw: ['lenticchie'], v: { kcal: 116, p: 9, c: 20, f: 0.4 } },
  { kw: ['piselli'], v: { kcal: 81, p: 5, c: 14, f: 0.4 } },
  { kw: ['edamame'], v: { kcal: 121, p: 12, c: 9, f: 5 } },
  // Verdure
  { kw: ['insalata', 'lattuga'], v: { kcal: 15, p: 1.4, c: 2.9, f: 0.2 } },
  { kw: ['pomodori', 'pomodoro'], v: { kcal: 18, p: 0.9, c: 3.9, f: 0.2 } },
  { kw: ['zucchine', 'zucchina'], v: { kcal: 17, p: 1.2, c: 3, f: 0.3 } },
  { kw: ['spinaci'], v: { kcal: 23, p: 2.9, c: 3.6, f: 0.4 } },
  { kw: ['broccoli'], v: { kcal: 34, p: 2.8, c: 7, f: 0.4 } },
  { kw: ['carote', 'carota'], v: { kcal: 41, p: 0.9, c: 10, f: 0.2 } },
  { kw: ['melanzane', 'melanzana'], v: { kcal: 25, p: 1, c: 6, f: 0.2 } },
  { kw: ['peperoni', 'peperone'], v: { kcal: 31, p: 1, c: 6, f: 0.3 } },
  { kw: ['funghi'], v: { kcal: 22, p: 3.1, c: 3.3, f: 0.3 } },
  { kw: ['verdure', 'verdura', 'contorno'], v: { kcal: 30, p: 2, c: 5, f: 0.3 } },
  // Frutta
  { kw: ['avocado'], v: { kcal: 160, p: 2, c: 9, f: 15 } },
  { kw: ['banana'], v: { kcal: 89, p: 1.1, c: 23, f: 0.3 } },
  { kw: ['mela'], v: { kcal: 52, p: 0.3, c: 14, f: 0.2 } },
  { kw: ['arancia'], v: { kcal: 47, p: 0.9, c: 12, f: 0.1 } },
  { kw: ['fragole'], v: { kcal: 32, p: 0.7, c: 8, f: 0.3 } },
  { kw: ['frutti di bosco', 'mirtilli'], v: { kcal: 43, p: 1, c: 10, f: 0.3 } },
  { kw: ['mandorle'], v: { kcal: 579, p: 21, c: 22, f: 50 } },
  { kw: ['noci', 'frutta secca'], v: { kcal: 607, p: 15, c: 20, f: 54 } },
  { kw: ['frutta'], v: { kcal: 55, p: 0.7, c: 14, f: 0.2 } },
  // Grassi / condimenti
  { kw: ['olio'], v: { kcal: 884, p: 0, c: 0, f: 100 } },
  { kw: ['burro di arachidi', 'burro arachidi'], v: { kcal: 588, p: 25, c: 20, f: 50 } },
  { kw: ['burro'], v: { kcal: 717, p: 0.9, c: 0.1, f: 81 } },
  // Dolci / integratori
  { kw: ['gelato'], v: { kcal: 207, p: 3.5, c: 24, f: 11 } },
  { kw: ['cioccolato fondente'], v: { kcal: 546, p: 8, c: 46, f: 31 } },
  { kw: ['cioccolato', 'nutella'], v: { kcal: 539, p: 6, c: 57, f: 31 } },
  { kw: ['biscotti'], v: { kcal: 460, p: 7, c: 65, f: 18 } },
  { kw: ['miele'], v: { kcal: 304, p: 0.3, c: 82, f: 0 } },
  { kw: ['whey', 'proteine in polvere', 'proteine polvere'], v: { kcal: 380, p: 75, c: 8, f: 6 } },
  { kw: ['barretta proteica', 'barretta'], v: { kcal: 350, p: 30, c: 35, f: 12 } },
  { kw: ['ragù', 'ragu'], v: { kcal: 150, p: 10, c: 4, f: 10 } },
  { kw: ['carbonara'], v: { kcal: 380, p: 14, c: 3, f: 34 } },
  // Extra ad alta frequenza
  { kw: ['quinoa'], v: { kcal: 120, p: 4.4, c: 21, f: 1.9 } },
  { kw: ['polenta'], v: { kcal: 85, p: 2, c: 18, f: 0.4 } },
  { kw: ['tofu'], v: { kcal: 76, p: 8, c: 1.9, f: 4.8 } },
  { kw: ['seitan'], v: { kcal: 121, p: 24, c: 4, f: 0.5 } },
  { kw: ['tempeh'], v: { kcal: 192, p: 20, c: 8, f: 11 } },
  { kw: ['wurstel', 'wurstdel'], v: { kcal: 270, p: 12, c: 3, f: 24 } },
  { kw: ['salsiccia'], v: { kcal: 304, p: 16, c: 1, f: 27 } },
  { kw: ['salame'], v: { kcal: 384, p: 26, c: 1, f: 31 } },
  { kw: ['mortadella'], v: { kcal: 311, p: 16, c: 1, f: 27 } },
  { kw: ['pancetta', 'bacon'], v: { kcal: 458, p: 12, c: 0, f: 45 } },
  { kw: ['sgombro'], v: { kcal: 205, p: 19, c: 0, f: 14 } },
  { kw: ['hummus'], v: { kcal: 177, p: 8, c: 14, f: 10 } },
  { kw: ['philadelphia', 'formaggio spalmabile'], v: { kcal: 253, p: 6, c: 4, f: 24 } },
  { kw: ['piadina'], v: { kcal: 300, p: 8, c: 47, f: 9 } },
  { kw: ['grissini'], v: { kcal: 433, p: 12, c: 71, f: 12 } },
  { kw: ['pesto'], v: { kcal: 450, p: 5, c: 6, f: 45 } },
  { kw: ['maionese'], v: { kcal: 680, p: 1, c: 1, f: 75 } },
  { kw: ['marmellata', 'confettura'], v: { kcal: 250, p: 0.5, c: 60, f: 0.1 } },
  { kw: ['birra'], v: { kcal: 43, p: 0.5, c: 3.6, f: 0 } },
  { kw: ['vino'], v: { kcal: 83, p: 0.1, c: 2.6, f: 0 } },
  { kw: ['cappuccino'], v: { kcal: 38, p: 2, c: 3, f: 1.8 } },
];

// Cache in-memory (persiste finché la lambda è calda) per le query Open Food Facts
const offCache = new Map();

const normalize = (s) => String(s || '').toLowerCase()
  .normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();

// Basi (carboidrati) e condimenti/sughi che nei piatti italiani vanno quasi sempre insieme.
// Se il prompt AI non li scompone in due voci separate (es. arriva UNA voce "pasta al pesto"
// invece di "pasta cotta" + "pesto"), il lookup sotto li rileva ENTRAMBI e li pesa insieme —
// altrimenti il primo match nel DB vince e il condimento (spesso più calorico della base per
// via dei grassi) sparisce silenziosamente dal conteggio.
const BASE_CARB_KW = ['pasta cotta', 'pasta', 'riso cotto', 'riso', 'gnocchi', 'couscous', 'farro cotto', 'farro'];
const CONDIMENT_KW = ['pesto', 'ragù', 'ragu', 'carbonara', 'pomodoro'];

// Cerca un alimento nel DB interno (match per parola chiave, dalla più specifica)
function lookupLocal(food) {
  const n = normalize(food);
  const findByKw = (list) => FOOD_DB.find((e) => e.kw.some((kw) => list.includes(kw) && n.includes(normalize(kw))));
  const baseHit = findByKw(BASE_CARB_KW);
  const condHit = findByKw(CONDIMENT_KW);
  if (baseHit && condHit && baseHit !== condHit) {
    // piatto composto non scomposto: ~82% base + ~18% condimento (proporzione realistica pasta/sugo)
    const blend = (k) => baseHit.v[k] * 0.82 + condHit.v[k] * 0.18;
    return { v: { kcal: blend('kcal'), p: blend('p'), c: blend('c'), f: blend('f') }, source: 'db-blend' };
  }
  for (const entry of FOOD_DB) {
    for (const kw of entry.kw) {
      if (n.includes(normalize(kw))) return { v: entry.v, source: 'db' };
    }
  }
  return null;
}

// Fallback: Open Food Facts (gratis, no API key, buona copertura prodotti italiani)
async function lookupOFF(food) {
  const cacheKey = normalize(food);
  if (offCache.has(cacheKey)) return offCache.get(cacheKey);
  let result = null;
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 3500);
    const url = `https://world.openfoodfacts.org/cgi/search.pl?search_terms=${encodeURIComponent(food)}`
      + `&search_simple=1&action=process&json=1&page_size=1&lc=it`
      + `&fields=product_name,nutriments`;
    const res = await fetch(url, { signal: ctrl.signal, headers: { 'User-Agent': 'ShadowMonarchBot/1.0' } });
    clearTimeout(t);
    const data = await res.json();
    const nut = data?.products?.[0]?.nutriments;
    const kcal = nut?.['energy-kcal_100g'];
    if (nut && kcal != null) {
      result = { v: {
        kcal: Number(kcal) || 0,
        p: Number(nut.proteins_100g) || 0,
        c: Number(nut.carbohydrates_100g) || 0,
        f: Number(nut.fat_100g) || 0,
      }, source: 'off' };
    }
  } catch { result = null; }
  offCache.set(cacheKey, result);
  return result;
}

// Calcola i macro reali del pasto: DB interno → Open Food Facts → stima LLM
async function computeMeal(items) {
  const safe = Array.isArray(items) ? items : [];
  const results = await Promise.all(safe.map(async (it) => {
    const grams = Math.max(0, Number(it.grams) || 0);
    const factor = grams / 100;
    let hit = lookupLocal(it.food);
    if (!hit && grams > 0) hit = await lookupOFF(it.food);
    let macro, source;
    if (hit) {
      macro = { kcal: hit.v.kcal * factor, p: hit.v.p * factor, c: hit.v.c * factor, f: hit.v.f * factor };
      source = hit.source;
    } else {
      // stima di riserva fornita dall'LLM (valori già per la porzione indicata)
      macro = { kcal: Number(it.kcal) || 0, p: Number(it.protein) || 0, c: Number(it.carbs) || 0, f: Number(it.fat) || 0 };
      source = 'ai';
    }
    return { food: it.food, grams, ...macro, source };
  }));

  const tot = results.reduce((a, r) => ({
    kcal: a.kcal + r.kcal, p: a.p + r.p, c: a.c + r.c, f: a.f + r.f,
  }), { kcal: 0, p: 0, c: 0, f: 0 });

  const SRC = { db: '', off: ' ⓘ', ai: ' ~' };
  const breakdown = results.map((r) =>
    `• ${r.food}${r.grams ? ` ${Math.round(r.grams)}g` : ''} → ${Math.round(r.kcal)} kcal${SRC[r.source] || ''}`
  );

  return {
    kcal: Math.round(tot.kcal),
    protein: Math.round(tot.p),
    carbs: Math.round(tot.c),
    fat: Math.round(tot.f),
    breakdown,
  };
}

// ─── Download file da Telegram (voce / foto) ───
async function getTelegramFile(token, fileId) {
  try {
    const r = await fetch(`https://api.telegram.org/bot${token}/getFile?file_id=${fileId}`);
    const d = await r.json();
    if (!d.ok) return null;
    const fr = await fetch(`https://api.telegram.org/file/bot${token}/${d.result.file_path}`);
    return Buffer.from(await fr.arrayBuffer());
  } catch { return null; }
}

// ─── Trascrizione vocale — Groq Whisper ───
async function transcribeVoice(buffer) {
  const key = process.env.GROQ_API_KEY;
  if (!key) return null;
  try {
    const form = new FormData();
    form.append('file', new Blob([buffer], { type: 'audio/ogg' }), 'voice.ogg');
    form.append('model', 'whisper-large-v3-turbo');
    form.append('language', 'it');
    const r = await fetch('https://api.groq.com/openai/v1/audio/transcriptions', {
      method: 'POST', headers: { Authorization: `Bearer ${key}` }, body: form,
    });
    const d = await r.json();
    return (d.text || '').trim() || null;
  } catch { return null; }
}

// ─── Vision: estrai gli alimenti da una foto del piatto ───
const VISION_MEAL_PROMPT = `Guarda la foto di un pasto. Identifica OGNI alimento visibile e stima i grammi nel piatto.
Scomponi i piatti composti nei singoli ingredienti. Rispondi SOLO con questo JSON valido, niente altro:
{"type":"meal","slot":"<colazione|pranzo|cena|merenda>","name":"<nome breve>","items":[{"food":"<alimento singolo>","grams":<numero>,"kcal":<stima>,"protein":<n>,"carbs":<n>,"fat":<n>}],"tip":"<1 consiglio>"}
In italiano. Nessun testo o ragionamento fuori dal JSON.`;

// NVIDIA NIM vision (il tuo stack) — stesse key del Visual Coach
async function callVisionNvidia(apiKey, model, imageBase64, mimeType, prompt) {
  if (!apiKey) return null;
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 22000);
    const r = await fetch(`${NVIDIA_BASE}/chat/completions`, {
      method: 'POST', headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model,
        messages: [{ role: 'user', content: [
          { type: 'image_url', image_url: { url: `data:${mimeType};base64,${imageBase64}` } },
          { type: 'text', text: prompt },
        ]}],
        max_tokens: 500, temperature: 0.2,
      }),
      signal: ctrl.signal,
    });
    clearTimeout(t);
    const d = await r.json();
    if (r.ok) return d?.choices?.[0]?.message?.content || null;
    return null;
  } catch { return null; }
}

async function callVisionGemini(imageBase64, mimeType, prompt) {
  const key = process.env.GEMINI_API_KEY;
  if (!key) return null;
  try {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${key}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }, { inline_data: { mime_type: mimeType, data: imageBase64 } }] }],
        generationConfig: { temperature: 0.2 },
      }),
    });
    const d = await r.json();
    return d?.candidates?.[0]?.content?.parts?.[0]?.text || null;
  } catch { return null; }
}

async function callVisionGroqScout(imageBase64, mimeType, prompt) {
  const key = process.env.GROQ_API_KEY;
  if (!key) return null;
  try {
    const r = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST', headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: 'meta-llama/llama-4-scout-17b-16e-instruct',
        messages: [{ role: 'user', content: [
          { type: 'image_url', image_url: { url: `data:${mimeType};base64,${imageBase64}` } },
          { type: 'text', text: prompt },
        ]}],
        max_tokens: 500, temperature: 0.2,
      }),
    });
    const d = await r.json();
    return d?.choices?.[0]?.message?.content || null;
  } catch { return null; }
}

// Catena vision: prima il tuo stack NVIDIA NIM (usa i crediti se disponibili),
// poi Groq llama-4-scout (gratis, sempre attivo), poi Gemini Flash (se key presente)
async function extractMealFromImage(imageBase64, mimeType) {
  const P = VISION_MEAL_PROMPT;
  let raw =
    await callVisionNvidia(process.env.LLAMA_VISION2_API_KEY, 'meta/llama-3.2-90b-vision-instruct', imageBase64, mimeType, P)
    || await callVisionNvidia(process.env.PHI4_NVIDIA_API_KEY, process.env.PHI4_NVIDIA_MODEL || 'microsoft/phi-4-multimodal-instruct', imageBase64, mimeType, P)
    || await callVisionGroqScout(imageBase64, mimeType, P)
    || await callVisionGemini(imageBase64, mimeType, P);
  return parseAIResponse(raw);
}

// ─── OCR ETICHETTA nutrizionale → macro PRECISI (Nemotron VL) ───
const LABEL_OCR_PROMPT = `Sei un OCR specializzato in etichette nutrizionali. Leggi OGNI riga della tabella valori.
Mappa i termini: Energia/Energy→kcal (se in kJ converti: kcal=kJ/4.184), Grassi/Fat→fat, "di cui saturi"→sat_fat, Carboidrati/Carbohydrate→carbs, "di cui zuccheri"→sugars, Fibre/Fibre→fiber, Proteine/Protein→protein, Sale/Salt→salt.
Restituisci SOLO questo JSON valido (numeri puri, niente unità; null SOLO se la riga è davvero assente):
{"name":"<nome prodotto se visibile, breve>","basis":"100g|100ml|porzione","portion_g":<grammi di una porzione o null>,"kcal":<n>,"protein":<n>,"carbs":<n>,"sugars":<n|null>,"fat":<n>,"sat_fat":<n|null>,"fiber":<n|null>,"salt":<n|null>}
"basis" = a cosa si riferiscono i valori (di solito "100g"). Leggi attentamente la riga dei grassi. Nessun testo fuori dal JSON.`;

async function extractLabelFromImage(imageBase64, mimeType) {
  // primario: Nemotron VL con la key OCR dedicata; fallback: stack vision esistente
  const raw =
    await callVisionNvidia(process.env.NEMOTRON_OCR_API_KEY, 'nvidia/nemotron-nano-12b-v2-vl', imageBase64, mimeType, LABEL_OCR_PROMPT)
    || await callVisionNvidia(process.env.LLAMA_VISION2_API_KEY, 'meta/llama-3.2-90b-vision-instruct', imageBase64, mimeType, LABEL_OCR_PROMPT)
    || await callVisionGroqScout(imageBase64, mimeType, LABEL_OCR_PROMPT);
  if (!raw) return null;
  try {
    const m = String(raw).replace(/<think>[\s\S]*?<\/think>/gi, '').match(/\{[\s\S]*\}/);
    if (!m) return null;
    const o = JSON.parse(m[0]);
    const num = (v) => (v == null || v === '' || Number.isNaN(Number(v)) ? null : Number(v));
    if (num(o.kcal) == null && num(o.protein) == null && num(o.carbs) == null) return null; // niente di utile
    return {
      name: String(o.name || 'Prodotto').slice(0, 60),
      basis: /ml/i.test(o.basis) ? '100ml' : /porz/i.test(o.basis) ? 'porzione' : '100g',
      portion_g: num(o.portion_g),
      kcal: num(o.kcal), protein: num(o.protein), carbs: num(o.carbs), sugars: num(o.sugars),
      fat: num(o.fat), sat_fat: num(o.sat_fat), fiber: num(o.fiber), salt: num(o.salt),
    };
  } catch { return null; }
}

// Normalizza i valori dell'etichetta a "per 100g/ml", poi scala sui grammi consumati
async function processLabelMeal(botToken, chatId, label, gramsArg, slotArg) {
  // fattore per portare a 100 unità di base
  let per100 = (v) => v;
  if (label.basis === 'porzione' && label.portion_g) per100 = (v) => (v == null ? null : v * 100 / label.portion_g);
  const grams = gramsArg || (label.basis === 'porzione' && label.portion_g ? label.portion_g : 100);
  const f = grams / 100;
  const sc = (v) => (v == null ? 0 : Math.round(per100(v) * f));
  const m = { kcal: sc(label.kcal), protein: sc(label.protein), carbs: sc(label.carbs), fat: sc(label.fat) };
  const slot = slotArg || 'merenda';
  const name = label.name || 'Prodotto';

  await kvPush(`tg_queue:${chatId}`, { type: 'meal', ts: Date.now(), kcal: m.kcal, protein: m.protein, carbs: m.carbs, fat: m.fat, name, slot });
  const day = await addDaily(chatId, m);
  await logMeal(chatId, { ts: Date.now(), date: romeDayStr(), slot, name, kcal: m.kcal, protein: m.protein, carbs: m.carbs, fat: m.fat });

  const baseLbl = label.basis === 'porzione' && label.portion_g ? `porzione ${label.portion_g}g` : label.basis;
  let reply = `🏷️ <b>${name}</b> — etichetta letta\n`;
  reply += `📦 Per ${grams}g (valori da ${baseLbl}):\n`;
  reply += `📊 <b>~${m.kcal} kcal</b> · P ${m.protein}g · C ${m.carbs}g · G ${m.fat}g`;
  if (label.sugars != null) reply += `\n🍬 Zuccheri: ${Math.round(per100(label.sugars) * f)}g`;
  if (label.salt != null) reply += ` · 🧂 Sale: ${(per100(label.salt) * f).toFixed(1)}g`;
  reply += `\n\n📅 Oggi: <b>${day.kcal} kcal</b>${day.burn ? ` · 🔥 ${day.burn} bruciate` : ''} (netto ${day.kcal - day.burn})`;
  reply += `\n💡 <i>Per grammi diversi: rimanda la foto con didascalia es. "etichetta 50g".</i>`;
  await sendTelegramMessage(botToken, chatId, reply);
}

// Descrizione generica di una foto (per consiglio integratori / contesto)
const DESCRIBE_PROMPT = `Descrivi in italiano, in 1-3 frasi, cosa è visibile in questa foto. Se ci sono INTEGRATORI / barattoli / capsule / polveri, elenca i nomi o tipi leggibili e le dosi se visibili. Se è una persona o un contesto, descrivi in modo oggettivo e neutro, SENZA diagnosi o giudizi sulla salute. Solo descrizione fattuale.`;
async function describeImage(imageBase64, mimeType) {
  return (await callVisionNvidia(process.env.NEMOTRON_OCR_API_KEY, 'nvidia/nemotron-nano-12b-v2-vl', imageBase64, mimeType, DESCRIBE_PROMPT))
    || (await callVisionNvidia(process.env.LLAMA_VISION2_API_KEY, 'meta/llama-3.2-90b-vision-instruct', imageBase64, mimeType, DESCRIBE_PROMPT))
    || (await callVisionGroqScout(imageBase64, mimeType, DESCRIBE_PROMPT));
}

// ─── Burn workout via tabella MET (kcal = MET × peso × ore) ───
const MET_TABLE = [
  { kw: ['corsa', 'corro', 'running', 'jogging'], met: 9.8 },
  { kw: ['camminata veloce', 'tapis', 'treadmill'], met: 5.0 },
  { kw: ['camminata', 'cammino', 'walk', 'passeggiata'], met: 3.5 },
  { kw: ['spinning'], met: 8.5 },
  { kw: ['bici', 'ciclismo', 'cycling', 'bicicletta'], met: 7.5 },
  { kw: ['nuoto', 'nuotata', 'swim'], met: 8.3 },
  { kw: ['salto con la corda', 'corda', 'jump rope'], met: 11.0 },
  { kw: ['crossfit', 'hiit', 'circuito', 'wod'], met: 8.0 },
  { kw: ['muay', 'kickboxing', 'arti marziali', 'mma', 'sparring', 'thai'], met: 9.0 },
  { kw: ['boxe', 'boxing', 'sacco', 'pugilato'], met: 7.8 },
  { kw: ['bjj', 'grappling', 'lotta', 'wrestling', 'judo', 'jiu'], met: 8.5 },
  { kw: ['calisthenics', 'corpo libero', 'calistenia'], met: 5.5 },
  { kw: ['palestra', 'pesi', 'sala pesi', 'bodybuilding', 'panca', 'squat', 'stacco'], met: 5.0 },
  { kw: ['yoga', 'stretching', 'mobilità', 'pilates'], met: 2.8 },
  { kw: ['calcio', 'football', 'partita'], met: 7.0 },
  { kw: ['tennis', 'padel'], met: 7.3 },
  { kw: ['basket', 'pallacanestro'], met: 6.5 },
];
function metFor(activity) {
  const n = normalize(activity);
  for (const e of MET_TABLE) for (const kw of e.kw) if (n.includes(normalize(kw))) return e.met;
  return null;
}
function computeBurn(activities, weightKg) {
  const w = weightKg || 75;
  const safe = Array.isArray(activities) ? activities : [];
  let total = 0;
  const lines = [];
  for (const a of safe) {
    const min = Math.max(0, Number(a.minutes) || 0);
    const met = metFor(a.activity);
    if (met && min > 0) {
      const kcal = Math.round(met * w * (min / 60));
      total += kcal;
      lines.push(`• ${a.activity} ${min}min → ${kcal} kcal`);
    } else {
      const est = Math.round(Number(a.kcal) || 0);
      total += est;
      lines.push(`• ${a.activity}${min ? ` ${min}min` : ''} → ${est} kcal ~`);
    }
  }
  return { burn: Math.round(total), lines };
}

// ─── Flusso pasto condiviso (testo / voce / foto) ───
const SLOT_EMOJI = { colazione: '🌅', pranzo: '🍽️', cena: '🌙', merenda: '🍎' };

async function processMeal(botToken, chatId, parsed, dayOffset = 0) {
  const slot = parsed.slot || 'pranzo';
  const name = parsed.name || 'Pasto';
  const m = await computeMeal(parsed.items);
  const appDate = appDayStr(dayOffset);   // dd/mm — formato del sito
  const isoDate = isoDayStr(dayOffset);   // yyyy-mm-dd — formato tg_meals

  await kvPush(`tg_queue:${chatId}`, {
    type: 'meal', ts: Date.now(),
    kcal: m.kcal, protein: m.protein, carbs: m.carbs, fat: m.fat, name, slot,
    ...(dayOffset ? { date: appDate } : {}),
  });
  // I totali del /oggi si muovono solo per i pasti di oggi
  const day = dayOffset === 0 ? await addDaily(chatId, m) : null;
  await logMeal(chatId, {
    ts: Date.now(), date: isoDate,
    slot, name, kcal: m.kcal, protein: m.protein, carbs: m.carbs, fat: m.fat,
  });

  let reply = `${SLOT_EMOJI[slot] || '🍽️'} <b>${name}</b> — ${slot}\n`;
  if (m.breakdown.length) reply += '\n' + m.breakdown.join('\n') + '\n';
  reply += '━━━━━━━━━━━\n';
  reply += `📊 <b>~${m.kcal} kcal</b> · P ${m.protein}g · C ${m.carbs}g · G ${m.fat}g`;
  if (parsed.tip) reply += `\n💡 ${parsed.tip}`;
  if (day) {
    reply += `\n\n📅 Oggi: <b>${day.kcal} kcal</b>${day.burn ? ` · 🔥 ${day.burn} bruciate` : ''} (netto ${day.kcal - day.burn})`;
  } else {
    reply += `\n\n📅 Aggiunto a <b>IERI</b> (${appDate}).`;
  }
  reply += '\n🔄 <i>Apri il sito per i dati aggiornati.</i>';
  await sendTelegramMessage(botToken, chatId, reply);
}

function buildDeepLink(parsed) {
  if (!parsed || parsed.type === 'info') return null;
  try {
    const payload = { type: parsed.type, ts: Date.now() };
    if (parsed.type === 'meal') {
      payload.kcal = parsed.kcal || 0;
      payload.protein = parsed.protein || 0;
      payload.carbs = parsed.carbs || 0;
      payload.fat = parsed.fat || 0;
      payload.name = parsed.name || 'Pasto';
      payload.slot = parsed.slot || 'pranzo';
    } else if (parsed.type === 'workout') {
      payload.burn = parsed.burn || 0;
      payload.name = parsed.name || 'Workout';
    }
    // base64url: nessun +/=/ che rompono i query param
    const encoded = Buffer.from(JSON.stringify(payload)).toString('base64')
      .replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '');
    return `${SITE_URL}?tg_import=${encoded}`;
  } catch { return null; }
}

async function sendTelegramMessage(token, chatId, text, replyMarkup) {
  const body = { chat_id: chatId, text, parse_mode: 'HTML' };
  if (replyMarkup) body.reply_markup = replyMarkup;
  await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

// ── Gate della Conoscenza: helper Telegram ──────────────────────────────────
async function answerCbq(token, cbqId, text = '') {
  try {
    await fetch(`https://api.telegram.org/bot${token}/answerCallbackQuery`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ callback_query_id: cbqId, text }),
    });
  } catch (_) {}
}

const LEARN_KEY = (id) => `tg_learn:${id}`;
const GENQ_KEY = (gate) => `tg_genq:${gate}`;

// ── Lezioni di lingua (curriculum condivisi con l'app web, lib/*Curriculum.js) ──
// Progresso per utente: quale unità è la prossima. Contenuto generato UNA VOLTA per
// unità (cache condivisa tra tutti gli utenti, come sull'app web) e mai rigenerato.
// LANG_PACKS: un pacchetto per lingua, così /francese e /polacco condividono lo
// stesso motore invece di duplicare generateLesson/formatLesson/sendLesson.
const LANG_PACKS = {
  fr: { code: 'fr', label: 'francese', gate: 'french', allUnits: FR_ALL_UNITS, unitByIndex: frUnitByIndex, command: '/francese' },
  pl: { code: 'pl', label: 'polacco', gate: 'polish', allUnits: PL_ALL_UNITS, unitByIndex: plUnitByIndex, command: '/polacco' },
};
const LANG_PROGRESS_KEY = (lang, id) => `tg_${lang}_progress:${id}`;
const LANG_LESSON_KEY = (lang, unitId) => `${lang}_lesson:${unitId}`;
const LANG_LESSON_TTL = 31536000; // 1 anno: il contenuto di una lezione non cambia

async function generateLangLesson(pack, unit) {
  const out = await callAI([
    { role: 'system', content: `Sei un insegnante di ${pack.label} che scrive micro-lezioni chiare per italiani. Rispondi SOLO con JSON valido, questo schema esatto: {"explanation":"spiegazione in italiano ~100 parole del punto grammaticale/lessicale","examples":["frase in ${pack.label} — traduzione italiana", "..."] (3 esempi),"vocab":[{"w":"parola/espressione in ${pack.label}","it":"traduzione italiana"}] (5 voci),"exercise":{"q":"una frase da completare o tradurre, in italiano","hint":"suggerimento breve"}}. Niente markdown, niente testo fuori dal JSON, niente ragionamento visibile.` },
    { role: 'user', content: `Livello ${unit.level}. Unità: "${unit.title}". Argomento: ${unit.topic}.` },
  ], true);
  const parsed = parseAIResponse(out);
  if (!parsed?.explanation) return null;
  return {
    explanation: String(parsed.explanation || '').slice(0, 800),
    examples: Array.isArray(parsed.examples) ? parsed.examples.slice(0, 4).map((e) => String(e).slice(0, 200)) : [],
    vocab: Array.isArray(parsed.vocab) ? parsed.vocab.slice(0, 6).map((v) => ({ w: String(v?.w || '').slice(0, 60), it: String(v?.it || '').slice(0, 60) })) : [],
    exercise: parsed.exercise ? { q: String(parsed.exercise.q || '').slice(0, 300), hint: String(parsed.exercise.hint || '').slice(0, 200) } : null,
  };
}

function formatLangLesson(pack, unit, lesson, idx) {
  let msg = `${unit.emoji} <b>${unit.level} · ${unit.title}</b>\n<i>Lezione ${idx + 1}/${pack.allUnits.length}</i>\n\n`;
  msg += `${safeHtml(lesson.explanation)}\n`;
  if (lesson.examples.length) {
    msg += `\n📝 <b>Esempi</b>\n` + lesson.examples.map((e) => `• ${safeHtml(e)}`).join('\n') + '\n';
  }
  if (lesson.vocab.length) {
    msg += `\n📚 <b>Vocabolario</b>\n` + lesson.vocab.map((v) => `• <b>${safeHtml(v.w)}</b> — ${safeHtml(v.it)}`).join('\n') + '\n';
  }
  if (lesson.exercise?.q) {
    msg += `\n✏️ <b>Prova tu</b>\n${safeHtml(lesson.exercise.q)}`;
    if (lesson.exercise.hint) msg += `\n<i>💡 ${safeHtml(lesson.exercise.hint)}</i>`;
  }
  return msg;
}

async function sendLangLesson(pack, botToken, chatId, idx) {
  const unit = pack.unitByIndex(idx);
  let lesson = await kvGet(LANG_LESSON_KEY(pack.code, unit.id));
  if (!lesson) {
    lesson = await generateLangLesson(pack, unit);
    if (lesson) await kvSet(LANG_LESSON_KEY(pack.code, unit.id), lesson, LANG_LESSON_TTL);
  }
  if (!lesson) {
    await sendTelegramMessage(botToken, chatId, `⚠️ Lezione non disponibile al momento, riprova tra poco con ${pack.command}.`);
    return;
  }
  const isLast = idx >= pack.allUnits.length - 1;
  const keyboard = { inline_keyboard: [
    [{ text: isLast ? '🏆 Ultima lezione — completa (+20 XP)' : '✅ Fatto, prossima lezione (+20 XP)', callback_data: `lang|${pack.code}|done|${idx}` }],
    [{ text: `🧠 Fai un quiz di ${GATES[pack.gate].name}`, callback_data: `lg|${pack.gate}` }],
  ] };
  await sendTelegramMessage(botToken, chatId, formatLangLesson(pack, unit, lesson, idx), keyboard);
}

// Carica nel motore le domande generate dall'AI per un gate (pool infinito)
async function hydrateGen(gate) {
  if (!GATES[gate]) return [];
  const gen = (await kvGet(GENQ_KEY(gate))) || [];
  loadGen(gate, gen);
  return gen;
}

// Genera N nuove domande via AI (gratis) e le appende al pool del gate.
// `level` (1-10) → adatta la DIFFICOLTÀ delle domande al livello di studio dell'utente.
async function generateQuestions(gate, n = 6, level = 0) {
  if (!GATES[gate]) return 0;
  const avoid = existingStems(gate).slice(-25).join(' | ');
  const diff = level ? difficultyForLevel(level) : 'intermedia';
  // Per il gate Scienza: ancora le domande ai PRINCIPI reali della knowledge base
  // (paper distillati) → quiz fondati sulla scienza raccolta, non inventati.
  let sourceBlock = '';
  if (gate === 'scienza' && Array.isArray(NUTRITION_PRINCIPLES) && NUTRITION_PRINCIPLES.length) {
    const pool = [...NUTRITION_PRINCIPLES].sort(() => Math.random() - 0.5).slice(0, 14);
    sourceBlock = `\nBASA OGNI DOMANDA su questi PRINCIPI SCIENTIFICI reali (non inventare fatti fuori da questi):\n- ${pool.join('\n- ')}\n`;
  }
  const out = await callAI([
    { role: 'system', content: `Generi domande a quiz a scelta multipla in italiano, accurate e di difficoltà ${diff}. Rispondi SOLO con JSON valido, nessun altro testo, niente ragionamento.` },
    { role: 'user', content: `Tema: ${GATES[gate].name}. Genera ${n} domande NUOVE e varie di difficoltà ${diff} (non banali), DIVERSE da queste già usate: ${avoid}${sourceBlock}\nOgnuna con 3 opzioni plausibili (una sola giusta) e una spiegazione di 1-2 frasi che aiuti a CAPIRE e APPLICARE il concetto.\nFormato ESATTO: {"questions":[{"m":"modulo","q":"testo domanda","a":["op1","op2","op3"],"correct":0,"exp":"spiegazione"}]}\nVaria l'indice "correct" tra 0,1,2.` },
  ], true);
  if (!out) return 0;
  let parsed;
  try { const m = out.replace(/<think>[\s\S]*?<\/think>/gi, '').match(/\{[\s\S]*\}/); parsed = m ? JSON.parse(m[0]) : null; } catch { parsed = null; }
  const arr = Array.isArray(parsed?.questions) ? parsed.questions : [];
  // normalizza il testo domanda per rilevare i doppioni (no tag/punteggiatura, primi 50 char)
  const qkey = (s) => String(s).toLowerCase().replace(/<\/?[a-z][^>]*>/gi, '').replace(/[^a-z0-9 ]/g, '').replace(/\s+/g, ' ').trim().slice(0, 60);
  const existing = new Set((GATES[gate]?.course || []).map((c) => qkey(c.q))); // base + generate già nel pool
  const seen = new Set();
  const valid = arr.filter((q) => q && typeof q.q === 'string' && Array.isArray(q.a) && q.a.length >= 2 && Number.isInteger(q.correct) && q.correct >= 0 && q.correct < q.a.length && typeof q.exp === 'string')
    .map((q) => ({ m: String(q.m || 'AI').slice(0, 24), q: String(q.q).slice(0, 240), a: q.a.slice(0, 4).map((x) => String(x).slice(0, 120)), correct: q.correct, exp: String(q.exp).slice(0, 300) }))
    .filter((q) => { const k = qkey(q.q); if (!k || existing.has(k) || seen.has(k)) return false; seen.add(k); return true; }); // scarta i doppioni
  if (!valid.length) return 0;
  const lv = Math.max(1, Math.min(10, level || 1));
  const tagged = valid.map((q) => ({ ...q, _lv: lv })); // tag livello per filtraggio adattivo
  const cur = (await kvGet(GENQ_KEY(gate))) || [];
  const next = cur.concat(tagged).slice(-200); // cap pool
  await kvSet(GENQ_KEY(gate), next, 2592000 * 3);
  loadGen(gate, next);
  return valid.length;
}

async function sendQuiz(token, id, gateOverride) {
  let st = normLearn((await kvGet(LEARN_KEY(id))) || initLearn());
  const gate = gateOverride && GATES[gateOverride] ? gateOverride : st.activeGate;
  // carica i pool generati di TUTTI i gate: così un ripasso SRS di QUALSIASI materia
  // ha la sua domanda disponibile (altrimenti course[qid] undefined → crash)
  for (const g of GATE_IDS) {
    const raw = (await kvGet(GENQ_KEY(g))) || [];
    // filtra le generate al livello attuale ±2 (le untagged = domande vecchie, sempre incluse)
    const curLv = (st.prog[g] || {}).level || 1;
    const filtered = Array.isArray(raw) ? raw.filter((q) => Math.abs((q._lv || 1) - curLv) <= 2) : [];
    loadGen(g, filtered);
  }
  const p = st.prog[gate] || { idx: 0, done: 0 };
  const curLv = p.level || 1;
  // pool quasi esaurito? genera nuove domande al livello attuale
  if ((p.idx || 0) >= GATES[gate].course.length - 2) {
    await generateQuestions(gate, 6, curLv);
  }
  const q = nextQuestion(st, gateOverride);
  // se la domanda è di un gate diverso (ripasso SRS), assicura il pool già filtrato per livello
  if (q.gate !== gate) {
    const raw2 = (await kvGet(GENQ_KEY(q.gate))) || [];
    const lv2 = (st.prog[q.gate] || {}).level || 1;
    loadGen(q.gate, Array.isArray(raw2) ? raw2.filter((x) => !x._lv || Math.abs(x._lv - lv2) <= 2) : []);
  }
  st.pending = { gate: q.gate, qid: q.qid, review: !!q.review };
  await kvSet(LEARN_KEY(id), st, 2592000);
  await sendTelegramMessage(token, id, q.text, q.keyboard);
}

async function sendBossQuestion(token, id, st) {
  const q = bossQuestion(st);
  if (!q) return;
  await kvSet(LEARN_KEY(id), st, 2592000);
  await sendTelegramMessage(token, id, q.text, q.keyboard);
}

async function dispatch(req, res) {
  const botToken = process.env.SHADOW_BOT_TOKEN;
  const chatId = process.env.SHADOW_BOT_CHAT_ID;
  const webhookSecret = process.env.TELEGRAM_WEBHOOK_SECRET;
  // Allow-list multi-utente: SHADOW_BOT_CHAT_ID può contenere più ID separati da
  // virgola/spazio (es. "123, 456"). Ogni utente ha i propri pasti/XP (chiavi
  // per-chatId), quindi i dati restano separati per persona. Lista vuota = aperto a tutti.
  const allowedChats = new Set(String(chatId || '').split(/[\s,]+/).map((s) => s.trim()).filter(Boolean));
  const isAllowed = (id) => allowedChats.size === 0 || allowedChats.has(String(id));

  if (!botToken) return res.status(500).json({ error: 'SHADOW_BOT_TOKEN mancante' });

  if (req.method === 'GET' && req.query?.setup === '1') {
    // Se è configurato un secret, il setup stesso richiede la stessa chiave:
    // GET /api/telegram/webhook?setup=1&key=<TELEGRAM_WEBHOOK_SECRET>
    if (webhookSecret && !safeEqual(String(req.query?.key || ''), webhookSecret)) {
      return res.status(401).json({ ok: false, error: 'setup non autorizzato: aggiungi ?key=<TELEGRAM_WEBHOOK_SECRET>' });
    }
    const webhookUrl = `${SITE_URL}/api/telegram/webhook`;
    // secret_token (opzionale ma raccomandato): Telegram lo rimanda in
    // X-Telegram-Bot-Api-Secret-Token a ogni update → possiamo verificare
    // che la richiesta arrivi davvero da Telegram e non da chiunque altro.
    let setupUrl = `https://api.telegram.org/bot${botToken}/setWebhook?url=${encodeURIComponent(webhookUrl)}`;
    if (webhookSecret) setupUrl += `&secret_token=${encodeURIComponent(webhookSecret)}`;
    const r = await fetch(setupUrl);
    const d = await r.json();
    // Registra il MENU comandi del bot (la lista che appare toccando "/")
    const commands = [
      { command: 'scienza', description: '🔬 Quiz Scienza & Biohacking (dai paper veri)' },
      { command: 'quiz', description: '🧠 Quiz del Gate attivo (+XP, livelli, streak)' },
      { command: 'gate', description: '🚪 Cambia materia (IA · Inglese · Français · Polski · Cultura · Scienza)' },
      { command: 'boss', description: '🐉 Boss Quiz: 6 domande, bonus XP' },
      { command: 'lezione', description: '📖 Micro-lezione di teoria sul Gate attivo' },
      { command: 'francese', description: '🇫🇷 Lezione di francese, in ordine (A1→C1)' },
      { command: 'quizfrancese', description: '🧠 Quiz veloce di francese (+XP, senza cambiare Gate)' },
      { command: 'polacco', description: '🇵🇱 Lezione di polacco, in ordine (A1→C1)' },
      { command: 'quizpolacco', description: '🧠 Quiz veloce di polacco (+XP, senza cambiare Gate)' },
      { command: 'progressi', description: '📈 Livello, streak, ripassi e avanzamento' },
      { command: 'spesa', description: '🛒 La spesa della prossima settimana' },
      { command: 'gusti', description: '🍽️ Le ricette che ti piacciono, salvate' },
      { command: 'salvataggio', description: 'Collega il tuo telefono al backup privato' },
      { command: 'oggi', description: '📅 Totale calorie e macro di oggi' },
      { command: 'collega', description: '🔗 Codice per collegare il telefono all’app' },
      { command: 'integratori', description: '💊 Lista integratori consigliati' },
      { command: 'analisi', description: '🔍 Analisi AI del tuo profilo + dati di oggi' },
      { command: 'help', description: 'ℹ️ Cosa posso fare' },
      { command: 'id', description: '🆔 Mostra il tuo chat_id Telegram' },
    ];
    const c = await fetch(`https://api.telegram.org/bot${botToken}/setMyCommands`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ commands }),
    });
    const cd = await c.json();
    return res.status(200).json({ ok: d.ok && cd.ok, webhook: d.description, commands: cd.ok ? `${commands.length} registrati` : cd.description, webhookUrl });
  }

  if (req.method !== 'POST') return res.status(200).json({ ok: true });

  // Verifica provenienza: se il webhook è stato registrato con secret_token,
  // ogni update autentico porta l'header X-Telegram-Bot-Api-Secret-Token.
  // Senza TELEGRAM_WEBHOOK_SECRET configurato il controllo è skipped
  // (retrocompatibilità: si attiva impostando l'env e rilanciando ?setup=1).
  if (webhookSecret && !safeEqual(String(req.headers?.['x-telegram-bot-api-secret-token'] || ''), webhookSecret)) {
    return res.status(401).json({ ok: false, error: 'secret token mancante o errato' });
  }

  const update = req.body;

  // ── Tap sui bottoni quiz (callback_query) — Gate della Conoscenza ──
  const cbq = update?.callback_query;
  if (cbq) {
    const cChat = cbq.message?.chat?.id;
    if (!isAllowed(cChat)) { await answerCbq(botToken, cbq.id); return res.status(200).json({ ok: true }); }
    const data = String(cbq.data || '');
    // 💊/✅ bottoni dei promemoria del Protocollo Cut (lib/cutReminders.js)
    if (data.startsWith('cut|')) {
      await handleCutCallback(cbq);
      return res.status(200).json({ ok: true });
    }
    // ▶️ prossima domanda normale
    if (data === 'lnext') {
      await answerCbq(botToken, cbq.id);
      await sendQuiz(botToken, cChat);
      return res.status(200).json({ ok: true });
    }
    // 🐉 avvia boss da bottone
    if (data === 'lboss') {
      await answerCbq(botToken, cbq.id);
      const raw = normLearn((await kvGet(LEARN_KEY(cChat))) || initLearn());
      await hydrateGen(raw.activeGate);
      let st = startBoss(raw);
      await sendTelegramMessage(botToken, cChat, `🐉 <b>BOSS QUIZ</b> — ${GATES[st.boss.gate].name}\n${st.boss.ids.length} domande. Pronto?`);
      await sendBossQuestion(botToken, cChat, st);
      return res.status(200).json({ ok: true });
    }
    // 🔀 cambio Gate (materia)
    if (data.startsWith('lg|')) {
      const gate = data.split('|')[1];
      let st = normLearn((await kvGet(LEARN_KEY(cChat))) || initLearn());
      if (GATES[gate]) { st.activeGate = gate; st.pending = null; await kvSet(LEARN_KEY(cChat), st, 2592000); }
      await answerCbq(botToken, cbq.id, GATES[gate] ? `${GATES[gate].emoji} ${GATES[gate].name}` : '');
      await sendQuiz(botToken, cChat, gate);
      return res.status(200).json({ ok: true });
    }
    // 🐉 risposta BOSS
    if (data.startsWith('bq|')) {
      const [, gate, qidS, optS] = data.split('|');
      await hydrateGen(gate);
      let st = normLearn((await kvGet(LEARN_KEY(cChat))) || initLearn());
      const g = gradeBoss(st, gate, parseInt(qidS, 10), parseInt(optS, 10));
      if (!g.ok) { await answerCbq(botToken, cbq.id); return res.status(200).json({ ok: true }); }
      await answerCbq(botToken, cbq.id, g.correct ? '✅' : '❌');
      if (g.done) {
        await kvSet(LEARN_KEY(cChat), g.state, 2592000);
        const perfect = g.score === g.of;
        await kvPush(`tg_queue:${cChat}`, { type: 'learn_boss', amount: g.bonus, score: g.score, of: g.of, ts: Date.now() });
        await sendTelegramMessage(botToken, cChat,
          `🐉 <b>BOSS sconfitto!</b>\nPunteggio: <b>${g.score}/${g.of}</b>${perfect ? ' — PERFETTO! 🏆' : ''}\n+${g.bonus} XP bonus\n\n${progressLine(g.state)}`,
          { inline_keyboard: [[{ text: '🧠 Continua', callback_data: 'lnext' }]] });
      } else {
        await sendBossQuestion(botToken, cChat, g.state);
      }
      return res.status(200).json({ ok: true });
    }
    // 📖 spiegazione più lunga (AI) su una domanda
    if (data.startsWith('lx|')) {
      const [, gate, qidS] = data.split('|');
      await hydrateGen(gate);
      const q = GATES[gate]?.course[parseInt(qidS, 10)];
      await answerCbq(botToken, cbq.id, 'Spiego meglio…');
      if (!q) return res.status(200).json({ ok: true });
      const plain = (t) => String(t || '').replace(/<[^>]+>/g, '');
      const out = await callAI([
        { role: 'system', content: 'Sei un tutor chiaro e brillante. Spiega in italiano, ~120 parole, PERCHÉ la risposta corretta è giusta e perché le altre no, con un esempio concreto e memorabile. SOLO testo semplice e tag <b> (niente markdown #, *, backtick). Niente ragionamento visibile.' },
        { role: 'user', content: `Domanda: ${plain(q.q)}\nRisposta corretta: ${q.a[q.correct]}\nOpzioni sbagliate: ${q.a.filter((_, i) => i !== q.correct).join('; ')}\nSpiegami meglio.` },
      ], true);
      const exp = String(out || '').replace(/<think>[\s\S]*?<\/think>/gi, '').replace(/[#*`]/g, '').trim();
      await sendTelegramMessage(botToken, cChat, exp ? `📖 ${exp}` : `💡 ${q.exp}`,
        { inline_keyboard: [[{ text: '▶️ Prossima domanda', callback_data: 'lnext' }]] });
      return res.status(200).json({ ok: true });
    }
    // risposta quiz normale
    if (data.startsWith('lq|')) {
      const [, gate, qidS, optS] = data.split('|');
      await hydrateGen(gate);
      let st = normLearn((await kvGet(LEARN_KEY(cChat))) || initLearn());
      const g = gradeAnswer(st, gate, parseInt(qidS, 10), parseInt(optS, 10));
      if (!g.ok) { await answerCbq(botToken, cbq.id, 'Già risposta'); return res.status(200).json({ ok: true }); }
      await kvSet(LEARN_KEY(cChat), g.state, 2592000);
      await kvPush(`tg_queue:${cChat}`, { type: 'learn_xp', amount: g.xpGained, gate, ts: Date.now() }); // sync XP all'app
      await answerCbq(botToken, cbq.id, g.correct ? `✅ +${g.xpGained} XP` : '❌');
      const head = g.correct ? `✅ <b>Giusto!</b> +${g.xpGained} XP${g.review ? ' (ripasso)' : ''}` : `❌ <b>Sbagliato.</b> +${g.xpGained} XP`;
      // feedback livello di studio adattivo
      const sl = studyLabel(g.level);
      const lvLine = g.levelDelta > 0 ? `\n📈 Livello studio: ${sl.emoji} <b>Lv ${sl.level} ${sl.label}</b> (salito!)`
        : g.levelDelta < 0 ? `\n📉 Livello studio: ${sl.emoji} <b>Lv ${sl.level} ${sl.label}</b> (sceso — ripassa!)`
        : `\n${sl.emoji} Livello studio: <b>Lv ${sl.level} ${sl.label}</b>`;
      await sendTelegramMessage(botToken, cChat, `${head}${lvLine}\n💡 ${safeHtml(g.exp)}\n\n${progressLine(g.state)}`,
        { inline_keyboard: [
          [{ text: '📖 Spiega meglio', callback_data: `lx|${gate}|${qidS}` }],
          [{ text: '▶️ Prossima domanda', callback_data: 'lnext' }],
        ] });
      // Cambio livello → genera domande al nuovo livello PRIMA di chiudere la
      // risposta: su Vercel la funzione può congelarsi appena `res` è inviata,
      // quindi un fire-and-forget qui morirebbe in silenzio. Il feedback è già
      // stato consegnato, quindi attendere non peggiora la UX. Cap di 25s
      // (budget maxDuration 60); se sfora, sendQuiz rimpolpa on-demand.
      if (g.levelDelta !== 0) {
        await Promise.race([
          generateQuestions(gate, 8, g.level),
          new Promise((r) => setTimeout(r, 25000)),
        ]).catch(() => {});
      }
      return res.status(200).json({ ok: true });
    }
    // ── Lezione di lingua completata → +XP, avanza all'unità successiva ──
    if (data.startsWith('lang|')) {
      const [, langCode, , idxS] = data.split('|');
      const pack = LANG_PACKS[langCode];
      const idx = parseInt(idxS, 10) || 0;
      if (!pack) { await answerCbq(botToken, cbq.id); return res.status(200).json({ ok: true }); }
      await answerCbq(botToken, cbq.id, '✅ +20 XP');
      await kvPush(`tg_queue:${cChat}`, { type: 'learn_xp', amount: 20, gate: pack.gate, ts: Date.now() });
      const nextIdx = Math.min(idx + 1, pack.allUnits.length - 1);
      const isLast = idx >= pack.allUnits.length - 1;
      await kvSet(LANG_PROGRESS_KEY(pack.code, cChat), { idx: nextIdx }, 31536000);
      if (isLast) {
        await sendTelegramMessage(botToken, cChat, `🏆 <b>Complimenti!</b> Hai completato tutte le lezioni di ${pack.label} (A1→${pack.allUnits[pack.allUnits.length - 1].level}). Scrivi ${pack.command} per ripassare dall'inizio quando vuoi.`);
        return res.status(200).json({ ok: true });
      }
      await sendLangLesson(pack, botToken, cChat, nextIdx);
      return res.status(200).json({ ok: true });
    }
    await answerCbq(botToken, cbq.id);
    return res.status(200).json({ ok: true });
  }

  const message = update?.message;
  if (!message) return res.status(200).json({ ok: true });

  const incomingChatId = message.chat?.id;
  // /id → risponde a CHIUNQUE (prima del filtro) col proprio chat_id, così puoi
  // aggiungerlo alla allow-list SHADOW_BOT_CHAT_ID su Vercel.
  if (String(message.text || '').trim().toLowerCase().replace(/^\//, '') === 'id') {
    await sendTelegramMessage(botToken, incomingChatId, `🆔 Il tuo chat_id è: <b>${incomingChatId}</b>`);
    return res.status(200).json({ ok: true });
  }
  if (!isAllowed(incomingChatId)) {
    return res.status(200).json({ ok: true });
  }

  let text = String(message.text || '').trim();
  if (/^\/salvataggio(?:@\w+)?$/i.test(text)) {
    const code = await makeBackupCode(message);
    if (code) await sendTelegramMessage(botToken, incomingChatId,
      'In Solo Levelling apri <b>Progressi → Cloud personale</b> e incolla <code>'+code+'</code>. Il codice vale 15 minuti per un solo dispositivo. Aprilo solo sul tuo telefono.');
    return res.status(200).json({ok:true});
  }

  if (/^\/collega(?:@\w+)?$/i.test(text)) {
    await sendTelegramMessage(botToken, incomingChatId, message.chat?.type !== 'private'
      ? 'Scrivimi /collega in privato: il codice è solo tuo.'
      : 'Apri Solo Levelling e incolla <code>' + deviceCode(incomingChatId) + '</code> nel riquadro <b>Collega Telegram</b>. Serve una volta per telefono. Non darlo a nessuno.');
    return res.status(200).json({ ok: true });
  }

  const cutText = text.match(/^\/(spesa|gusti)(?:@\w+)?$/i);
  if (cutText) {
    const reply = await cutCommand(cutText[1].toLowerCase(), incomingChatId).catch(() => '⚠️ Archivio non raggiungibile, riprova tra poco.');
    await sendTelegramMessage(botToken, incomingChatId, reply);
    return res.status(200).json({ ok: true });
  }

  // 🎤 Messaggio vocale → Whisper (Groq)
  if (!text && (message.voice || message.audio)) {
    const fileId = (message.voice || message.audio).file_id;
    const buf = await getTelegramFile(botToken, fileId);
    const transcript = buf ? await transcribeVoice(buf) : null;
    if (!transcript) {
      await sendTelegramMessage(botToken, incomingChatId, '⚠️ Non sono riuscito a trascrivere il vocale. Riprova o scrivi.');
      return res.status(200).json({ ok: true });
    }
    await sendTelegramMessage(botToken, incomingChatId, `🎤 <i>"${transcript}"</i>`);
    text = transcript.trim();
  }

  // 📷 Foto → piatto (vision) OPPURE 🏷️ etichetta nutrizionale (OCR) se la didascalia lo indica
  if (!text && message.photo?.length) {
    const caption = String(message.caption || '');
    const isLabel = /etichett|valori\s*nutriz|\bvalori\b|nutrition\s*facts|\blabel\b|confezione|barattolo/i.test(caption);
    const gMatch = caption.match(/(\d+(?:[.,]\d+)?)\s*(?:g|gr|gramm)/i);
    const grams = gMatch ? Math.round(parseFloat(gMatch[1].replace(',', '.'))) : null;
    const slotMatch = caption.match(/colazione|pranzo|cena|merenda/i);
    const slot = slotMatch ? slotMatch[0].toLowerCase() : null;
    const ph = message.photo[message.photo.length - 1]; // risoluzione massima
    const buf = await getTelegramFile(botToken, ph.file_id);
    if (!buf) {
      await sendTelegramMessage(botToken, incomingChatId, '⚠️ Non sono riuscito a scaricare la foto. Riprova.');
      return res.status(200).json({ ok: true });
    }
    if (isLabel) {
      const label = await extractLabelFromImage(buf.toString('base64'), 'image/jpeg');
      if (label) await processLabelMeal(botToken, incomingChatId, label, grams, slot);
      else await sendTelegramMessage(botToken, incomingChatId, '⚠️ Non sono riuscito a leggere l\'etichetta. Inquadra bene la <b>tabella valori nutrizionali</b>, con più luce e senza riflessi.');
      return res.status(200).json({ ok: true });
    }
    // 💊 Foto + didascalia "integratori"/"sintomi"/"consiglio" → consiglio integratori (knowledge base)
    if (/integrat|supplement|sintom|come sto|consigl|pillole|capsule|\bstack\b|vitamin/i.test(caption)) {
      const desc = await describeImage(buf.toString('base64'), 'image/jpeg');
      const profile = await kvGet(`tg_profile:${incomingChatId}`);
      const profLine = profile?.weightKg ? ` Atleta: ${profile.weightKg}kg${profile.age ? `, ${profile.age} anni` : ''}, obiettivo recomp/forza.` : '';
      const visionLine = desc ? `Nella foto si vede: ${desc}.` : 'La foto non è chiara.';
      const sys = `Sei un esperto di integrazione sportiva basata sull'evidenza. In base a ciò che mostra la foto e alla didascalia, consiglia in italiano (max ~150 parole, niente markdown pesante).
- Se la foto mostra INTEGRATORI: di' quali riconosci, se sono utili e a che dose secondo l'evidenza, cosa è ridondante e cosa eventualmente manca rispetto agli obiettivi.
- Se mostra una persona o un contesto: sii ONESTO — una foto NON permette di stabilire carenze o cosa ti serve. Spiega che servono SINTOMI descritti o esami del sangue, e dai consigli generali utili supportati dall'evidenza.
Consiglia SOLO integratori presenti nei PRINCIPI scientifici. Ricorda: gli integratori vengono dopo sonno/dieta/allenamento; non è diagnosi medica.${profLine}${knowledgePromptFor('integratori ' + caption + ' ' + (desc || ''), 3000)}`;
      const reply = await callAI([
        { role: 'system', content: sys },
        { role: 'user', content: `${visionLine}${caption ? ` Didascalia: "${caption}".` : ''}` },
      ], false);
      await sendTelegramMessage(botToken, incomingChatId, safeHtml(reply || '⚠️ Non sono riuscito a interpretare la foto. Descrivimi cosa vorresti sapere o quali sintomi hai.'));
      return res.status(200).json({ ok: true });
    }
    const parsed = await extractMealFromImage(buf.toString('base64'), 'image/jpeg');
    if (parsed?.type === 'meal' && parsed.items?.length) {
      await processMeal(botToken, incomingChatId, parsed);
    } else {
      await sendTelegramMessage(botToken, incomingChatId, '⚠️ Non sono riuscito a leggere il piatto. Più luce e inquadratura dall\'alto, oppure scrivi gli alimenti.\n💡 Per un\'<b>etichetta</b>: rimanda la foto con didascalia "etichetta" (+ grammi, es. "etichetta 50g").');
    }
    return res.status(200).json({ ok: true });
  }

  if (!text) return res.status(200).json({ ok: true });

  // Normalizza i comandi: "/scienza@NomeBot" → "/scienza" (il menu/gruppi aggiungono @bot)
  if (text.startsWith('/')) text = text.replace(/^(\/[A-Za-z_]+)@\w+/, '$1').trim();

  // ↩️ ANNULLA — "annulla" cancella l'ultimo pasto inserito (coda + sito)
  if (/^(annulla|undo|annullare|cancella ultimo)[\s!.]*$/i.test(text.trim())) {
    await undoLastMeal(botToken, incomingChatId);
    return res.status(200).json({ ok: true });
  }

  // ⏪ IERI — "ieri ..." registra il pasto nel giorno precedente
  let dayOffset = 0;
  if (/^ieri\b/i.test(text.trim())) {
    dayOffset = -1;
    text = text.replace(/^ieri\b[\s:,\-]*/i, '').trim();
    if (!text) {
      await sendTelegramMessage(botToken, incomingChatId, '⏪ Dimmi cosa hai mangiato ieri, es: <i>ieri cena: pollo 200g e riso 100g</i>');
      return res.status(200).json({ ok: true });
    }
  }

  // Comandi speciali
  if (text === '/start' || text === '/help') {
    await sendTelegramMessage(botToken, incomingChatId,
      '⚡ <b>Shadow Monarch Bot</b>\n\n' +
      'Dimmi cosa hai mangiato o che allenamento hai fatto — anche con 🎤 <b>vocale</b> o 📷 <b>foto del piatto</b>:\n\n' +
      '🍽️ <b>Pasto</b> — "Cena: pollo 200g, riso 100g cotto, insalata"\n' +
      '⏪ <b>Ieri</b> — "ieri cena: ..." registra il pasto nel giorno prima\n' +
      '↩️ <b>Annulla</b> — scrivi "annulla" per togliere l\'ultimo pasto (anche dal sito)\n' +
      '🏋️ <b>Workout</b> — "45 min corsa + 30 min pesi"\n' +
      '📷 <b>Foto piatto</b> — manda la foto del piatto, stimo io gli alimenti\n' +
      '🏷️ <b>Etichetta</b> — foto della tabella nutrizionale con didascalia "etichetta" (macro precisi dal confezionato; aggiungi i grammi es. "etichetta 50g")\n' +
      '💊 <b>Integratori</b> — foto dei tuoi integratori con didascalia "integratori" → ti dico cosa vale e cosa manca. Oppure scrivimi come ti senti (es. "sono stanco e dormo male") → consigli science-based\n' +
      '🎤 <b>Vocale</b> — dimmi a voce cosa hai mangiato\n\n' +
      '📅 /oggi — totale calorie e macro di oggi\n' +
      '🔗 /collega — codice per collegare il telefono all\'app\n' +
      '💊 /integratori — lista integratori consigliati\n' +
      '🧠 /quiz — Gate della Conoscenza: impara a pillole (+XP, livelli, streak)\n' +
      '🔬 /scienza — quiz Scienza & Biohacking (dai paper veri)\n' +
      '🚪 /gate — cambia materia (Programmazione+IA · Inglese · Français · Polski · Cultura · 🔬 Scienza)\n' +
      '🐉 /boss — Boss Quiz: 6 domande, bonus XP\n' +
      '📖 /lezione — micro-lezione di teoria sul Gate attivo\n' +
      '🇫🇷 /francese — lezione di francese in ordine, dalla A1 alla C1\n' +
      '🧠 /quizfrancese — quiz veloce di francese (senza passare da /gate)\n' +
      '🇵🇱 /polacco — lezione di polacco in ordine, dalla A1 alla C1\n' +
      '🧠 /quizpolacco — quiz veloce di polacco (senza passare da /gate)\n' +
      '📈 /progressi — livello, streak, ripassi e avanzamento\n\n' +
      'I macro sono calcolati su database nutrizionale reale, non stimati a caso 📊'
    );
    return res.status(200).json({ ok: true });
  }

  // ── Gate della Conoscenza ──
  if (text === '/quiz' || text === '/studia') {
    await sendQuiz(botToken, incomingChatId);
    return res.status(200).json({ ok: true });
  }
  if (text === '/gate' || text === '/materia') {
    await sendTelegramMessage(botToken, incomingChatId, '🚪 Scegli il <b>Gate</b> da studiare:', gateButtons());
    return res.status(200).json({ ok: true });
  }
  // 🔬 scorciatoia: imposta il gate Scienza e manda subito un quiz
  if (text === '/quizfrancese' || text === '/quizfr') {
    const st = normLearn((await kvGet(LEARN_KEY(incomingChatId))) || initLearn());
    st.activeGate = 'french'; st.pending = null;
    await kvSet(LEARN_KEY(incomingChatId), st, 2592000);
    await sendQuiz(botToken, incomingChatId, 'french');
    return res.status(200).json({ ok: true });
  }
  if (text === '/quizpolacco' || text === '/quizpl') {
    const st = normLearn((await kvGet(LEARN_KEY(incomingChatId))) || initLearn());
    st.activeGate = 'polish'; st.pending = null;
    await kvSet(LEARN_KEY(incomingChatId), st, 2592000);
    await sendQuiz(botToken, incomingChatId, 'polish');
    return res.status(200).json({ ok: true });
  }
  if (text === '/scienza' || text === '/salute' || text === '/biohacking') {
    const st = normLearn((await kvGet(LEARN_KEY(incomingChatId))) || initLearn());
    st.activeGate = 'scienza'; st.pending = null;
    await kvSet(LEARN_KEY(incomingChatId), st, 2592000);
    await sendQuiz(botToken, incomingChatId, 'scienza');
    return res.status(200).json({ ok: true });
  }
  if (text === '/boss') {
    const raw = normLearn((await kvGet(LEARN_KEY(incomingChatId))) || initLearn());
    await hydrateGen(raw.activeGate);
    let st = startBoss(raw);
    await sendTelegramMessage(botToken, incomingChatId, `🐉 <b>BOSS QUIZ</b> — ${GATES[st.boss.gate].name}\n${st.boss.ids.length} domande, niente aiuti. Pronto?`);
    await sendBossQuestion(botToken, incomingChatId, st);
    return res.status(200).json({ ok: true });
  }
  if (text === '/lezione' || text === '/teoria') {
    const st = normLearn((await kvGet(LEARN_KEY(incomingChatId))) || initLearn());
    const G = GATES[st.activeGate];
    await sendTelegramMessage(botToken, incomingChatId, `📖 Preparo una micro-lezione di <b>${G.name}</b>…`);
    const out = await callAI([
      { role: 'system', content: 'Sei un tutor che spiega in modo semplice e memorabile, in italiano. Micro-lezione di ~120 parole su UN concetto chiave, con un esempio concreto. Usa <b>grassetto</b> per i termini. SOLO testo e tag <b> (niente markdown #, *, backtick). Niente ragionamento visibile.' },
      { role: 'user', content: `Materia: ${G.name}. Fammi una micro-lezione su un concetto utile e non banale di questa materia, per chi impara a pillole. Scegli tu il sotto-argomento.` },
    ], true);
    const lesson = String(out || '').replace(/<think>[\s\S]*?<\/think>/gi, '').replace(/[#*`]/g, '').trim();
    await sendTelegramMessage(botToken, incomingChatId,
      lesson ? `📖 <b>${G.name} — micro-lezione</b>\n\n${lesson}` : '⚠️ Lezione non disponibile, riprova tra poco.',
      { inline_keyboard: [[{ text: '🧠 Quiz su questo', callback_data: 'lnext' }]] });
    return res.status(200).json({ ok: true });
  }
  if (text === '/francese' || text === '/french') {
    const pack = LANG_PACKS.fr;
    const prog = (await kvGet(LANG_PROGRESS_KEY(pack.code, incomingChatId))) || { idx: 0 };
    const idx = Math.max(0, Math.min(pack.allUnits.length - 1, prog.idx || 0));
    await sendTelegramMessage(botToken, incomingChatId, '🇫🇷 Preparo la tua lezione di francese…');
    await sendLangLesson(pack, botToken, incomingChatId, idx);
    return res.status(200).json({ ok: true });
  }
  if (text === '/polacco' || text === '/polish') {
    const pack = LANG_PACKS.pl;
    const prog = (await kvGet(LANG_PROGRESS_KEY(pack.code, incomingChatId))) || { idx: 0 };
    const idx = Math.max(0, Math.min(pack.allUnits.length - 1, prog.idx || 0));
    await sendTelegramMessage(botToken, incomingChatId, '🇵🇱 Preparo la tua lezione di polacco…');
    await sendLangLesson(pack, botToken, incomingChatId, idx);
    return res.status(200).json({ ok: true });
  }
  if (text === '/progressi') {
    const st = (await kvGet(LEARN_KEY(incomingChatId))) || initLearn();
    await sendTelegramMessage(botToken, incomingChatId, progressCard(st),
      { inline_keyboard: [[{ text: '🧠 Quiz', callback_data: 'lnext' }, { text: '🐉 Boss', callback_data: 'lboss' }]] });
    return res.status(200).json({ ok: true });
  }

  if (text === '/oggi') {
    const day = await kvGet(todayKey(incomingChatId));
    if (!day || (!day.kcal && !day.burn)) {
      await sendTelegramMessage(botToken, incomingChatId, '📅 <b>Oggi</b>\n\nNiente ancora registrato. Mandami un pasto o un allenamento!');
      return res.status(200).json({ ok: true });
    }
    const net = day.kcal - day.burn;
    let reply = '📅 <b>Riepilogo di oggi</b>\n\n';
    reply += `🍽️ Pasti: <b>${day.meals}</b> · 🏋️ Workout: <b>${day.workouts}</b>\n\n`;
    reply += `📊 Assunte: <b>${day.kcal} kcal</b>\n`;
    reply += `   P ${day.protein}g · C ${day.carbs}g · G ${day.fat}g\n`;
    if (day.burn) reply += `🔥 Bruciate: <b>${day.burn} kcal</b>\n`;
    reply += `\n⚖️ Netto: <b>${net} kcal</b>`;
    await sendTelegramMessage(botToken, incomingChatId, reply);
    return res.status(200).json({ ok: true });
  }

  if (text === '/integratori') {
    const reply = '💊 <b>Integratori consigliati oggi</b>\n\n' +
      '🌅 <b>Mattino (colazione)</b>\n' +
      '☀️ Vitamina D3 — 2000 IU\n🔵 Creatina monoidrato — 5g\n⚪ Multivitaminico — 1 cps\n🟤 Probiotico — 1 cps a stomaco vuoto\n\n' +
      '⚡ <b>Pre-workout</b>\n' +
      '🔵 Creatina — 3-5g (se non presa mattino)\n🔴 Elettroliti — 1 serving\n🟠 Caffeina — 100-200mg (opzionale)\n\n' +
      '💪 <b>Post-workout</b>\n' +
      '🥛 Whey Protein — 25-35g entro 30 min\n🔴 Elettroliti — recupero\n\n' +
      '🌙 <b>Sera</b>\n' +
      '🟡 Omega-3 — 2g EPA+DHA con cena\n🟣 Magnesio glicin. — 300mg per il sonno\n🌙 Caseina — 25-30g opzionale pre-sonno\n\n' +
      '<i>Profilo: recomp, allenamento frequente.</i>';
    await sendTelegramMessage(botToken, incomingChatId, reply);
    return res.status(200).json({ ok: true });
  }

  if (text === '/analisi') {
    await sendTelegramMessage(botToken, incomingChatId, '🔍 <b>Analisi in corso…</b>\n\nRaccoglie i tuoi dati e chiede a Nemotron 550B + ricerca web. Attendi 10-20 secondi.');
    try {
      const st = (await kvGet(LEARN_KEY(incomingChatId))) || initLearn();
      const day = (await kvGet(todayKey(incomingChatId))) || {};
      const ctx = [
        `Atleta (Telegram): obiettivo ${st.goal || 'recomp'}, XP ${st.xp || 0}, livello studio ${(st.prog || {}).generale?.level || 1}, streak ${st.streak || 0}gg.`,
        day.kcal ? `Oggi: ${day.kcal}kcal, P${day.protein}g C${day.carbs}g G${day.fat}g, burn ${day.burn || 0}kcal.` : 'Oggi: nessun dato pasto registrato.',
        `Sessioni oggi: pasti ${day.meals || 0}, workout ${day.workouts || 0}.`,
      ].join(' ');
      const providers = [
        { key: () => process.env.GROQ_API_KEY, model: 'openai/gpt-oss-120b', baseUrl: GROQ_BASE },
        { key: () => process.env.KIMI_NVIDIA_API_KEY, model: process.env.KIMI_NVIDIA_MODEL || 'moonshotai/kimi-k2.6', baseUrl: NVIDIA_BASE },
      ];
      let aiReply = '';
      for (const p of providers) {
        const k = p.key();
        if (!k) continue;
        // 2 provider × 20s poteva superare da solo i 30s totali della funzione,
        // senza lasciare spazio al fallback (stesso bug di callAI, vedi sopra).
        const ctrl = new AbortController();
        const t = setTimeout(() => ctrl.abort(), 10000);
        try {
          const r = await fetch(`${p.baseUrl}/chat/completions`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${k}` },
            body: JSON.stringify({
              model: p.model,
              messages: [
                { role: 'system', content: 'Sei un coach AI. Analizza brevemente il profilo dell\'atleta in 3-5 punti concreti. Rispondi in italiano, max 300 parole, niente markdown pesante.' },
                { role: 'user', content: ctx },
              ],
              max_tokens: 400,
              temperature: 0.7,
            }),
            signal: ctrl.signal,
          });
          clearTimeout(t);
          const d = await r.json();
          const c = d?.choices?.[0]?.message?.content?.trim();
          if (r.ok && c) { aiReply = c; break; }
        } catch (_) { clearTimeout(t); }
      }
      if (!aiReply) aiReply = 'Analisi non disponibile in questo momento. Riprova tra qualche minuto.';
      await sendTelegramMessage(botToken, incomingChatId, `🔍 <b>Analisi Profilo</b>\n\n${aiReply}`);
    } catch (e) {
      await sendTelegramMessage(botToken, incomingChatId, '❌ Errore durante l\'analisi. Riprova tra qualche minuto.');
    }
    return res.status(200).json({ ok: true });
  }

  // Rilevamento misurazioni corporee — bypass AI
  const measurement = detectMeasurement(text);
  if (measurement && Object.values(measurement).some(Boolean)) {
    const payload = { type: 'measurement', ts: Date.now(), ...measurement };
    await kvPush(`tg_queue:${incomingChatId}`, payload);
    // Profilo persistente completo (30 giorni) — MERGE: non sovrascrive i campi mancanti
    const prevProfile = (await kvGet(`tg_profile:${incomingChatId}`)) || {};
    const profile = {
      ...prevProfile,
      ...(measurement.weight      != null ? { weightKg: measurement.weight } : {}),
      ...(measurement.height      != null ? { heightCm: measurement.height } : {}),
      ...(measurement.bodyFat     != null ? { bodyFatPct: measurement.bodyFat } : {}),
      ...(measurement.bodyWater   != null ? { bodyWaterPct: measurement.bodyWater } : {}),
      ...(measurement.visceral    != null ? { visceralFat: measurement.visceral } : {}),
      ...(measurement.leanMass    != null ? { leanMassKg: measurement.leanMass } : {}),
      ...(measurement.muscleMass  != null ? { muscleMassKg: measurement.muscleMass } : {}),
      ...(measurement.age         != null ? { age: measurement.age } : {}),
      ...(measurement.sex         != null ? { sex: measurement.sex } : {}),
      ...(measurement.targetWeight!= null ? { targetWeightKg: measurement.targetWeight } : {}),
    };
    await kvSet(`tg_profile:${incomingChatId}`, profile, 2592000);
    let lines = [];
    if (measurement.weight) lines.push(`⚖️ Peso: <b>${measurement.weight} kg</b>`);
    if (measurement.bodyFat) lines.push(`💧 Body fat: <b>${measurement.bodyFat}%</b>`);
    if (measurement.bodyWater) lines.push(`💦 Body water: <b>${measurement.bodyWater}%</b>`);
    if (measurement.visceral) lines.push(`🔴 Grasso viscerale: <b>${measurement.visceral}</b>`);
    if (measurement.leanMass) lines.push(`💪 Massa magra: <b>${measurement.leanMass} kg</b>`);
    if (measurement.muscleMass) lines.push(`🏋️ Muscolo: <b>${measurement.muscleMass} kg</b>`);
    if (measurement.height) lines.push(`📏 Altezza: <b>${measurement.height} cm</b>`);
    if (measurement.age) lines.push(`🎂 Età: <b>${measurement.age} anni</b>`);
    if (measurement.sex) lines.push(`👤 Sesso: <b>${measurement.sex === 'M' ? 'Maschio' : 'Femmina'}</b>`);
    if (measurement.targetWeight) lines.push(`🎯 Target peso: <b>${measurement.targetWeight} kg</b>`);
    if (!lines.length) return res.status(200).json({ ok: true });
    const reply = lines.join('\n') + '\n\n📊 Salvato nel profilo — apri il sito per vedere i dati aggiornati.';
    await sendTelegramMessage(botToken, incomingChatId, reply);
    return res.status(200).json({ ok: true });
  }

  // Analisi AI
  const useFast = isSimpleQuery(text);
  const raw = await callAI([
    { role: 'system', content: SYSTEM_PROMPT },
    { role: 'user', content: text },
  ], useFast);

  if (!raw) {
    await sendTelegramMessage(botToken, incomingChatId, '⚠️ Errore analisi AI. Riprova tra poco.');
    return res.status(200).json({ ok: true });
  }

  const parsed = parseAIResponse(raw);

  // ── PASTO: macro calcolati su database reale ──
  if (parsed && parsed.type === 'meal') {
    await processMeal(botToken, incomingChatId, parsed, dayOffset);
    return res.status(200).json({ ok: true });
  }

  // ── WORKOUT: burn calcolato via tabella MET (peso reale dal profilo) ──
  if (parsed && parsed.type === 'workout') {
    const name = parsed.name || 'Workout';
    const profile = await kvGet(`tg_profile:${incomingChatId}`);
    const weightKg = Number(profile?.weightKg) || 75;
    const b = computeBurn(parsed.activities, weightKg);

    await kvPush(`tg_queue:${incomingChatId}`, {
      type: 'workout', ts: Date.now(), burn: b.burn, name,
    });
    const day = await addDaily(incomingChatId, { burn: b.burn });

    let reply = `🏋️ <b>${name}</b>\n`;
    if (b.lines.length) reply += '\n' + b.lines.join('\n') + '\n';
    reply += '━━━━━━━━━━━\n';
    reply += `🔥 <b>~${b.burn} kcal bruciate</b>`;
    if (parsed.intensity) reply += ` · intensità ${parsed.intensity}/10`;
    if (parsed.post) reply += `\n💊 ${parsed.post}`;
    reply += `\n\n📅 Oggi: 🔥 ${day.burn} bruciate · netto ${day.kcal - day.burn} kcal`;
    reply += '\n🔄 <i>Apri il sito per i dati aggiornati.</i>';
    await sendTelegramMessage(botToken, incomingChatId, reply);
    return res.status(200).json({ ok: true });
  }

  // ── Domanda / consiglio: rispondi col CERVELLO scientifico (knowledge base) ──
  const profile = await kvGet(`tg_profile:${incomingChatId}`);
  const profLine = profile?.weightKg ? ` Profilo utente: ${profile.weightKg}kg${profile.heightCm ? `, ${profile.heightCm}cm` : ''}${profile.age ? `, ${profile.age} anni` : ''}.` : '';
  const coachSys = `Sei il coach AI dello Shadow Hunter System: esperto di fitness, nutrizione, arti marziali, sonno e longevità. Rispondi in italiano, diretto, pratico e azionabile, massimo ~150 parole. Quando pertinente, FONDA i consigli sui PRINCIPI SCIENTIFICI qui sotto e cita brevemente il dato (es. "studi mostrano...").
Se l'utente descrive SINTOMI o SENSAZIONI (stanchezza, sonno scarso, poca energia, stress, dolori articolari, scarso recupero, fame, ecc.): collega a possibili cause modificabili e suggerisci 2-3 interventi concreti + eventuali INTEGRATORI supportati dall'evidenza (con dose) presenti nei principi. Ricorda sempre che NON è una diagnosi medica e che gli integratori vengono dopo sonno/dieta/allenamento; per sintomi persistenti suggerisci un controllo medico/del sangue. Niente markdown pesante.${profLine}${knowledgePromptFor(text)}`;
  const coachReply = await callAI([
    { role: 'system', content: coachSys },
    { role: 'user', content: text },
  ], isSimpleQuery(text));
  await sendTelegramMessage(botToken, incomingChatId, safeHtml(coachReply || parsed?.text || raw));
  return res.status(200).json({ ok: true });
}

// Se il KV è irraggiungibile (429/timeout) è MEGLIO fermarsi che proseguire con
// uno stato fresco: i flussi read→write azzererebbero XP/streak/pasti reali.
export default async function handler(req, res) {
  try {
    return await dispatch(req, res);
  } catch (err) {
    if (err?.name === 'KvError') {
      const chatId = req.body?.callback_query?.message?.chat?.id || req.body?.message?.chat?.id;
      if (chatId && process.env.SHADOW_BOT_TOKEN) {
        try {
          await sendTelegramMessage(process.env.SHADOW_BOT_TOKEN, chatId,
            '⚠️ Memoria temporaneamente offline: per non rischiare di perdere il progresso non ho salvato nulla. Riprova tra qualche secondo.');
        } catch (_) {}
      }
      return res.status(503).json({ ok: false, error: 'kv offline', detail: err.message });
    }
    throw err;
  }
}
