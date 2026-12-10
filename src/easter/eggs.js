// I 50 easter egg: elenco, regole di scoperta e salvataggio. Niente React qui, così si prova con node --test.
import { writeLocal } from '../utils/progressRecovery.js';

export const STORAGE_KEY = 'shadow_monarch_easter_eggs_v1'; // questo prefisso la fa entrare nella copia sul cloud
export const EGG_EVENT = 'solo-egg';             // fireEgg(id) lo lancia, <EasterEggs/> lo ascolta
export const EGG_FOUND_EVENT = 'solo-egg-found'; // la pagina Segreti si aggiorna
export const EGG_SEQ_EVENT = 'solo-egg-seq';     // le frecce disegnate sulla pietra
export const COOLDOWN_MS = 10000;
export const DOOMSDAY = new Date(2026, 11, 18);

const ORO = '#F5B83D', SMERALDO = '#2EC4A0', VIOLA = '#9B7BFF', CORALLO = '#FF7A6B', AZZURRO = '#4DA8FF', ROSA = '#FF8FC7', MENTA = '#7BE0AD', DOOM = '#2EE86B';

export const BGS = ['notte', 'tramonto', 'fuoco', 'carta', 'viola', 'rosa', 'sangue', 'cielo', 'seppia', 'doom'];
// Pezzi di scena disegnati in eggs.css (.egg-l-nome): il numero dice quanti pezzetti ripetuti servono.
export const LAYERS = { raggi: 0, velocita: 0, puntini: 0, aura: 3, onda: 0, lampi: 3, flash: 0, petali: 14, pioggia: 22, citta: 0, luna: 0, ombra: 0, occhio: 0, cuore: 0, stelle: 12, anelli: 3, portale: 0, scudo: 0, martello: 0, ragnatela: 0, nucleo: 0, polvere: 18, artigli: 3, taglio: 0, mantello: 0, maschera: 0, rune: 4, trono: 0, castello: 0, folla: 7, pianeti: 2, barre: 0, vs: 0, rabbia: 0, crepe: 0, pannelli: 3, titoli: 6, vapore: 4, corona: 0, spirale: 0, cerchio: 8, timbro: 0 };

const egg = (id, theme, title, hint, how, trigger, bg, layers, sfx, tint, extra) => ({ id, theme, title, hint, how, trigger, scene: { bg, layers: layers.split(' '), sfx, tint, ...extra } });
const word = (w) => ({ word: w }), scrivi = (w) => `Scrivi «${w}» in un campo di testo (c'è anche in Segreti) e aspetta un attimo.`;

