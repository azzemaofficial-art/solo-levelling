// Gusti nel menu: 👍 / 👎 su ogni piatto non fisso.
// 👎 = il piatto esce da tutte le settimane del piano; al suo posto entra un piatto dello stesso
// gruppo (colazione, pranzo, spuntino, cena…) con calorie e proteine simili, scelto in modo che
// la dieta resti dieta: ogni giorno entro ±150 kcal, proteine minime, fibre ≥ 25 g, frutta e
// verdura ≥ 400 g; ogni settimana pesce ≥ 3 con il salmone, carne rossa ≤ 3, affettati ≤ 2,
// legumi in almeno 3 giorni, patate dolci ≤ 1, pollo al forno ≤ 1, almeno 3 colazioni dolci.
// 👍 = il piatto non viene mai tolto ed è il primo candidato quando serve un sostituto.
// Il piano personale conserva i voti sul telefono. I lettori del menu di famiglia usano le scelte condivise.
import { dayTargets, swapGroup, swapPools } from '../data/cutPlan.js';
import { mealRecipes } from '../data/mealRecipes.js';
import { menu16Dishes, menu16Weeks } from '../data/menu16.js';
import { massaDishes } from '../data/menuMassa.js';

// proteine minime del giorno (come i test del piano): 140 col McDonald’s, 135 la domenica
export const MIN_PROTEIN = [150, 150, 140, 150, 150, 150, 135];

// ⭐ 'super' = un 👍 più forte: mai tolto e davanti a tutti i 👍 quando serve un sostituto
export const isLiked = (v) => v === 'up' || v === 'super';
const likeRank = (v) => (v === 'super' ? 2 : v === 'up' ? 1 : 0);

const recipe = (meal) => mealRecipes[meal] || {};
const has = (meal, tag) => Boolean(recipe(meal).tags?.includes(tag));
const salmon = (meal) => /salmone/i.test(meal);
const sum = (slots, key) => slots.reduce((a, s) => a + (recipe(s.meal)[key] || 0), 0);

export function dayOk(slots, day) {
  return Math.abs(sum(slots, 'kcal') - dayTargets[day]) <= 150 && sum(slots, 'protein') >= MIN_PROTEIN[day]
    && sum(slots, 'fiber') >= 25 && sum(slots, 'fv') >= 400;
}

// Di quanto la settimana esce dalle regole (0 = tutto a posto): kcal oltre ±150, grammi di
// proteine, fibre e frutta/verdura mancanti, e ogni regola settimanale non rispettata.
export function weekBadness(week) {
  let bad = 0;
  week.forEach((d, day) => {
    bad += Math.max(0, Math.abs(sum(d.slots, 'kcal') - dayTargets[day]) - 150) / 50 + Math.max(0, MIN_PROTEIN[day] - sum(d.slots, 'protein')) / 5
      + Math.max(0, 25 - sum(d.slots, 'fiber')) / 3 + Math.max(0, 400 - sum(d.slots, 'fv')) / 50;
  });
  const meals = week.flatMap((d) => d.slots.map((s) => s.meal));
  const count = (tag) => meals.filter((m) => has(m, tag)).length;
  const legumeDays = week.filter((d) => d.slots.some((s) => has(s.meal, 'legumi'))).length;
  const sweetBreakfasts = week.slice(0, 5).filter((d) => has(d.slots[0].meal, 'dolce')).length;
  bad += Math.max(0, 3 - count('pesce')) + (meals.some(salmon) ? 0 : 1) + Math.max(0, count('carne rossa') - 3) + Math.max(0, count('affettati') - 2)
    + Math.max(0, 3 - legumeDays) + Math.max(0, count('patate dolci') - 1) + Math.max(0, count('pollo al forno') - 1) + Math.max(0, 3 - sweetBreakfasts);
  return bad;
}
export const weekOk = (week) => week.every((d, day) => dayOk(d.slots, day)) && weekBadness(week) === 0;
const problems = weekBadness;

