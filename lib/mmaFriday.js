import { dateOfWeekday } from '../src/utils/trainingLog.js';
import { CLIP_JOINTS } from './mmaClips.js';
import { durationLabel } from './weeklyConditioning.js';

export const FRIDAY_ID = 'mma-friday';
export const FRIDAY_TITLE = 'MMA del venerdì';
const firstFriday = '2026-12-04';
const endDate = '2031-12-04';

// Each chapter demonstrates the movement named in the Italian guide.
const bhf = (label, start, end) => ({ id: 'LyR0l_GEgZI', channel: 'British Heart Foundation', label, start, end });
export const fridayVideos = {
  march: bhf('Marcia sul posto', 77, 101),
  taps: bhf('Tocchi laterali', 101, 134),
  vstep: bhf('Passi a V', 162, 197),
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

const cues = {
  march: 'Marcia sul posto con un ritmo che ti permette di parlare. Lascia muovere liberamente le braccia.',
  taps: 'Tocca di lato col piede, torna al centro e cambia lato. Lascia spazio per entrambi i piedi nell’immagine.',
  vstep: 'Fai due passi avanti in diagonale e due indietro al centro. Alterna il piede che parte e resta rivolto alla camera.',
};
const easyPatterns = ['march', 'taps', 'march', 'taps'];
const mixedPatterns = ['march', 'taps', 'vstep', 'taps'];
const openingWeeks = [
  ['Il tuo riferimento', 240, false], ['Scarico dopo il calcio', 180, false],
  ['Aggiungi i passi a V', 240, true], ['Allunga gli intervalli', 270, true],
  ['Ritrova il ritmo dopo la pausa', 270, true], ['Continuità nei quattro round', 300, true],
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
  return reps.flatMap(rep => rep.notes || (rep.feedback ? [rep.feedback] : []))
    .filter(note => note.joint === 'Appoggi' && ['confirmed', 'disputed'].includes(note.verdict))
    .sort((a, b) => b.updatedAt - a.updatedAt)[0] || null;
}

export function fridayPlan(friday, { records = [], choice, feedback } = {}) {
  if (!friday || friday < firstFriday || friday >= endDate) return null;
  const age = Math.round((Date.parse(friday) - Date.parse(firstFriday)) / 604800000);
  const year = Number(friday.slice(0, 4)) - 2026 + (friday.slice(5) >= '12-04' ? 1 : 0);
  const cycle = (age - openingWeeks.length) % 4;
  const [title, scheduledSec, mixed] = openingWeeks[age] || [
    ['Riparti dalla cadenza di riferimento', 'Coordina i passi', 'Mantieni il ritmo', 'Scarico'][cycle],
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
  const rounds = 4;
  const moves = mixed && !easy && !repeat ? mixedPatterns : easyPatterns;
  const reason = difficult ? 'Nell’ultimo venerdì hai segnato uno sforzo di ' + previous.effort + '/10. Ti propongo il carico leggero.'
    : partial ? 'Nell’ultimo venerdì hai terminato ' + previous.completed + ' round su ' + previous.rounds + '. Ti propongo la versione leggera.'
    : repeat ? 'Manca un venerdì registrato la settimana scorsa. Riparti dalla durata di riferimento.' : '';
  const check = feedback?.verdict === 'disputed' ? 'Nel replay precedente hai contestato la lettura degli appoggi. Nel primo round verifica che anche e caviglie siano visibili e ferma un fotogramma per confrontarle.' : '';
  const steps = [{ phase: 'prep', title: 'Riscaldamento', text: 'Marcia tranquillo per tre minuti. Aumenta il ritmo poco alla volta.', sec: 180, video: 'march' },
    { phase: 'prep', title: 'Preparazione laterale', text: 'Alterna marcia e piccoli tocchi laterali per tre minuti.', sec: 180, video: 'taps' }];
  moves.forEach((move, i) => {
    let text = cues[move];
    if (i === 0 && check) text += ' Controlla l’inquadratura degli appoggi.';
    if (mixed && !easy && !repeat && i === 3 && (age === 4 || age === 5 || cycle === 2)) text += ' Ogni quattro tocchi, fai una breve pausa su entrambi i piedi e ritrova il ritmo.';
    steps.push({ phase: 'work', round: i + 1, title: 'Round ' + (i + 1) + ' · ' + fridayVideos[move].label, text, sec, video: move });
    if (i < rounds - 1) steps.push({ phase: 'rest', round: i + 1, text: 'Cammina piano e lascia tornare il respiro comodo.', sec: rest });
  });
  steps.push({ phase: 'cool', title: 'Defaticamento', text: 'Rallenta gradualmente la marcia e sciogli le caviglie con movimenti comodi.', sec: easy ? 360 : 300, video: 'cool' });
  const totalSec = steps.reduce((sum, step) => sum + step.sec, 0);
  return { friday, weekKey: fridayWeekKey(friday), week: age + 10, year, dose, title, rounds, sec, rest, totalSec, steps, reason, check,
    effort: easy ? '2–3' : '4–5', change: check || reason,
    cues: ['Appoggia il telefono fermo davanti a te. Lascia visibili anche, ginocchia e caviglie per tutta l’ampiezza dei passi.',
      'Durante un round puoi fermare gli ultimi due secondi e rivedere gli appoggi fotogramma per fotogramma.'],
    videos: [...new Set(steps.filter(s => s.video).map(s => s.video))].map(id => fridayVideos[id]),
    weekFocus: easy ? 'Movimento facile, round più brevi e recuperi camminati più lunghi.' : repeat ? openingWeeks[0][0] : title };
}

export function fridayTrainingDay(plan) {
  if (!plan) return null;
  return { day: 'Venerdì', type: 'mma', short: FRIDAY_TITLE, weeklyMma: true, fridayDate: plan.friday,
    duration: durationLabel(plan.totalSec), scheduledMinutes: Math.round(plan.totalSec / 60),
    detail: plan.weekFocus + ' · Sforzo ' + plan.effort + '/10. Seduta di preparazione atletica con camera e replay.',
    coaching: [plan.reason, plan.check].filter(Boolean).join(' ') || 'Dopo il calcio del giovedì scegli la versione leggera se ti senti ancora affaticato.',
    exercises: plan.steps.filter(s => s.phase !== 'rest').map(s => [s.title, durationLabel(s.sec), {
      cue: s.text + (s.phase === 'work' && s.round < plan.rounds ? ' Poi ' + durationLabel(plan.rest) + ' di recupero.' : ''), videos: [fridayVideos[s.video]],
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