export const EGGS = [
  // ── Anime e manga ──
  egg('zaap', 'anime', 'IL PRIMO SEGRETO', 'Il titolo non è solo da leggere: bussa sette volte.', 'Tocca 7 volte di fila il titolo e fermati.', { tap: 'logo', times: 7 }, 'notte', 'raggi lampi flash', 'ZAAP!', AZZURRO, { art: 'esulta' }),
  egg('aura', 'anime', 'AURA AL MASSIMO', "L'eroe si carica se lo incoraggi con cinque colpetti.", "Tocca 5 volte l'eroe.", { tap: 'eroe', times: 5 }, 'fuoco', 'raggi aura', 'GOOOO!', ORO, { art: 'guardia' }),
  egg('onda', 'anime', 'ONDA DEL DRAGO AZZURRO', "Un urlo lungo, con almeno quattro A, lancia l'onda.", scrivi('haaaa'), word('haaaa'), 'notte', 'velocita onda flash', 'HAAAA!', AZZURRO),
  egg('cattivo', 'anime', 'IL CATTIVO SI RIVELA', 'Tredici è il numero sfortunato del titolo.', 'Tocca 13 volte il titolo.', { tap: 'logo', times: 13 }, 'sangue', 'lampi ombra flash', 'GOGOGO…', CORALLO),
  egg('ciliegi', 'anime', 'CILIEGI AL TRAMONTO', 'Il nome giapponese del fiore di ciliegio.', scrivi('sakura'), word('sakura'), 'tramonto', 'luna petali', 'HIRA HIRA', ROSA, { tint2: ORO }),
  egg('pioggia', 'anime', 'PIOGGIA SULLA CITTÀ', 'Dopo mezzanotte la città piange: tre colpi al titolo.', 'Tocca 3 volte il titolo tra le 0:00 e le 4:59.', { tap: 'logo', times: 3, when: 'notte' }, 'notte', 'luna citta pioggia', 'ZAAA…', AZZURRO, { tint2: '#dfe9ff' }),
  egg('gia', 'anime', 'TU SEI GIÀ…', 'La domanda stupita più famosa degli anime, in quattro lettere.', scrivi('nani'), word('nani'), 'carta', 'puntini velocita', 'NANI?!', CORALLO, { line: '…più forte di ieri.' }),
  egg('velocita', 'anime', 'LINEE DI VELOCITÀ', 'Sulla pietra dei gesti: tre volte verso destra, veloce.', 'Sulla pietra dei gesti: → → →', { code: 'RRR' }, 'carta', 'puntini velocita', 'SHUUUN!', SMERALDO, { art: 'schiva' }),
  egg('boom', 'anime', 'COLPO DA COPERTINA', 'Dieci pugni al pugno.', 'Tocca 10 volte il pugno.', { tap: 'pugno', times: 10 }, 'fuoco', 'raggi puntini flash', 'BOOM!', ORO, { art: 'pugno' }),
  egg('doki', 'anime', 'BATTICUORE', "Tieni il dito sull'eroe finché senti il cuore.", "Tieni premuto l'eroe per più di un secondo.", { hold: 'eroe' }, 'rosa', 'puntini cuore', 'DOKI DOKI', CORALLO),
  egg('puntini', 'anime', 'SFONDO DA SHOJO', 'La parola giapponese per «carino».', scrivi('kawaii'), word('kawaii'), 'rosa', 'puntini stelle', 'KIRA KIRA', ORO, { art: 'medita' }),
  egg('henshin', 'anime', 'CAMBIO DI FORMA!', 'La parola che gli eroi gridano per cambiare costume.', scrivi('henshin'), word('henshin'), 'viola', 'spirale anelli stelle flash', 'HENSHIN!', ROSA, { art: 'esulta' }),
  egg('potenza', 'anime', 'POTENZA FUORI SCALA', 'Il fulmine del livello regge nove colpi, poi il rilevatore esplode.', 'Tocca 9 volte il livello (⚡).', { tap: 'livello', times: 9 }, 'notte', 'raggi anelli aura', 'OLTRE!', ORO, { line: 'Il rilevatore è esploso.' }),
  egg('taglio', 'anime', 'TAGLIO DELLA LUNA', 'Il nome della spada del samurai.', scrivi('katana'), word('katana'), 'notte', 'luna taglio flash', 'ZAN!', AZZURRO, { tint2: '#dfe9ff' }),
  egg('codice', 'anime', 'CODICE SEGRETO', 'Il codice più vecchio dei videogiochi, sulla pietra: su su giù giù…', 'Sulla pietra dei gesti: ↑ ↑ ↓ ↓ ← → ← →', { code: 'UUDDLRLR' }, 'notte', 'puntini stelle anelli', '+30 VITE', MENTA, { art: 'cassa' }),
  egg('itadakimasu', 'anime', 'BUON APPETITO, EROE', 'Quello che si dice in Giappone prima di mangiare.', scrivi('itadakimasu'), word('itadakimasu'), 'tramonto', 'stelle vapore', 'ITADAKIMASU!', ORO, { art: 'cibo' }),
  egg('sensei', 'anime', 'IL MAESTRO APPROVA', 'Chiama il maestro con il suo titolo giapponese.', scrivi('sensei'), word('sensei'), 'carta', 'raggi timbro', 'APPROVATO', SMERALDO),
  egg('baka', 'anime', 'NUVOLETTA DI RABBIA', "L'insulto affettuoso preferito degli anime.", scrivi('baka'), word('baka'), 'carta', 'puntini rabbia', 'BAKA!', CORALLO, { art: 'guardia' }),
  egg('sugoi', 'anime', 'OCCHI CHE BRILLANO', '«Fantastico!» in giapponese.', scrivi('sugoi'), word('sugoi'), 'cielo', 'raggi stelle', 'SUGOI!', ORO, { art: 'esulta' }),
  egg('rivale', 'anime', "IL RIVALE ALL'ORIZZONTE", "Insisti con l'eroe: al decimo colpetto arriva qualcuno.", "Tocca 10 volte l'eroe.", { tap: 'eroe', times: 10 }, 'tramonto', 'luna velocita ombra', '…TSK', CORALLO, { tint2: ORO }),
  egg('demone', 'anime', "L'ORA DEL DEMONE", 'Alle 3:33 il sigillo risponde a tre colpi.', 'Tocca 3 volte il sigillo alle 3:33 di notte.', { tap: 'sigillo', times: 3, when: '333' }, 'sangue', 'spirale occhio lampi', '3:33', VIOLA),
  egg('flashback', 'anime', 'FLASHBACK', 'Per tornare indietro nel tempo: tre volte verso sinistra.', 'Sulla pietra dei gesti: ← ← ←', { code: 'LLL' }, 'seppia', 'puntini petali barre', 'ANNI PRIMA…', ORO, { art: 'riposo' }),
  egg('versus', 'anime', 'IL TORNEO HA INIZIO', 'La parola latina che sta tra due sfidanti.', scrivi('versus'), word('versus'), 'notte', 'vs lampi flash', 'VS', ORO),
  egg('nakama', 'anime', 'IL POTERE DEGLI AMICI', '«Compagni» in giapponese: il potere più forte.', scrivi('nakama'), word('nakama'), 'cielo', 'raggi cerchio stelle', 'INSIEME!', ORO),
  egg('occhio', 'anime', "L'OCCHIO SI APRE", 'Tieni premuto il titolo: qualcosa ti guarda.', 'Tieni premuto il titolo per più di un secondo.', { hold: 'logo' }, 'viola', 'raggi occhio flash', 'KIIIN!', VIOLA),
  egg('terremoto', 'anime', 'LA TERRA TREMA', 'Scuoti il mondo. Cioè il telefono.', 'Scuoti forte il telefono (su iPhone prima tocca «Attiva la scossa» in Segreti).', { shake: true }, 'fuoco', 'raggi puntini crepe', 'GOGOGO', ORO, { shake: true }),
  egg('sette', 'anime', 'SETTE GIORNI DI FUOCO', 'La fiamma parla solo a chi non salta un giorno per una settimana.', 'Tocca la fiamma 🔥 con una serie di almeno 7 giorni.', { tap: 'serie', min: 7 }, 'fuoco', 'velocita pannelli', '7 GIORNI!', ORO),
  egg('record', 'anime', 'NUOVO RECORD!', 'Batti te stesso.', "Fai un nuovo record (il codice chiama fireEgg('record')).", { call: true }, 'notte', 'raggi anelli stelle', 'RECORD!', ORO, { art: 'scalata' }),
  egg('sigla', 'anime', "SIGLA D'APERTURA", 'Ogni episodio comincia con questa parola inglese.', scrivi('opening'), word('opening'), 'tramonto', 'velocita stelle barre', 'OPENING!', AZZURRO, { art: 'calcio' }),
  // ── Eroi dei fumetti ──
  egg('martello', 'eroi', 'IL MARTELLO CADE', 'Venti pugni e dal cielo cade qualcosa di pesante.', 'Tocca 20 volte il pugno.', { tap: 'pugno', times: 20 }, 'notte', 'lampi martello flash', 'KRAKOOM!', AZZURRO, { shake: true }),
  egg('scudo', 'eroi', 'LO SCUDO RIMBALZA', 'Sulla pietra: sinistra, destra, sinistra, destra. Rimbalza.', 'Sulla pietra dei gesti: ← → ← →', { code: 'LRLR' }, 'cielo', 'velocita scudo', 'CLANG!', ORO),
  egg('portale', 'eroi', 'IL PORTALE ARANCIO', 'Disegna un cerchio sulla pietra: su, destra, giù, sinistra.', 'Sulla pietra dei gesti: ↑ → ↓ ←', { code: 'URDL' }, 'notte', 'stelle portale', 'FWOOSH', ORO, { art: 'medita' }),
  egg('gigante', 'eroi', 'IL GIGANTE SI SVEGLIA', 'Tieni premuto il pugno… ma poi non farlo arrabbiare.', 'Tieni premuto il pugno per più di un secondo.', { hold: 'pugno' }, 'doom', 'crepe vapore', 'RAAAGH!', MENTA, { art: 'pugno', tone: 'verde', shake: true, line: 'Meglio non farlo arrabbiare.' }),
  egg('ragnatele', 'eroi', 'RAGNATELE TRA I PALAZZI', "Tre volte verso l'alto, come chi si lancia tra i palazzi.", 'Sulla pietra dei gesti: ↑ ↑ ↑', { code: 'UUU' }, 'notte', 'citta ragnatela', 'FWIP!', CORALLO),
  egg('nucleo', 'eroi', 'IL CUORE DI LUCE', 'Cinque colpi al fulmine del livello accendono un cuore di luce.', 'Tocca 5 volte il livello (⚡).', { tap: 'livello', times: 5 }, 'notte', 'raggi anelli nucleo', 'VMMM', AZZURRO),
  egg('schiocco', 'eroi', 'LO SCHIOCCO', 'Il rumore di due dita, in inglese.', scrivi('snap'), word('snap'), 'viola', 'polvere flash', 'SNAP!', ORO, { line: 'Metà delle scuse: sparite.' }),
  egg('artigli', 'eroi', 'TRE ARTIGLI', 'Tre dita insieme sulla pietra.', 'Tocca la pietra dei gesti con tre dita insieme.', { fingers: 3 }, 'sangue', 'artigli flash', 'SHINK!', ORO),
  // ── Doomsday ──
  egg('mantello', 'doom', 'IL MANTELLO VERDE', 'Quattro lettere. In inglese vuol dire «destino funesto».', scrivi('doom'), word('doom'), 'doom', 'lampi mantello', 'FWAAP', DOOM),
  egg('maschera', 'doom', 'LA MASCHERA SI ACCENDE', 'Tieni premuto il sigillo finché si accendono gli occhi.', 'Tieni premuto il sigillo per più di un secondo.', { hold: 'sigillo' }, 'doom', 'raggi maschera flash', 'KLANG', DOOM),
  egg('rune', 'doom', 'IL NOME IN RUNE', 'Sulla pietra: giù, giù, su, su. Il codice al contrario.', 'Sulla pietra dei gesti: ↓ ↓ ↑ ↑', { code: 'DDUU' }, 'doom', 'puntini anelli rune', 'D·O·O·M', DOOM),
  egg('tuoni', 'doom', 'TUONI VERDI', 'Il giorno del giudizio, in inglese, tutto attaccato.', scrivi('doomsday'), word('doomsday'), 'doom', 'castello lampi flash', 'KRA-KOOM', DOOM, { shake: true }),
  egg('trono', 'doom', 'IL TRONO VUOTO', 'Diciotto colpi al sigillo, come il giorno di dicembre.', 'Tocca 18 volte il sigillo.', { tap: 'sigillo', times: 18 }, 'doom', 'raggi trono', 'THOOM', DOOM),
  egg('ferralia', 'doom', 'FERRALIA, LA CAPITALE DI FERRO', 'La capitale di ferro: comincia con FERR e finisce come ITALIA.', scrivi('ferralia'), word('ferralia'), 'doom', 'luna stelle castello', 'FERRALIA', '#8A97A6', { tint2: DOOM }),
  egg('countdown', 'doom', 'CONTO ALLA ROVESCIA · 18.12.2026', 'Alle 18:18 il titolo conta i giorni: tre colpi.', 'Tocca 3 volte il titolo alle 18:18.', { tap: 'logo', times: 3, when: '1818' }, 'doom', 'anelli lampi', '{giorni}', DOOM),
  egg('kneel', 'doom', 'TUTTI SI INGINOCCHINO', '«Inginocchiati» in inglese, cinque lettere.', scrivi('kneel'), word('kneel'), 'doom', 'raggi trono folla', 'IN GINOCCHIO!', DOOM),
  egg('giorno', 'doom', 'IL GIORNO DEL DESTINO', 'Dal 18 dicembre 2026 il sigillo cambia: tre colpi.', 'Tocca 3 volte il sigillo dal 18/12/2026 in poi.', { tap: 'sigillo', times: 3, when: 'giorno' }, 'doom', 'raggi maschera lampi flash', 'È OGGI', DOOM),
  egg('guanto', 'doom', 'IL GUANTO DI FERRO', 'Cinque dita, cinque colpi al sigillo.', 'Tocca 5 volte il sigillo.', { tap: 'sigillo', times: 5 }, 'doom', 'anelli', 'KRRNCH', DOOM, { art: 'pugno', tone: 'metallo' }),
  egg('multiverso', 'doom', 'DUE MONDI SI SCONTRANO', 'Sulla pietra: su, giù, su, giù. Due mondi che si toccano.', 'Sulla pietra dei gesti: ↑ ↓ ↑ ↓', { code: 'UDUD' }, 'notte', 'stelle pianeti flash', 'KRASH!', DOOM, { shake: true }),
  egg('sovrano', 'doom', 'IL SOVRANO TI OSSERVA', 'Arriva a metà della collezione, poi tocca il contatore.', 'Con almeno 25 segreti scoperti, tocca il contatore «N/50».', { tap: 'contatore', min: 25 }, 'doom', 'raggi mantello corona', '25/50', DOOM),
  egg('finale', 'anime', 'EPISODIO FINALE', 'Trova gli altri 49, poi tocca il contatore.', 'Con 49 segreti scoperti, tocca il contatore «N/50».', { tap: 'contatore', min: 49 }, 'notte', 'stelle titoli barre', 'FINE?', ORO),
];

