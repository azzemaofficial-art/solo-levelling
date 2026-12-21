// Il fumetto di Emanuele: 8 capitoli originali, uno ogni due settimane del piano.
// Ogni seduta fatta colora una vignetta; le casse e i gettoni vengono solo dalle sedute.
import { localDateKey, plannedWorkoutDate } from './trainingLog.js';
import { weekDates } from './planWeeks.js';
import { writeLocal } from './progressRecovery.js';
import { tracksLift } from './liftMemory.js';

export const COMIC_KEY = 'shadow_monarch_comic_v1';
export const COMIC_START = '2026-12-10'; // da qui le sedute valgono un gettone
export const WELCOME_TICKETS = 3;
export const CHEST_TICKETS = 3;
export const CHEST_AT = 4; // sedute della settimana per aprire la cassa

// Due pagine per capitolo: la seconda esce nella seconda settimana.
export const CHAPTERS = [
  { title: 'La città spenta', crops: ['12% 78%', '88% 6%'], sfx: 'SSSH…', pages: ['Una notte la Stasi, una marea d’inchiostro, sale dal porto e si beve tutti i colori. La gente smette di muoversi. Uno solo ha ancora qualcosa di acceso addosso: una sciarpa rossa.', 'Lui non sa combattere. Sa solo che ogni volta che si muove, sotto i piedi torna un po’ di colore.'] },
  { title: 'Il primo passo', crops: ['34% 100%', '76% 8%'], sfx: 'TAP TAP!', pages: ['Mille gradini sotto la pioggia, fino al vecchio dojo. Al decimo vorrebbe fermarsi. Al centesimo ha smesso di contarli.', 'In cima non c’è nessun maestro. C’è un quaderno vuoto: «Scrivi quello che fai. Il resto viene».'] },
  { title: 'Le radici', crops: ['40% 26%', '98% 46%'], sfx: 'TOC!', pages: ['Colpisce lo stesso palo ogni giorno. Non si muove niente. Poi, una mattina, dal legno esce una luce d’oro.', 'Le radici del dojo arrivano sotto tutta la città. Se le accende una per una, la Stasi non può più passare.'] },
  { title: 'Motore acceso', crops: ['68% 40%', '100% 92%'], sfx: 'WHOOSH!', pages: ['Corre sui tetti e dietro di lui i quartieri si riaccendono: rossi, gialli, verdi. Per la prima volta è l’inchiostro a scappare.', 'Ma la marea ha imparato a riconoscerlo. E comincia a copiarlo.'] },
  { title: 'Il rivale', crops: ['34% 22%', '72% 22%'], sfx: 'TU?!', pages: ['Sul ponte lo aspetta uno con la sua faccia, fatto d’inchiostro. Ogni scusa che ha usato nella vita, adesso tira pugni.', 'Non si batte con la forza: quell’ombra è forte quanto lui. Si batte con una volta in più.'] },
  { title: 'Il respiro prima del colpo', crops: ['50% 18%', '50% 100%'], sfx: 'FFFFH…', pages: ['L’onda più grande di tutte si alza sul porto. Lui non corre. Si ferma in mezzo all’acqua e conta: cinque dentro, cinque fuori.', 'Chi sa riposare sa colpire. Quando riapre gli occhi, attorno ai piedi l’acqua è diventata luce.'] },
  { title: 'Tutto il fuoco', crops: ['28% 42%', '78% 72%'], sfx: 'KABOOM!', pages: ['Un pugno solo, ma ci sono dentro quattordici settimane. L’onda si spacca in due e il cielo prende fuoco.', 'La Stasi perde pezzi. Resta l’ultimo: piccolo, nero, nascosto in cima al grattacielo più alto.'] },
  { title: 'L’ultima vignetta', crops: ['52% 0%', '88% 34%'], sfx: 'ADESSO!', pages: ['In cima non trova un mostro. Trova una pagina bianca e una matita. La Stasi era la paura di cominciare a disegnare.', 'Sorge il sole. La città è piena di colori. E adesso la storia la scrivi tu.'] },
];
export const chapterOf = (week) => Math.min(CHAPTERS.length, Math.floor(Math.max(0, week) / 2) + 1);
export const chapterArt = (n) => `/fumetto/cap${n}.webp`;

// un disegno per ogni giorno della settimana (lunedì = 0)
const ART = ['calcio', 'forza', 'pugno', 'tiro', 'mma', 'affondo', 'riposo'];
export const sessionArt = (index, session) => `/fumetto/${session?.winter ? (index === 0 || index === 3 ? "forza" : "affondo") : ART[index]}.webp`;

