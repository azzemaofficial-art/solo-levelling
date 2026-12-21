import { dateOfWeekday } from '../src/utils/trainingLog.js';
import { CLIP_JOINTS } from './mmaClips.js';
import { exerciseVideos } from '../src/data/exerciseVideos.js';
import { durationLabel } from './weeklyConditioning.js';

export const FRIDAY_ID = 'mma-friday';
export const FRIDAY_TITLE = 'MMA del venerdì';
const firstFriday = '2026-12-04';
const endDate = '2031-12-04';
const longFrom = '2026-12-18'; // dalla settimana 12 la seduta dura quasi un'ora

// Each chapter demonstrates the movement named in the Italian guide.
const bhf = (label, start, end) => ({ id: 'LyR0l_GEgZI', channel: 'British Heart Foundation', label, start, end });
export const fridayVideos = {
  march: bhf('Marcia sul posto', 77, 101),
  taps: bhf('Tocchi laterali', 101, 134),
  turn: { id:'MZn7hI5sWzI', label:'Rotazione del busto da seduti', channel:'NHS University Hospitals Plymouth Physiotherapy' },
  stand: { id:'Dg20pIkkzh8', label:'Dalla seduta alla posizione in piedi', channel:'NHS University Hospitals Plymouth Physiotherapy' },
  guard: { ...exerciseVideos['Footwork e guardia'][0], label:'Passi e guardia' }, jab: exerciseVideos['MMA · Jab'][0], cross: exerciseVideos['MMA · Diretto e rotazione'][0],
  onetwo: exerciseVideos['MMA · 1-2 col passo'][0], shadow: exerciseVideos['MMA · Shadow'][0], parry: exerciseVideos['MMA · Parata'][0], teep: exerciseVideos['MMA · Teep'][0],
  cool: { id: 'Xyto7aO3rsA', channel: 'British Heart Foundation', label: 'Defaticamento', start: 60, end: 247 },
};

// Personal planning goals. An anniversary prompts a conversation with the club.
export const fridayYears = [
  ['Costruire le basi', 'Scegli una palestra di MMA e un tecnico di riferimento. Porta il diario delle due sedute e concorda il primo obiettivo da rivedere insieme.'],
  ['Allenarsi con continuità', 'Con il tecnico, confronta presenza in palestra, recupero e qualità del movimento. Fissate una prova ripetibile e una data per rifarla.'],
  ['Valutare il percorso dilettantistico', 'Se il tecnico ti ritiene pronto, concordate esperienza agonistica dilettantistica adatta al tuo livello e i requisiti federali da soddisfare.'],
  ['Consolidare l’esperienza', 'Rivedi con la squadra le esperienze in palestra e in gara. Annota cosa ha funzionato, come hai recuperato e una priorità per il ciclo seguente.'],
  ['Valutare il passaggio al professionismo', 'Porta al tecnico il diario e l’esperienza agonistica accumulata. La decisione sul passaggio richiede una valutazione in palestra e degli incontri disputati.'],
];

// Four timed rounds can follow the weekly assignment brought back from the club.
export function fridayVideoId(input) {
  try {
    const url = new URL(input);
    if (!['https:', 'http:'].includes(url.protocol)) return null;
    const host = url.hostname.replace(/^(www|m)\./, '');
    const id = host === 'youtu.be' ? url.pathname.slice(1) : host === 'youtube.com'
      ? (url.pathname === '/watch' ? url.searchParams.get('v') : /^\/(shorts|embed)\/([^/]+)$/.exec(url.pathname)?.[2]) : null;
    return /^[\w-]{11}$/.test(id || '') ? id : null;
  } catch { return null; }
}