// quanto un candidato si allontana dal piatto tolto (più basso = più simile; i 👍 passano davanti)
function distance(orig, cand, prefs, usedInWeek) {
  const a = recipe(orig), b = recipe(cand.meal);
  let d = Math.abs(a.kcal - b.kcal) / 40 + Math.abs(a.protein - b.protein) / 4 + Math.abs((a.fiber || 0) - (b.fiber || 0)) / 3;
  if (has(orig, 'pesce') && !has(cand.meal, 'pesce')) d += 4;
  if (salmon(orig) && !salmon(cand.meal)) d += 2;
  if (has(orig, 'legumi') !== has(cand.meal, 'legumi')) d += 1.5;
  if (has(orig, 'dolce') !== has(cand.meal, 'dolce')) d += 2;
  if (has(orig, 'fit porn') && !has(cand.meal, 'fit porn')) d += 1;
  if (usedInWeek.has(cand.id)) d += 3;
  if (prefs[cand.id] === 'up') d -= 3;
  if (prefs[cand.id] === 'super') d -= 6;
  return d;
}

// tutte le mosse possibili su un posto: i piatti del suo gruppo, tranne i 👎 e quelli già nel giorno
function moves(week, day, i, prefs) {
  const s = week[day].slots[i], group = swapGroup(day, i);
  if (!group) return [];
  const orig = s.swappedFrom || s.meal;
  const usedInWeek = new Set(week.flatMap((x) => x.slots.map((y) => y.id)));
  const inDay = new Set(week[day].slots.map((y) => y.id));
  return (swapPools[group] || [])
    .filter((c) => prefs[c.id] !== 'down' && !inDay.has(c.id))
    .map((c) => ({ day, i, c, dist: distance(orig, c, prefs, usedInWeek) }));
}
function apply(week, { day, i, c }, reason) {
  return week.map((d, k) => {
    if (k !== day) return d;
    const slots = d.slots.slice(), s = slots[i];
    slots[i] = { ...s, id: c.id, meal: c.meal, image: c.image, swappedFrom: s.swappedFrom || s.meal, swapReason: s.swapReason || reason };
    return { ...d, slots };
  });
}

// Piano con le preferenze applicate. Ogni posto cambiato porta swappedFrom (il piatto tolto) e
// swapReason: 'gusto' (era un 👎) o 'equilibrio' (cambiato per tenere a posto la dieta).
export function applyMealPrefs(weeks, prefs = {}) {
  if (!Object.values(prefs).includes('down')) return weeks;
  return weeks.map((baseWeek) => {
    let week = baseWeek;
    // 1) ogni 👎 prende il sostituto più simile che lascia giorno e settimana a posto
    baseWeek.forEach((d, day) => d.slots.forEach((s, i) => {
      if (prefs[s.id] !== 'down' || !swapGroup(day, i)) return;
      const ranked = moves(week, day, i, prefs).sort((x, y) => x.dist - y.dist || (x.c.id < y.c.id ? -1 : 1));
      const pick = ranked.find((m) => problems(apply(week, m)) === 0) || ranked.find((m) => dayOk(apply(week, m)[day].slots, day)) || ranked[0];
      if (pick) week = apply(week, pick, 'gusto');
    }));
    // 2) se qualcosa non torna (es. senza il bagel manca il salmone), si cambia un altro piatto
    // della settimana, mai uno col 👍: la mossa che toglie più problemi, a parità la più simile
    for (let round = 0; round < 6 && problems(week) > 0; round += 1) {
      const now = problems(week);
      let best = null;
      week.forEach((d, day) => d.slots.forEach((s, i) => {
        if (isLiked(prefs[s.id])) return;
        for (const m of moves(week, day, i, prefs)) {
          if (m.c.id === s.id) continue;
          const p = problems(apply(week, m));
          if (p < now - 1e-9 && (!best || p < best.p - 1e-9 || (Math.abs(p - best.p) < 1e-9 && m.dist + (s.swappedFrom ? 0 : 2) < best.cost))) best = { m, p, cost: m.dist + (s.swappedFrom ? 0 : 2) };
        }
      }));
      if (!best) break;
      week = apply(week, best.m, 'equilibrio');
    }
    return week;
  });
}

// 👍 / 👎: premere di nuovo lo stesso pollice toglie la preferenza
export function togglePref(prefs = {}, id, value) {
  const next = { ...prefs };
  if (next[id] === value) delete next[id]; else next[id] = value;
  return next;
}