// pasti senza foto (shake, pre-calcio, contorni): un disegno al posto del riquadro vuoto
const MEAL_ART = [[/pre-calcio/i, 'calcio'], [/dopo calcio/i, 'esulta'], [/pesi/i, 'forza'], [/mma|allenamento/i, 'fasce'], [/uscita/i, 'riposo']];
export const mealArt = (label) => `/fumetto/${MEAL_ART.find(([words]) => words.test(label))?.[1] || 'cibo'}.webp`;

// Le 7 vignette della settimana: fatta / oggi / saltata / riposo / da fare.
export function weekPanels(log, days, week, start, now = new Date()) {
  const today = localDateKey(now);
  return weekDates(week, start).map((date, i) => {
    const session = days[i];
    const rest = session.duration === '—';
    const done = log.some((e) => plannedWorkoutDate(e) === date);
    return { date, i, session, rest, done, today: date === today, missed: !done && !rest && session.type !== 'optional' && date < today, art: sessionArt(i, session) };
  });
}

// «4/5»: sul totale contano le sedute previste più quelle in più che ha fatto (MMA facoltativa, domenica).
export const weekScore = (panels) => ({
  done: panels.filter((p) => p.done).length,
  planned: panels.filter((p) => p.done || (!p.rest && p.session.type !== 'optional')).length,
});

// Giorni di fila con almeno una seduta. La domenica è riposo: non spezza e non conta.
// Oggi non ancora allenato non spezza (c'è ancora tempo).
export function dayStreak(log, now = new Date()) {
  const trained = new Set(log.map((e) => plannedWorkoutDate(e)));
  let streak = 0;
  for (let back = 0; back < 400; back += 1) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - back);
    if (trained.has(localDateKey(d))) streak += 1;
    else if (back > 0 && d.getDay() !== 0) break;
  }
  return streak;
}

export const readComic = (storage = globalThis.localStorage) => {
  try {
    const s = JSON.parse(storage.getItem(COMIC_KEY) || '{}');
    return s && typeof s === 'object' && !Array.isArray(s) ? s : {};
  } catch { return {}; }
};

export const saveComic = (state) => writeLocal(COMIC_KEY, JSON.stringify(state));

// Gettoni per la sala giochi: 3 di benvenuto + uno per seduta + 3 per cassa − quelli spesi.
export const ticketsOf = (state, log) => Math.max(0, WELCOME_TICKETS + log.filter((e) => e.date >= COMIC_START).length +
  CHEST_TICKETS * Object.keys(state.chests || {}).length - (Number(state.spent) || 0));

export const weekSessionsDone = (log, week, start) => {
  const dates = weekDates(week, start);
  return new Set(log.map((e) => plannedWorkoutDate(e)).filter((d) => dates.includes(d))).size;
};

// Seduta guidata: ogni serie è una schermata. Nelle superserie i due esercizi si alternano e si riposa dopo la coppia.
export function sessionCards(exercises) {
  const cards = [];
  for (let i = 0; i < exercises.length;) {
    const block = exercises[i][2]?.block || '';
    let end = i + 1;
    if (block.startsWith('Superserie')) while (exercises[end]?.[2]?.block === block) end += 1;
    const group = exercises.slice(i, end).map(([name, dose, info = {}]) => {
      const [, sets, reps] = dose.match(/^(\d+) ?× ?(.+)$/) || [];
      return { name, info, block, cue: info.cue, load: tracksLift(info), sets: Number(sets) || 1, dose: reps || dose, seconds: 60 * (Number(dose.match(/^(\d+) min$/)?.[1]) || 0) };
    });
    const rest = group.length > 1 ? 75 : block === 'Forza' ? 90 : 60;
    for (let set = 1; set <= Math.max(...group.map((g) => g.sets)); set += 1) {
      const turn = group.filter((g) => g.sets >= set);
      turn.forEach((g, k) => cards.push({ ...g, set, rest: g.sets > 1 && k === turn.length - 1 ? (g.info.rest ?? rest) : 0 }));
    }
    i = end;
  }
  return cards;
}

const STEP_ART = [[/camminata|bici|corsa/i, 'scalata'], [/stretch|plank|respir|marcia/i, 'medita'], [/squat|affondo|stacco|leg |bulgaro|anca/i, 'affondo'], [/press|fly|spinte|tricip|alzate/i, 'pugno'], [/regolazioni/i, 'fasce'], [/nordic|polpacci|copenhagen|palla|scatto|tiro|bound|frenate/i, 'tiro']];
export const stepArt = (name) => `/fumetto/${STEP_ART.find(([words]) => words.test(name))?.[1] || 'forza'}.webp`;