const technicalRounds = [
  ['Ripeti il movimento', 'Ripeti il primo elemento al tuo ritmo. Puoi fermare un tratto per confrontare due ripetizioni.'],
  ['Cambia lato', 'Alterna i lati se il movimento lo permette. Inserisci una pausa tra le ripetizioni.'],
  ['Ricostruisci la sequenza', 'Riparti dal primo elemento. Rivedi un passaggio prima di ripeterlo.'],
  ['Confronta due ripetizioni', 'Ripeti la consegna del primo round e conserva un breve replay per il confronto in palestra.'],
];
// Prima metà tecnica, seconda metà fiato: niente sparring e niente colpi alla massima potenza.
const longRounds = [
  ['Guardia e passi', 'Muoviti in guardia: avanti, indietro e di lato. Dopo ogni spostamento fermati un attimo e controlla piedi e mani.', 'guard'],
  ['Jab', 'Jab singolo, poi doppio. La mano dietro resta sulla guancia, il colpo torna per la stessa strada.', 'jab'],
  ['Jab e diretto', 'Jab, diretto, passo di lato. Ruota sulla punta del piede dietro e chiudi in guardia.', 'cross'],
  ['Combo in movimento', 'Entra con il passo, 1-2, esci a 45 gradi. Se preferisci usa la combo da provare oggi.', 'onetwo'],
  ['Mani veloci', 'Quindici secondi di pugni leggeri e veloci, quarantacinque di guardia e passi. Ripeti fino al segnale.', 'shadow'],
  ['Parata e risposta', 'Immagina il jab che arriva: parata piccola, poi subito 1-2. Al sacco lavora al 60% con le fasce.', 'parry'],
  ['Calci leggeri', 'Cinque calci frontali bassi per lato, leggeri e controllati, poi 1-2. Mai alla massima potenza.', 'teep'],
  ['Round libero', 'Metti insieme tutto: passi, jab, combo, parata. Finisci in guardia, anche se sei stanco.', 'shadow'],
];
const openingWeeks = [
  ['Il tuo riferimento', 240, false], ['Scarico dopo il calcio', 180, false],
  ['Collega due elementi', 240, true], ['Allunga gli intervalli', 270, true],
  ['Alterna sequenza e pausa', 270, true], ['Ripeti la sequenza a due ritmi', 300, true],
  ['Ripeti il riferimento iniziale', 240, false],
];

export function fridayDateFor(date) {
  const friday = dateOfWeekday(4, date);
  return friday >= firstFriday && friday < endDate ? friday : null;
}

export function fridayWeekKey(friday, previous = false) {
  const date = new Date(friday + 'T12:00:00');
  if (previous) date.setDate(date.getDate() - 7);
  return dateOfWeekday(0, date);
}

export function latestFridayFeedback(reps) {
  return reps.flatMap(rep => [...(rep.notes || []), rep.feedback, rep.rotationReview]
    .filter(note => note && (note.joint === 'Appoggi' && ['confirmed','disputed'].includes(note.verdict) ||
      note.joint === 'Rotazione del busto' && ['matches','differs','unclear'].includes(note.rotation)))
    .map(note => ({...note, repId:rep.id, session:rep.session})))
    .sort((a,b) => (b.updatedAt || 0) - (a.updatedAt || 0))[0] || null;
}