const WHEN = {
  notte: (d) => d.getHours() < 5,
  333: (d) => d.getHours() === 3 && d.getMinutes() === 33,
  1818: (d) => d.getHours() === 18 && d.getMinutes() === 18,
  giorno: (d) => d >= DOOMSDAY,
};
// A parità di condizioni vince l'uovo non ancora scoperto, così nessuno resta nascosto dietro un altro.
const pick = (list, found) => (list.find((e) => !found.includes(e.id)) || list[0])?.id || null;
const by = (test, found = []) => pick(EGGS.filter((e) => test(e.trigger)), found);

// Tocchi: si guarda quando l'utente si ferma; vale la soglia più alta raggiunta (12 tocchi = quella da 10).
export function matchTap(key, count, { n = 0, now = new Date(), found = [] } = {}) {
  const ok = EGGS.filter(({ trigger: t }) => t.tap === key && count >= (t.times || 1) && n >= (t.min || 0) && (!t.when || WHEN[t.when](now)));
  const top = Math.max(...ok.map((e) => e.trigger.times || 1));
  return pick(ok.filter((e) => (e.trigger.times || 1) === top), found);
}
export const matchHold = (key, { found } = {}) => by((t) => t.hold === key, found);
export const matchCode = (seq, { found } = {}) => by((t) => t.code === seq, found);
export const matchFingers = (n, { found } = {}) => by((t) => t.fingers === n, found);
export const matchShake = ({ found } = {}) => by((t) => t.shake, found);
// Parole: conta solo l'ultima parola scritta, intera («banani» non è «nani»).
export function matchWord(text, { found } = {}) {
  const last = String(text || '').toLowerCase().split(/[^a-zà-ú]+/).filter(Boolean).pop() || '';
  const w = /^ha{4,}$/.test(last) ? 'haaaa' : last;
  return by((t) => t.word === w, found);
}