// ── Settimane 7–16 (src/data/menu16.js, generato da scripts/menu/sedici/genera.py) ──
// Ogni piatto ha una famiglia (pesce col pesce, legumi coi legumi, carne rossa con carne rossa) e dosi
// già adattate alla fase: cambiarlo lascia vere da sole le regole della settimana, senza ricalcoli.
// shortcut: i piatti massa viaggiano anche per Emanuele (+355 KB non compressi), da separare se la pagina pesa troppo
const ALL_DISHES = [...menu16Dishes, ...massaDishes];
const BY_MEAL = Object.fromEntries(ALL_DISHES.map((d) => [d.meal, d]));
const dishOf = (id, phase) => ALL_DISHES.find((d) => d.id === id && d.phase === phase);
export const recipeFor = (meal) => BY_MEAL[meal] || mealRecipes[meal] || null;
export const pickKey = (week, day, label) => `${week}-${day}-${label}`;

// le alternative si confrontano sempre col piatto del piano: la lista non cambia dopo una scelta
export function alternativesFor(slot, prefs = {}) {
  if (!slot.family) return [];
  const ref = dishOf(slot.plannedId || slot.id, slot.phase);
  return ALL_DISHES
    .filter((d) => d.family === slot.family && d.phase === slot.phase && d.id !== ref.id && prefs[d.id] !== 'down'
      && Math.abs(d.kcal - ref.kcal) <= 60 && d.protein >= ref.protein - 8)
    .sort((a, b) => likeRank(prefs[b.id]) - likeRank(prefs[a.id]) || b.protein - a.protein);
}

// Settimane 7–16 con le scelte (saved.mealPicks) e i 👎 applicati.
export function applyMenu16(prefs = {}, picks = {}, weeks = menu16Weeks, firstWeek = 6) {
  return weeks.map((week, w) => {
    const used = new Set(week.flatMap((d) => d.slots.map((s) => s.id)));
    return week.map((d, day) => ({
      ...d,
      slots: d.slots.map((s) => {
        if (!s.family) return s;
        const picked = picks[pickKey(w + firstWeek, day, s.label)];
        const chosen = picked && prefs[picked] !== 'down' ? dishOf(picked, s.phase) : null;
        if (!chosen && prefs[s.id] !== 'down') return s;
        const alt = chosen || alternativesFor(s, prefs).find((a) => !used.has(a.id));
        if (!alt) return s;
        used.add(alt.id);
        return { ...s, id: alt.id, plannedId: s.id, meal: alt.meal, image: alt.image, swappedFrom: s.meal, swapReason: chosen ? 'scelta' : 'gusto' };
      }),
    }));
  });
}

// La settimana 1 di Alessandro corrisponde alla 7 di Emanuele. Dosi e pasti
// aggiuntivi vengono dal piano massa, la scelta della ricetta dal menu di Emanuele.
export function familyMassMenu(massWeeks, prefs, picks, personalPrefs = {}, personalPicks = {}) {
  const source = applyMenu16(prefs, picks);
  const personal = applyMenu16(personalPrefs, personalPicks, massWeeks, 0);
  return massWeeks.map((week, w) => week.map((day, d) => ({
    ...day,
    slots: day.slots.map((slot, i) => {
      if (slot.family === 'extra') return personal[w][d].slots[i];
      if (!slot.family) return slot;
      const selected = source[w][d].slots.find(s => s.plannedId === slot.id &&
        s.label.split(' · ')[0] === slot.label.split(' · ')[0]);
      if (!selected) return slot;
      const dish = dishOf(selected.id, slot.phase);
      if (!dish) return slot;
      return { ...slot, id: dish.id, meal: dish.meal, image: dish.image,
        plannedId: slot.id, swappedFrom: slot.meal, swapReason: selected.swapReason };
    }),
  })));
}

const dishesOf = (week) => week.flatMap((d) => d.slots.map((s) => BY_MEAL[s.meal]).filter((x) => x?.dose));

// shortcut: somma per nome esatto, sinonimi come «cipolla» e «cipolla rossa» restano separati; basta per fare la spesa
export function weekShopping(week, people = 1) {
  const total = new Map();
  dishesOf(week).forEach((d) => d.dose.forEach(([name, g]) => {
    const key = name.toLowerCase();
    total.set(key, (total.get(key) || 0) + g * people);
  }));
  return [...total].sort((a, b) => b[1] - a[1]);
}

export const weekPrep = (week) => [...new Map(dishesOf(week).filter((d) => d.prepMin > 0).map((d) => [d.id, d])).values()];