export function fridayPlan(friday, { records = [], choice, feedback, assignment } = {}) {
  if (!friday || friday < firstFriday || friday >= endDate) return null;
  const age = Math.round((Date.parse(friday) - Date.parse(firstFriday)) / 604800000);
  const year = Number(friday.slice(0, 4)) - 2026 + (friday.slice(5) >= '12-04' ? 1 : 0);
  const cycle = (age - openingWeeks.length) % 4;
  const [title, scheduledSec, mixed] = openingWeeks[age] || [
    ['Riparti dalla cadenza di riferimento', 'Collega due elementi', 'Mantieni il ritmo', 'Scarico'][cycle],
    [240, 255 + 5 * year, 270 + 10 * year, 180][cycle], cycle === 1 || cycle === 2,
  ];
  const previous = records.filter(s => s.exerciseId === FRIDAY_ID && s.weekKey === fridayWeekKey(friday, true) && s.activeMs > 0)
    .sort((a, b) => b.at - a.at)[0];
  const difficult = Number.isInteger(previous?.effort) && previous.effort >= 7;
  const partial = previous?.finished && previous.completed < previous.rounds;
  const restart = !previous && records.some(s => s.exerciseId === FRIDAY_ID && s.activeMs > 0 && s.weekKey < fridayWeekKey(friday, true));
  const dose = ['light', 'standard'].includes(choice) ? choice : difficult || partial ? 'light' : 'standard';
  const deload = scheduledSec === 180;
  const easy = deload || dose === 'light';
  const repeat = restart && !choice && !easy;
  const sec = easy ? 180 : repeat ? 240 : scheduledSec;
  const rest = easy ? 120 : 60;
  const modern = friday >= longFrom;
  const rounds = modern && !easy ? 8 : 4;
  const linked = mixed && !easy && !repeat;
  const assigned = typeof assignment?.name === 'string' ? assignment.name.trim().slice(0,100) : '';
  const videoId = fridayVideoId(assignment?.video);
  const videos = {...fridayVideos};
  if (videoId) videos.club = {id:videoId, label:'Video del tuo allenatore', channel:'Consegna della settimana'};
  const reason = difficult ? 'Nell’ultimo venerdì hai segnato uno sforzo di ' + previous.effort + '/10. Ti propongo il carico leggero.'
    : partial ? 'Nell’ultimo venerdì hai terminato ' + previous.completed + ' round su ' + previous.rounds + '. Ti propongo la versione leggera.'
    : repeat ? 'Manca un venerdì registrato la settimana scorsa. Riparti dalla durata di riferimento.' : '';
  const rotationCheck = ['differs','unclear'].includes(feedback?.rotation);
  const check = rotationCheck ? 'Nel replay precedente hai segnalato la rotazione del busto. Nel primo round confronta le linee di spalle e anche con il fotogramma segnalato.'
    : feedback?.verdict === 'disputed' ? 'Nel replay precedente hai contestato la lettura degli appoggi. Nel primo round verifica che anche e caviglie siano visibili e ferma un fotogramma per confrontarle.' : '';
  const reference = rotationCheck && feedback.repId && feedback.session && Number.isInteger(feedback.frame) && Number.isFinite(feedback.timeMs)
    ? {repId:feedback.repId, session:feedback.session, frame:feedback.frame, timeMs:feedback.timeMs, movement:'mat', label:'Rotazione del venerdì'} : null;
  const steps = [{ phase: 'prep', title: 'Riscaldamento', text: 'Marcia tranquillo per tre minuti. Aumenta il ritmo poco alla volta.', sec: 180, video: 'march' },
    { phase: 'prep', title: 'Preparazione laterale', text: 'Alterna marcia e piccoli tocchi laterali per tre minuti.', sec: 180, video: 'taps' }];
  if (modern) steps.push({ phase: 'prep', title: 'Spalle e anche', text: 'Cerchi delle braccia, rotazioni del busto e delle anche, poi guardia sciolta sul posto.', sec: 120, video: 'taps' });
  (modern ? longRounds.slice(0, rounds) : technicalRounds).forEach(([roundTitle, instruction, demo], i) => {
    const video = videoId ? 'club' : demo || (i === 1 || i === 2 ? 'stand' : 'turn');
    let text = modern && !assigned ? instruction : (assigned || videos[video].label) + '. ' + instruction;
    if (linked && i === 2) text = assigned
      ? assigned + '. Collega due elementi della consegna e torna alla posizione iniziale prima di ripartire.'
      : modern ? text : 'Collega la rotazione da seduto al ritorno al centro, poi alzati e ritrova l’equilibrio. Siediti prima di ripetere.';
    if (linked && i === 3 && (age === 5 || cycle === 2)) text += ' Alterna un passaggio lento e uno al tuo ritmo abituale.';
    if (i === 0 && check) text += rotationCheck ? ' Riapri il fotogramma di riferimento.' : ' Controlla l’inquadratura degli appoggi.';
    steps.push({phase:'work',round:i+1,title:'Round '+(i+1)+' · '+roundTitle,text,sec,video});
    if (i < rounds - 1) steps.push({ phase: 'rest', round: i + 1, text: 'Cammina piano e lascia tornare il respiro comodo.', sec: rest });
  });
  steps.push({ phase: 'cool', title: 'Defaticamento', text: 'Rallenta gradualmente la marcia e sciogli le caviglie con movimenti comodi.', sec: easy ? 360 : 300, video: 'cool' });
  const orderedVideos = [...steps.filter(s=>s.phase==='work'), ...steps.filter(s=>s.phase!=='work' && s.video)];
  const totalSec = steps.reduce((sum, step) => sum + step.sec, 0);
  return { friday, weekKey: fridayWeekKey(friday), week: age + 10, year, dose, title, rounds, sec, rest, totalSec, steps, reason, check,
    reference, assigned, effort: easy ? '2–3' : modern ? '5–6' : '4–5', change: check || reason,
    cues: ['Appoggia il telefono fermo davanti a te. Lascia visibili spalle, anche, ginocchia e caviglie per tutta l’ampiezza dei passi.',
      'Durante un round puoi fermare gli ultimi due secondi e rivedere rotazione del busto e appoggi fotogramma per fotogramma.'],
    videoGuides: videos, videos: [...new Set(orderedVideos.map(s=>s.video))].map(id => videos[id]),
    weekFocus: easy ? 'Movimento facile, round più brevi e recuperi camminati più lunghi.' : repeat ? openingWeeks[0][0] : title };
}