export function daysToDoomsday(now = new Date()) {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.max(0, Math.round((DOOMSDAY - today) / 864e5));
}
// L'onomatopea del conto alla rovescia si calcola al momento.
export function sfxOf(e, now = new Date()) {
  if (e.scene.sfx !== '{giorni}') return e.scene.sfx;
  const n = daysToDoomsday(now);
  return n ? `-${n} ${n === 1 ? 'GIORNO' : 'GIORNI'}` : 'È ORA!';
}

const store = () => globalThis.localStorage;
export function readFound(storage = store()) {
  try {
    const list = JSON.parse(storage.getItem(STORAGE_KEY) || '[]');
    return [...new Set(list)].filter((id) => EGGS.some((e) => e.id === id));
  } catch { return []; }
}
export function markFound(id, storage = store()) {
  const found = readFound(storage);
  if (found.includes(id) || !EGGS.some((e) => e.id === id)) return { found, isNew: false };
  found.push(id);
  writeLocal(STORAGE_KEY, JSON.stringify(found), storage);
  return { found, isNew: true };
}

// Pausa minima tra due uova. «force» serve al pulsante Rivedi: l'ha chiesto l'utente.
export function createGate(cooldown = COOLDOWN_MS) {
  let last = -Infinity;
  return (now = Date.now(), force = false) => {
    if (!force && now - last < cooldown) return false;
    last = now;
    return true;
  };
}

// La sorpresa di fine allenamento o della cassa: una scena mai vista. Quelle legate a un orario o al 18/12 restano segrete.
export function surpriseEgg(found = readFound(), random = Math.random) {
  const free = EGGS.filter((e) => !e.trigger.when), fresh = free.filter((e) => !found.includes(e.id));
  const list = fresh.length ? fresh : free;
  return list[Math.floor(random() * list.length)].id;
}

// Da chiamare SOLO dentro un'azione dell'utente (un tocco, un record appena fatto), mai all'avvio.
export function fireEgg(id, replay = false) {
  if (typeof window === 'undefined' || !EGGS.some((e) => e.id === id)) return false;
  window.dispatchEvent(new CustomEvent(EGG_EVENT, { detail: { id, replay } }));
  return true;
}
