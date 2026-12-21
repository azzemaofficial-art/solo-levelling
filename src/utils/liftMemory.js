// Le vecchie schede conservano una stringa libera. Solo un peso riconoscibile
// può passare alla seduta successiva. Le altre annotazioni restano leggibili.
export function splitLift(text) {
  const value = String(text ?? '').trim();
  if (value.startsWith('Note · ')) return { kg: '', note: value.slice(7) };
  const match = value.match(/^(\d+(?:[.,]\d+)?)\s*(?:kg\s*(?:·\s*)?(.*))?$/i);
  return match ? { kg: match[1], note: match[2] || '' } : { kg: '', note: value };
}

export function formatLift(kg, note = '') {
  const weight = kg.trim().replace('.', ',');
  if (weight && !/^\d+(?:,\d+)?$/.test(weight)) return null;
  // Un numero scritto solo nelle note (es. ripetizioni) non è un peso.
  if (!weight && splitLift(note).kg) return 'Note · ' + note.trim();
  return [weight && weight + ' kg', note.trim()].filter(Boolean).join(' · ');
}

export const tracksLift = info => Boolean(info?.trackLoad || info?.block?.startsWith('Superserie'));

// La ricevuta del telefono e il riepilogo privato del server leggono la stessa
// copia. Il vecchio indice "lifts" può duplicare un carico già nello storico.
export function backupLiftCount(data) {
  let plan;
  try { plan = JSON.parse(data?.shadow_monarch_cut_plan_v1 || '{}'); }
  catch { return null; }
  const dated = new Set();
  let count = 0;
  for (const entries of Object.values(plan?.liftWeeks || {})) {
    for (const [key, value] of Object.entries(entries || {})) {
      dated.add(key.replace(/^[0-6]:/, ''));
      if (splitLift(value).kg) count++;
    }
  }
  for (const [name, value] of Object.entries(plan?.lifts || {})) {
    if (!dated.has(name) && splitLift(value).kg) count++;
  }
  return count;
}

// Nel piano massa lo stesso esercizio può tornare più volte nella settimana.
const exerciseKey = (name, day) => day == null ? name : day + ':' + name;
export const liftEntry = (saved, { week, day }, name) => saved.liftWeeks?.[week]?.[exerciseKey(name, day)];

function priorLift(saved, week, name, day) {
  for (let w = week; w >= 1; w--) {
    const entries = saved.liftWeeks?.[w];
    if (!entries) continue;
    if (day == null) {
      if (w < week && entries[name]) return { week: w, value: entries[name] };
    } else {
      for (let d = w === week ? day - 1 : 6; d >= 0; d--) {
        const value = entries[exerciseKey(name, d)];
        if (value) return { week: w, day: d, value };
      }
      // Prima del piano a quattro sedute i carichi non distinguevano il giorno.
      if (w < week && entries[name]) return { week:w, value:entries[name] };
    }
  }
  return null;
}

export function liftFor(saved, slot, name) {
  const { week, day, currentWeek } = slot;
  const entry = liftEntry(saved, slot, name);
  let prior = priorLift(saved, week, name, day);
  // Il vecchio campo senza data non deve far apparire un peso futuro nel passato.
  if (!prior && week >= currentWeek && saved.lifts?.[name] && saved.lifts[name] !== entry) {
    prior = { value: saved.lifts[name] };
  }
  const { kg, note } = splitLift(entry ?? prior?.value);
  return { kg, note: entry == null ? '' : note, prior, recorded: entry != null };
}

export function recordLift(saved, { week, day }, name, text) {
  const entries = saved.liftWeeks?.[week];
  const key = exerciseKey(name, day);
  if (entries?.[key] === text) return saved;
  return { ...saved, liftWeeks: { ...saved.liftWeeks, [week]: { ...entries, [key]: text } } };
}

// Sfogliare il programma non crea uno storico. Alla conferma della seduta
// fissiamo anche i pesi rimasti uguali, senza duplicare ripetizioni o note.
export function confirmLifts(saved, slot, exercises) {
  let next = saved;
  for (const [name, , info] of exercises || []) {
    if (!tracksLift(info)) continue;
    const { kg, recorded } = liftFor(next, slot, name);
    if (!recorded && kg) next = recordLift(next, slot, name, formatLift(kg));
  }
  return next;
}