export function fridayTrainingDay(plan) {
  if (!plan) return null;
  return { day: 'Venerdì', type: 'mma', short: FRIDAY_TITLE, weeklyMma: true, fridayDate: plan.friday,
    duration: durationLabel(plan.totalSec), scheduledMinutes: Math.round(plan.totalSec / 60),
    detail: plan.weekFocus + ' · Sforzo ' + plan.effort + '/10. Round tecnici individuali con camera e replay.',
    coaching: [plan.reason, plan.check].filter(Boolean).join(' ') || 'Scegli la versione leggera se senti ancora la fatica di giovedì.',
    exercises: plan.steps.filter(s => s.phase !== 'rest').map(s => [s.title, durationLabel(s.sec), {
      cue: s.text + (s.phase === 'work' && s.round < plan.rounds ? ' Poi ' + durationLabel(plan.rest) + ' di recupero.' : ''), videos: [plan.videoGuides[s.video]],
    }]) };
}

// A frontal, two-dimensional observation, computed identically live and in a replay.
export function fridayFootReading(frame) {
  const points = [23, 24, 25, 26, 27, 28].map(id => frame?.points?.[CLIP_JOINTS.indexOf(id)]);
  const visible = p => p && p[2] >= 65 && p[0] > 0 && p[0] < 1000 && p[1] > 0 && p[1] < 1000;
  if (!points.every(visible)) return { clear: false, text: 'Lettura sospesa. Inquadra entrambe le anche, le ginocchia e le caviglie.' };
  const [lHip, rHip, , , lAnkle, rAnkle] = points;
  const width = Math.abs(lHip[0] - rHip[0]);
  if (width < 45 || Math.min(lAnkle[1] - lHip[1], rAnkle[1] - rHip[1]) < 100)
    return { clear: false, text: 'Lettura sospesa. Mettiti di fronte al telefono con le gambe interamente visibili.' };
  const ratio = Math.round(Math.abs(lAnkle[0] - rAnkle[0]) / width * 10) / 10;
  return { clear: true, ratio, text: 'Distanza tra le caviglie sullo schermo ≈ ' + ratio.toLocaleString('it-IT') + ' × la larghezza delle anche.' };
}
