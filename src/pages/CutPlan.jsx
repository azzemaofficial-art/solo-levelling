import ProgressRecovery from '../components/ProgressRecovery';
import PrivateBackup from '../components/PrivateBackup';
import EggCollection from '../easter/EggCollection';
import { fireEgg, surpriseEgg } from '../easter/eggs';
import SaveStatus from '../components/SaveStatus';
import { updateCutSnapshot } from '../utils/cutSync.js';
import { writeLocal } from '../utils/progressRecovery';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowRight, BookOpen, Check, ChevronLeft, ChevronRight, PlayCircle, Plus, RotateCcw, Shuffle, Star, ThumbsDown, ThumbsUp, Utensils } from 'lucide-react';
import ProtocolIcon from '../components/ProtocolIcon';
import { dayNames, evidence, mealWeeks, nutritionRules, phases as mainPhases, recipes, swapGroup, swapPools, trainingDays as mainDays } from '../data/cutPlan';
import { massaDishes, massaWeeks } from '../data/menuMassa';
import { massaEvidence, massaPhaseOf, massaPhases, massaRules, massaTrainingDays, massaWeekIndex, MASSA_START } from '../data/massaPlan';
import { alternativesFor, applyMealPrefs, applyMenu16, familyMassMenu, pickKey, recipeFor, togglePref, weekPrep } from '../utils/mealPrefs';
import { shoppingList } from '../utils/shopping';
import { menu16Dishes, menu16Weeks } from '../data/menu16';
import LikedRecipeReview, { SuperBurst } from '../components/LikedRecipeReview';
import RecipeVoteAll from '../components/RecipeVoteAll';
import { queueDislike, useSharedDislikes } from '../utils/sharedDislikes';
import useFamilyMenu from '../hooks/useFamilyMenu';
import FamilyMenuControls from '../components/FamilyMenuControls';
import { familyOpened, landingKey } from '../utils/familyMenuLink';
import MealAlternatives from '../components/MealAlternatives';
import { unicaGuideId, videosFor } from '../data/exerciseVideos';
import { dayTargetFor, formatKg, useCutProfile } from '../utils/cutProfile';
import { CUT_PLAN_KEY, CUT_SYNC_EVENT, CUT_XP } from '../utils/cutSync';
import { dateOfWeekday, durationMinutes, kindForSession, logWorkout, unlogWorkout } from '../utils/trainingLog';
import TrainingLog, { useTrainingLog } from '../components/TrainingLog';
import { StrengthPanel, ThisWeekCard, WeeksHistory, YearStats } from '../components/WeeksPanel';
import { PLAN_START, PLAN_WEEKS, PERSONAL_WEEKS, isWinterWeek, trainingWeekIndex, planWeekIndex, weekMonday, weekRangeLabel } from '../utils/planWeeks';
import { cutTrainingForWeek, previousLift } from '../data/cutTrainingWeek';
import LiftField from '../components/LiftField';
import { confirmLifts, liftEntry, liftFor, recordLift, tracksLift } from '../utils/liftMemory';
import { weekPlan } from '../../lib/mmaFighterPath.js';
import { FRIDAY_TITLE, fridayDateFor } from '../../lib/mmaFriday.js';
import useWeeklyConditioning from '../hooks/useWeeklyConditioning';
import MmaAcademy from '../components/MmaAcademy';
import FuelTracker from '../components/FuelTracker';
import { fuelTargets, readFuelGoal, usesFixedMenu, usesMassPlan } from '../utils/fuelPlan';
import { summonChase } from '../components/DragonSky';
import CountUp from '../components/CountUp';
import WeightTrend from '../components/WeightTrend';
import { mealArt, sessionArt } from '../utils/comic';
import ComicProgress from '../components/ComicProgress';
import ComicHome, { ComicWin, slam } from '../components/ComicHome';
import ComicSession from '../components/ComicSession';
import { applyMotion } from '../utils/motion';
import '../styles/cut-plan.css';
import '../styles/comic.css';

const KEY = CUT_PLAN_KEY;
const EMPTY_CHOICES = {};
// piatti su cui si può mettere 👍 / 👎 (i pasti fissi no): src/utils/mealPrefs.js
const NEW_DISHES = [...menu16Dishes, ...massaDishes].filter((dish) => dish.family);
const SWAPPABLE = new Set([...Object.values(swapPools).flat().map((dish) => dish.id), ...NEW_DISHES.map((dish) => dish.id)]);
const DISH_TITLE = { ...Object.fromEntries(Object.values(swapPools).flat().map((dish) => [dish.id, recipeFor(dish.meal)?.title || dish.meal])), ...Object.fromEntries(NEW_DISHES.map((dish) => [dish.id, dish.title])) };
const DISH_IMAGE = Object.fromEntries([...Object.values(swapPools).flat(), ...NEW_DISHES].map((dish) => [dish.id, dish.image]));
// i piatti del piano di Emanuele (senza quelli solo del piano massa): la schermata «vota tutte»
const MY_DISHES = [...new Set([...Object.values(swapPools).flat(), ...menu16Dishes.filter((dish) => dish.family)].map((dish) => dish.id))];
const OLD_WEEKS = mealWeeks.length;
const TOTAL_WEEKS = OLD_WEEKS + menu16Weeks.length;

const doseLine = ([name, grams], people) => `${name} ${Math.round(grams * people)} g${/^uov/i.test(name) ? ` (≈ ${Math.max(1, Math.round((grams * people) / 50))} uova)` : ''}`;
const readSaved = () => {
  try {
    const data = JSON.parse(localStorage.getItem(KEY) || '{}');
    if (!data || typeof data !== 'object' || Array.isArray(data)) return {};
    return Array.isArray(data.progress) || data.progress == null ? data : {...data,progress:[]};
  } catch { return {}; }
};
const getMondayIndex = () => (new Date().getDay() + 6) % 7;
const getLocalDateKey = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
};
const round1 = (value) => Math.round(value * 10) / 10;
// Diagnostica effetti (draghi/animazioni) per capire da remoto perché un telefono non li mostra.
const clientInfo = () => {
  const read = (key) => { try { return localStorage.getItem(key) || 'auto'; } catch { return '?'; } };
  let reducedMotion = null;
  try { reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { /* vecchi browser */ }
  return { reducedMotion, fxMode: read('shadow_monarch_fx_mode'), dragons: read('shadow_monarch_dragons'), ua: String(navigator.userAgent || '').slice(0, 180) };
};
const isRestDay = (session) => session.duration === '—';
const toNumber = (value) => Number(String(value).replace(',', '.'));
const emptyProfileForm = (p) => ({
  sex: p?.sex || 'm', age: p?.age ?? '', heightCm: p?.heightCm ?? '',
  startWeightKg: p?.startWeightKg ?? '', targetWeightKg: p?.targetWeightKg ?? '', startWaistCm: p?.startWaistCm ?? '',
});

// XP per azione: ogni chiave si paga una volta sola (niente farming togliendo e rimettendo la spunta).
const XP = CUT_XP;

const videoSrc = (current) => `https://www.youtube-nocookie.com/embed/${current.id}?rel=0&modestbranding=1&playsinline=1${current.start ? `&start=${current.start}` : ''}${current.end ? `&end=${current.end}` : ''}`;

// Fuori dal componente: devono sopravvivere al cambio di pagina.
const removedVotes = new Set(); // voti tolti, da cancellare anche sul bot
let votesChecked = false;

export default function CutPlan({ view = 'today', mmaDay, onNavigate, systemLogs = [], level = 1, onGainXp, onFoodEvent, onFuelTargets }) {
  const [profile, saveProfile] = useCutProfile();
  // il menu fisso è il piano di Emanuele; chiunque altro (es. Alessandro) conta le calorie da sé
  const [chatId] = useState(() => { try { return localStorage.getItem('shadow_monarch_tg_chat_id'); } catch { return null; } });
  const personalPlan = usesFixedMenu(chatId);
  const massPlan = usesMassPlan(chatId);
  const fixedMenu = personalPlan || massPlan;
  const family = useFamilyMenu(chatId, fixedMenu);
  // il carattere del manga si scarica solo per lui
  useEffect(() => {
    if (!massPlan || document.getElementById('manga-font')) return;
    const link = Object.assign(document.createElement('link'), { id: 'manga-font', rel: 'stylesheet', href: 'https://fonts.googleapis.com/css2?family=Dela+Gothic+One&family=Zen+Kaku+Gothic+New:wght@500;700;900&display=swap' });
    document.head.appendChild(link);
  }, [massPlan]);
  // il fumetto è solo di Emanuele
  useEffect(() => {
    applyMotion();
    document.documentElement.classList.toggle('comic', personalPlan);
    if (!personalPlan || document.getElementById('comic-font')) return;
    document.head.appendChild(Object.assign(document.createElement('link'), { id: 'comic-font', rel: 'stylesheet', href: 'https://fonts.googleapis.com/css2?family=Bangers&display=swap' }));
  }, [personalPlan]);
  const [win, setWin] = useState(null);
  const [playing, setPlaying] = useState(false); // seduta guidata: si apre solo quando la tocca
  const phases = massPlan ? massaPhases : mainPhases;
  const personalMassMenu = massPlan && !family.reader;
  const oldWeeks = personalMassMenu ? 0 : OLD_WEEKS;
  const totalWeeks = personalMassMenu ? massaWeeks.length : TOTAL_WEEKS;
  // le dosi massa sono già sue: niente riproporzione sul metabolismo
  const dayTarget = (index, base) => (massPlan ? base : dayTargetFor(profile, index, base));
  const trainingLog = useTrainingLog();
  const [profileForm, setProfileForm] = useState(() => emptyProfileForm(profile));
  const [profileError, setProfileError] = useState('');
  const [profileSaved, setProfileSaved] = useState(false);
  const [saved, setSaved] = useState(readSaved);
  const [beforeFailedSave, setBeforeFailedSave] = useState(null);
  const previousSaved = useRef(saved);
  // Pasti si apre sempre sulla settimana in corso, non sull'ultima guardata
  const [selectedWeek, setWeek] = useState(() => massPlan && !family.reader ? massaWeekIndex() : planWeekIndex());
  const week = Math.min(totalWeeks - 1, selectedWeek);
  // spunte della spesa: valgono per quella settimana, la lista nuova riparte pulita
  const [shop, setShop] = useState(() => { try { return JSON.parse(localStorage.getItem('shadow_monarch_shop')) || {}; } catch { return {}; } });
  const ticked = shop.week === week && Array.isArray(shop.names) ? shop.names : [];
  const toggleShop = (name) => { const next = { week, names: ticked.includes(name) ? ticked.filter((n) => n !== name) : [...ticked, name] }; setShop(next); writeLocal('shadow_monarch_shop', JSON.stringify(next)); };
  // foto delle ricette nuove non ancora caricate: al loro posto un’icona
  // 👍 / 👎 sui piatti: salvati nel piano; un 👎 sostituisce quel piatto in tutte le settimane
  const localMenu = family.reader ? EMPTY_CHOICES : saved;
  const mealPrefs = family.data?.prefs || localMenu.mealPrefs || EMPTY_CHOICES;
  const mealPicks = family.data?.picks || localMenu.mealPicks || EMPTY_CHOICES;
  const shared = useSharedDislikes(fixedMenu || view === 'food');
  const [reviewIds, setReviewIds] = useState([]);
  const plannedWeeks = useMemo(() => {
    if (massPlan && !family.reader) return applyMenu16(mealPrefs, mealPicks, massaWeeks, 0);
    const later = massPlan ? familyMassMenu(massaWeeks, mealPrefs, mealPicks, saved.mealPrefs, saved.mealPicks) : applyMenu16(mealPrefs, mealPicks);
    return [...applyMealPrefs(mealWeeks, mealPrefs), ...later];
  }, [massPlan, family.reader, mealPrefs, mealPicks, saved.mealPrefs, saved.mealPicks]);
  const people = saved.people || 1;
  const [altSlot, setAltSlot] = useState(null);
  const setMealPick = (slot, id) => {
    if (family.reader) return;
    const key = pickKey(week, day, slot.label);
    family.change('s:' + key, id || '');
    setSaved((prev) => { const picks = { ...prev.mealPicks }; if (id) picks[key] = id; else delete picks[key]; return { ...prev, mealPicks: picks }; });
    setAltSlot(null);
  };
  const [superBurst, setSuperBurst] = useState(null); // { id, n }: l'ultimo super like, per l'animazione
  const setMealPref = (id, value) => {
    if (family.reader) return;
    const wasDown = mealPrefs[id] === 'down';
    const willBeDown = value === 'down' && !wasDown;
    if (wasDown !== willBeDown) queueDislike(id, willBeDown);
    if (value === 'super' && mealPrefs[id] !== 'super') setSuperBurst({ id, n: Date.now() });
    const prefs = togglePref(mealPrefs, id, value);
    removedVotes[prefs[id] ? 'delete' : 'add'](id);
    family.change('v:' + id, prefs[id] || '');
    setSaved((prev) => ({ ...prev, mealPrefs: prefs }));
  };
  const bursting = (id) => superBurst?.id === id && mealPrefs[id] === 'super';
  const [missingImages, setMissingImages] = useState({});
  const imageMissing = (src) => setMissingImages((prev) => (prev[src] ? prev : { ...prev, [src]: true }));
  const [previewWeek, setPreviewWeek] = useState(null);
  const [calendarDay, setCalendarDay] = useState(getLocalDateKey);
  useEffect(() => {
    let timer;
    function syncDay() {
      clearTimeout(timer);
      const now = new Date();
      setCalendarDay(getLocalDateKey());
      const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
      timer = setTimeout(syncDay, midnight - now + 50);
    }
    syncDay();
    window.addEventListener('pageshow', syncDay);
    document.addEventListener('visibilitychange', syncDay);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('pageshow', syncDay);
      document.removeEventListener('visibilitychange', syncDay);
    };
  }, []);
  const [progressTab, setProgressTab] = useState('settimane');
  const planStart = massPlan ? MASSA_START : PLAN_START;
  const [pickedDay, setDay] = useState(view === 'program' ? mmaDay ?? null : null); // la vignetta toccata nella Home
  useEffect(() => {
    if (view !== 'food' || !fixedMenu) return;
    function openWeek() {
      const key = landingKey(chatId);
      const landing = sessionStorage.getItem(key);
      if (!landing) return;
      sessionStorage.removeItem(key);
      const invite = JSON.parse(landing);
      if (invite.date === getLocalDateKey() && invite.week >= 1 && invite.week <= TOTAL_WEEKS && invite.day >= 1 && invite.day <= 7 &&
          Number.isInteger(invite.week) && Number.isInteger(invite.day)) {
        setWeek(invite.week - 1);
        setDay(invite.day - 1);
      } else {
        setWeek(planWeekIndex());
        setDay(null);
      }
    }
    openWeek();
    window.addEventListener(familyOpened, openWeek);
    return () => window.removeEventListener(familyOpened, openWeek);
  }, [chatId, fixedMenu, massPlan, view]);
  const day = pickedDay ?? getMondayIndex();
  const [light, setLight] = useState(false);
  const currentWeek = personalPlan ? trainingWeekIndex(new Date(calendarDay+'T12:00:00')) : planWeekIndex(new Date(), planStart);
  const trainingWeeks = personalPlan ? Math.max(PERSONAL_WEEKS, currentWeek+1) : PLAN_WEEKS;
  const trainingWeek = previewWeek ?? currentWeek;
  const showTrainingWeek = index => setPreviewWeek(index === currentWeek ? null : index);
  const shownWeek = view === 'program' ? trainingWeek : currentWeek;
  const winter = personalPlan && isWinterWeek(shownWeek + 1);
  const mmaWeek = !personalPlan && view === 'mma' ? planWeekIndex(new Date(), PLAN_START) : shownWeek;
  const fridayDate = personalPlan ? fridayDateFor(view === 'program' && previewWeek != null ? weekMonday(previewWeek) : new Date(calendarDay + 'T12:00:00')) : null;
  const weekly = useWeeklyConditioning(weekMonday(mmaWeek), mmaWeek >= 9 && (view === 'mma' || (!massPlan && ['today','program'].includes(view))), fridayDate);
  const trainingDays = useMemo(() => {
    if (massPlan) return massaTrainingDays;
    if (shownWeek < 9) return mainDays;
    const mma = weekPlan({}, weekMonday(shownWeek).getTime(), PLAN_START, weekly.dose, personalPlan);
    return cutTrainingForWeek(mainDays, mma, view === 'program' && light ? day : -1, personalPlan, weekly.friday);
  }, [massPlan, personalPlan, shownWeek, weekly.dose, weekly.friday, view, light, day]);
  const scheduledDay = trainingDays[day];
  // Recupero una tantum (10/12/2026): il reset del 4/12 ha cancellato lo storico e Emanuele dichiara
  // fatte tutte le sedute delle settimane 1–10. Ogni spunta si può togliere dal Programma.
  useEffect(() => {
    if (!personalPlan || massPlan || family.reader || saved.recoveredWeeks10 || currentWeek < 10) return undefined;
    // 20 s di attesa: su un telefono appena reinstallato passa prima la copia del cloud, che deve trovarlo vuoto.
    const timer = setTimeout(() => {
      // Premi già pagati letti adesso: in 20 s la copia del cloud può averli riportati, e si pagherebbero due volte.
      const done = {}, awarded = {}, paid = readSaved().xpAwarded || {}; let xp = 0;
      for (let w = 0; w < 10; w++) mainDays.forEach((session, i) => {
        if (session.type === 'recovery') return;
        const monday = weekMonday(w, planStart), friday = w >= 9 && i === 4 ? fridayDateFor(monday) : null;
        const key = friday ? 'mma-friday-' + friday : `${w}-${i}`;
        done[key] = true;
        logWorkout({ kind: friday ? 'mma' : kindForSession(session.type), title: friday ? FRIDAY_TITLE : session.short, date: friday || dateOfWeekday(i, monday), minutes: durationMinutes(session.duration) });
        if (!paid['session-' + key]) { awarded['session-' + key] = true; xp += XP.session; }
      });
      setSaved((prev) => ({ ...prev, completed: { ...prev.completed, ...done }, xpAwarded: { ...prev.xpAwarded, ...awarded }, recoveredWeeks10: true }));
      if (xp) onGainXp?.(xp, 'Settimane 1–10 recuperate');
    }, 20000);
    return () => clearTimeout(timer);
  }, [personalPlan, massPlan, family.reader, saved.recoveredWeeks10, currentWeek]);
  // Tutte le ricette a schermo intero, una volta sola: i voti erano spariti col reset (richiesta del 10/12/2026)
  // Si apre solo da «Vota tutte» (I TUOI GUSTI): aperta da sola a ogni avvio copriva il menu e bloccava l'app.
  const [voteAll, setVoteAll] = useState(false);
  const lightSelected = scheduledDay.fridayDate ? weekly.friday.dose === 'light' : scheduledDay.weeklyMma ? weekly.dose === 'light' : light;
  const shownExercises = scheduledDay.weeklyStrength || scheduledDay.weeklyMma || !light ? scheduledDay.exercises :
    scheduledDay.exercises?.filter(([, , info]) => info?.light);
  const [weight, setWeight] = useState('');
  const [waist, setWaist] = useState('');
  const [pushups, setPushups] = useState('');
  const [pullups, setPullups] = useState('');
  const [load, setLoad] = useState('');
  const [openedRecipe, setSelectedRecipe] = useState(null);
  let selectedRecipe = openedRecipe;
  if (family.reader && openedRecipe?.slotLabel) {
    const slot = family.data && plannedWeeks[week][day].slots.find(s => s.label === openedRecipe.slotLabel);
    const recipe = slot && recipeFor(slot.meal);
    selectedRecipe = recipe ? { ...recipe, id: slot.id, image: missingImages[slot.image] ? null : slot.image,
      tag: `${slot.label} • ${recipe.time}` } : null;
  }
  const [videoOpen, setVideoOpen] = useState(false);
  const [exerciseVideo, setExerciseVideo] = useState(null); // { name, index }
  useEffect(() => {
    if (!selectedRecipe) return undefined;
    const onKey = (event) => { if (event.key === 'Escape') setSelectedRecipe(null); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selectedRecipe]);
  const [videoId, setVideoId] = useState('1763945815001');
  function persistPlan() {
    const next = {...saved, ...(!family.reader && {week}), trainingWeek};
    const stored = readSaved();
    const updated = updateCutSnapshot(previousSaved.current, next, stored);
    const written = writeLocal(KEY, JSON.stringify(updated));
    setBeforeFailedSave(written ? null : stored);
    if (written) previousSaved.current = next;
  }
  useEffect(persistPlan, [saved, week, trainingWeek, family.reader]);
  // Promemoria Telegram serali (lib/cutReminders.js via remind): il server riceve solo
  // due date, e solo quando cambiano. Senza chat_id collegato non parte nulla.
  const lastWeighDate = [...(saved.progress || [])].reverse().find((entry) => entry.weight)?.date || null;
  const todaySlot = personalPlan && getMondayIndex() === 4 && fridayDateFor(new Date()) ? 'mma-friday-' + calendarDay : `${currentWeek}-${getMondayIndex()}`;
  const sessionDoneDate = saved.completed?.[todaySlot] ? calendarDay : null;
  const fuelGoal = readFuelGoal(profile);
  const fuel = fixedMenu ? null : fuelTargets({ sex: profile?.sex, age: profile?.age, heightCm: profile?.heightCm, weightKg: [...(saved.progress || [])].reverse().find((e) => e.weight)?.weight || profile?.currentWeightKg || profile?.startWeightKg, activity: profile?.activity, goal: fuelGoal });
  const targetFor = (index) => (fuel ? fuel.kcal : dayTarget(index, plannedWeeks[week][index].target));
  const kcalTargetsKey = family.reader && massPlan ? massaWeeks[massaWeekIndex()].map(d => d.target).join(',') :
    [0, 1, 2, 3, 4, 5, 6].map(targetFor).join(',');
  // Spunte arrivate da Telegram (utils/cutSync): rileggi lo stato salvato.
  useEffect(() => {
    const onSync = () => { const latest=readSaved(); previousSaved.current=latest; setSaved(latest); };
    const external = event => { if (event.key === KEY) onSync(); };
    window.addEventListener('storage', external);
    window.addEventListener(CUT_SYNC_EVENT, onSync);
    return () => { window.removeEventListener('storage',external); window.removeEventListener(CUT_SYNC_EVENT, onSync); };
  }, []);
  useEffect(() => {
    if (family.reader && personalPlan) return;
    let chatId = '';
    try { chatId = localStorage.getItem('shadow_monarch_tg_chat_id') || ''; } catch { /* storage bloccato */ }
    if (!/^\d+$/.test(chatId)) return undefined;
    const timer = setTimeout(() => {
      const removed = [...removedVotes];
      let key = '';
      try { key = localStorage.getItem('shadow_monarch_tg_key') || ''; } catch { /* storage bloccato */ }
      fetch('/api/telegram/remind', {
        method: 'POST', headers: { 'Content-Type': 'application/json', 'x-solo-key': key },
        body: JSON.stringify({ chat_id: chatId, plan: massPlan ? 'massa' : null, ...(!family.reader && { menu: { prefs: mealPrefs, removed, picks: mealPicks, people } }), creatineDate: saved.creatineDate || null, sessionDoneDate, lastWeighDate, kcalTargets: kcalTargetsKey.split(',').map(Number), client: clientInfo() }),
      }).then((res) => (res.ok ? res.json() : null)).then((data) => {
        if (!data) return;
        removed.forEach((id) => removedVotes.delete(id));
        // Telefono senza voti (app reinstallata): si riprendono quelli tenuti dal bot, solo all'apertura.
        const first = !votesChecked; votesChecked = true;
        if (!first || !Object.keys(data.likes || {}).length || family.reader || family.data) return;
        setSaved((prev) => (Object.keys(prev.mealPrefs || {}).length ? prev : { ...prev, mealPrefs: data.likes }));
      }).catch(() => { /* offline: si riallinea al prossimo cambio */ });
    }, 1500);
    return () => clearTimeout(timer);
  }, [saved.creatineDate, sessionDoneDate, lastWeighDate, kcalTargetsKey, family.reader, personalPlan, mealPrefs, mealPicks, people]);
  const today = getMondayIndex();
  const selectedMeal = plannedWeeks[week][day];
  const mealSlots = selectedMeal.slots.map((slot) => [slot.label, slot.meal]);
  const slotImage = (label) => { const src = selectedMeal.slots.find((slot) => slot.label === label)?.image; return src && !missingImages[src] ? src : null; };
  const planTotals = mealSlots.reduce((sum, [, meal]) => {
    const recipe = recipeFor(meal);
    return { kcal: sum.kcal + (recipe?.kcal || 0), protein: sum.protein + (recipe?.protein || 0), fiber: sum.fiber + (recipe?.fiber || 0) };
  }, { kcal: 0, protein: 0, fiber: 0 });
  // Keep the original label as the identifier for food swaps, pictures and family menus.
  const mealText = (text, weekIndex = week) => personalPlan && isWinterWeek(weekIndex+1)
    ? text.replace(/^Pre-calcio( · 20:45)?/i, 'Spuntino').replace(/^Dopo calcio( · 23:15)?/i, 'Spuntino serale').replace(/^Cena · 18:45$/, 'Cena')
    : text;
  const openMeal = (label, meal, id) => {
    const recipe = recipeFor(meal);
    if (!recipe) return;
    setSelectedRecipe({ ...recipe, title:mealText(recipe.title), id, slotLabel: label, image: slotImage(label), tag: `${mealText(label)} • ${recipe.time}` });
  };
  const extraRecipes = <div className="cut-recipes">{recipes.filter((recipe) => mealPrefs[recipe.id] !== 'down').map((recipe) => <button className="cut-recipe" key={recipe.title} onClick={() => setSelectedRecipe(recipe)}>{!recipe.image || missingImages[recipe.image] ? <i className="cut-recipe-icon" aria-hidden="true"><ProtocolIcon name="food" size={30} /></i> : <img src={recipe.image} alt="" loading="lazy" onError={() => imageMissing(recipe.image)} />}<span><small>{recipe.tag}</small><b>{recipe.title}</b></span><ArrowRight size={17} /></button>)}</div>;
  const peoplePicker = <div className="cut-people" role="group" aria-label="Persone a tavola"><span>PER QUANTE PERSONE</span>{[1, 2, 3, 4, 5].map((n) => <button type="button" key={n} className={people === n ? 'active' : ''} aria-pressed={people === n} onClick={() => setSaved((prev) => ({ ...prev, people: n }))}>{n}</button>)}</div>;
  // pollici: piccoli sulla scheda del pasto, grandi nella ricetta
  const thumbs = (id, big = false) => family.reader ? (mealPrefs[id] &&
    <small className="cut-fine">{({ up: '👍 Mi piace', super: '⭐ Super Like', down: '👎 Non mi piace' })[mealPrefs[id]]} · Emanuele</small>) : (
    <div className={big ? 'cut-thumbs cut-thumbs-big' : 'cut-thumbs'} role="group" aria-label="Ti piace questo piatto?">
      <button type="button" className={mealPrefs[id] === 'up' ? 'on up' : ''} aria-pressed={mealPrefs[id] === 'up'} aria-label="Mi piace" onClick={() => setMealPref(id, 'up')}><ThumbsUp size={big ? 17 : 15} />{big && ' Mi piace'}</button>
      <button type="button" className={`${mealPrefs[id] === 'super' ? 'on super' : ''} ${bursting(id) ? 'pop' : ''}`} aria-pressed={mealPrefs[id] === 'super'} aria-label="Super like: me lo mangio sempre volentieri" onClick={() => setMealPref(id, 'super')}><Star size={big ? 17 : 15} />{big && ' Super like'}{bursting(id) && <SuperBurst key={superBurst.n} />}</button>
      <button type="button" className={mealPrefs[id] === 'down' ? 'on down' : ''} aria-pressed={mealPrefs[id] === 'down'} aria-label="Non mi piace: sostituiscilo e condividi il dislike" onClick={() => setMealPref(id, 'down')}><ThumbsDown size={big ? 17 : 15} />{big && ' Non mi piace'}</button>
      {shared.counts[id] > 0 && <small>👎 {shared.counts[id]} condivisi</small>}
    </div>
  );
  const superIds = Object.keys(mealPrefs).filter((id) => mealPrefs[id] === 'super' && SWAPPABLE.has(id));
  const likedIds = Object.keys(mealPrefs).filter((id) => mealPrefs[id] === 'up' && SWAPPABLE.has(id));
  const dislikedIds = Object.keys(mealPrefs).filter((id) => mealPrefs[id] === 'down' && SWAPPABLE.has(id));
  const sharedDishes = Object.keys(shared.counts).filter(id => SWAPPABLE.has(id) && shared.counts[id] > 0);
  const todayTraining = trainingDays[today];
  const currentPhase = winter ? { name: 'Forza e MMA', detail:'Quattro giorni di forza con cardio, due di tecnica e domenica di riposo.' } : massPlan ? massaPhaseOf(shownWeek) : phases[shownWeek < 7 ? 0 : shownWeek < 10 ? 1 : shownWeek === 10 ? 2 : shownWeek < 13 ? 3 : 4];
  const completed = saved.completed || {};
  const sessionKey = scheduledDay.fridayDate ? 'mma-friday-' + scheduledDay.fridayDate : `${trainingWeek}-${day}`;
  const liftSlot = { week: shownWeek + 1, currentWeek: currentWeek + 1, day: massPlan || scheduledDay.winter ? day : null };
  const scheduledDate = scheduledDay.fridayDate || dateOfWeekday(day, weekMonday(trainingWeek, planStart));
  const guided = personalPlan && shownExercises?.length > 0 && !scheduledDay.weeklyMma && !scheduledDay.fridayDate;
  const canMakeUpToday = scheduledDay.unica && !completed[sessionKey] &&
    scheduledDate < calendarDay && scheduledDate === dateOfWeekday(day);
  const progress = saved.progress || [];
  const latest = progress[progress.length - 1];
  const latestWeight = [...progress].reverse().find((entry) => entry.weight)?.weight;
  const latestWaist = [...progress].reverse().find((entry) => entry.waist)?.waist;
  const todayKey = calendarDay;
  const todayLog = systemLogs.find((log) => log.date === new Date().toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit' }));

  const rewardOnce = (key, amount, message) => {
    if (saved.xpAwarded?.[key]) return;
    setSaved((prev) => ({ ...prev, xpAwarded: { ...(prev.xpAwarded || {}), [key]: true } }));
    onGainXp?.(amount, message);
  };
  const completeSession = (performedDate = scheduledDate) => {
    const nowDone = !completed[sessionKey];
    setSaved((prev) => ({
      ...(nowDone ? confirmLifts(prev, liftSlot, shownExercises) : prev),
      completed: { ...prev.completed, [sessionKey]: nowDone },
    }));
    const entry = { kind: kindForSession(scheduledDay.type), title: scheduledDay.short };
    if (nowDone) {
      logWorkout({ ...entry, date: performedDate, scheduledDate, minutes: scheduledDay.scheduledMinutes ?? durationMinutes(scheduledDay.duration) });
      if (personalPlan && !saved.xpAwarded?.[`session-${sessionKey}`]) setWin({ title: scheduledDay.short, xp: XP.session });
      rewardOnce(`session-${sessionKey}`, XP.session, `${scheduledDay.short} completata`);
    } else {
      unlogWorkout({ ...entry, date: scheduledDate });
    }
  };
  function markMmaExercise(key, value) {
    setSaved(prev => ({ ...prev, mmaChecks:{...prev.mmaChecks, [key]:value} }));
  }
  function finishFriday(plan) {
    const key = 'mma-friday-' + plan.friday;
    logWorkout({ kind:'mma', title:FRIDAY_TITLE, date:getLocalDateKey(), scheduledDate:plan.friday, minutes:Math.round(plan.totalSec / 60) });
    setSaved(prev => ({ ...prev, completed:{ ...prev.completed, [key]:true } }));
    if (personalPlan && !saved.xpAwarded?.['session-' + key]) setWin({ title: FRIDAY_TITLE, xp: XP.session });
    rewardOnce('session-' + key, XP.session, FRIDAY_TITLE + ' completata');
  }
  function liftField(name) {
    const baseline = scheduledDay.weeklyStrength && liftSlot.week === 16 &&
      previousLift(saved.liftWeeks, liftSlot.week, name, scheduledDay.baselineWeek);
    const failed = beforeFailedSave && liftEntry(beforeFailedSave, liftSlot, name) !== liftEntry(saved, liftSlot, name);
    return <LiftField key={sessionKey + name} name={name} lift={liftFor(saved, liftSlot, name)}
      baseline={baseline} onRetry={failed ? persistPlan : null}
      onSave={text => setSaved(prev => recordLift(prev, liftSlot, name, text))} />;
  }
  const saveMeasure = (event) => {
    event.preventDefault();
    const kg = Number(String(weight).replace(',', '.'));
    const cm = Number(String(waist).replace(',', '.'));
    const push = Number(pushups); const pull = Number(pullups); const trainingLoad = Number(String(load).replace(',', '.'));
    if (![kg, cm, push, pull, trainingLoad].some((value) => value > 0)) return;
    if ((kg && (kg < 45 || kg > 180)) || (cm && (cm < 45 || cm > 180))) return;
    setSaved((prev) => ({ ...prev, progress: [...(prev.progress || []), { date: todayKey, weight: kg || null, waist: cm || null, pushups: push || null, pullups: pull || null, load: trainingLoad || null }] }));
    rewardOnce(`measure-${todayKey}`, XP.measure, 'Misura registrata');
    setWeight(''); setWaist(''); setPushups(''); setPullups(''); setLoad('');
  };
  const sessionIcon = (type) => <ProtocolIcon name={type === 'strength' ? 'program' : type === 'optional' ? 'mma' : type} size={23} />;
  const submitProfile = (event) => {
    event.preventDefault();
    const next = {
      sex: profileForm.sex === 'f' ? 'f' : 'm',
      age: Math.round(toNumber(profileForm.age)) || null,
      heightCm: Math.round(toNumber(profileForm.heightCm)) || null,
      startWeightKg: toNumber(profileForm.startWeightKg),
      targetWeightKg: toNumber(profileForm.targetWeightKg),
      startWaistCm: toNumber(profileForm.startWaistCm) || null,
    };
    if (!(next.startWeightKg >= 40 && next.startWeightKg <= 200) || !(next.targetWeightKg >= 40 && next.targetWeightKg <= 200)) {
      setProfileError('Inserisci peso di partenza e obiettivo tra 40 e 200 kg.');
      return;
    }
    setProfileError('');
    saveProfile({ ...(profile || {}), ...next });
    setProfileSaved(true); setTimeout(() => setProfileSaved(false), 4000);
  };
  const setProfileField = (field) => (event) => setProfileForm((prev) => ({ ...prev, [field]: event.target.value }));
  const kcalRange = [0, 1, 2, 3, 4, 5, 6].map((index) => dayTarget(index, plannedWeeks[week][index].target));
  const rules = massPlan ? massaRules : nutritionRules.map((rule, index) => {
    if (index === 0 && fuel) return `Il tuo obiettivo: circa ${fuel.kcal.toLocaleString('it-IT')} kcal e ${fuel.protein} g di proteine al giorno (${fuelGoal === 'bulk' ? 'bulk' : 'cut'}). Conta la media della settimana, non il singolo giorno.`;
    if (index === 0) return `Partenza indicativa: ${Math.min(...kcalRange).toLocaleString('it-IT')}–${Math.max(...kcalRange).toLocaleString('it-IT')} kcal in base alla giornata. Le porzioni sono una guida, non un obbligo matematico.`;
    if (index === 1 && profile) return rule.replace(/circa \d+–\d+ g al giorno/, `circa ${Math.round(profile.startWeightKg * 1.8 / 5) * 5}–${Math.round(profile.startWeightKg * 2 / 5) * 5} g al giorno`);
    return rule;
  });
  const goalSpan = profile ? profile.startWeightKg - profile.targetWeightKg : 0;
  const goalPct = profile && goalSpan ? Math.max(3, Math.min(100, ((profile.startWeightKg - (latestWeight || profile.startWeightKg)) / goalSpan) * 100)) : 3;
  const creatineTaken = saved.creatineDate === todayKey;
  const toggleCreatine = () => {
    setSaved((prev) => ({ ...prev, creatineDate: prev.creatineDate === todayKey ? '' : todayKey }));
    if (!creatineTaken) rewardOnce(`creatine-${todayKey}`, XP.creatine, 'Creatina presa');
  };

  const planInfo = view === 'program' && <>
      <p className="cut-fine">{scheduledDay.unica ? 'Tocca ▶ accanto a ogni esercizio per vedere la tecnica. Segna il peso una volta. Lo ritrovi alla prossima seduta e puoi cambiarlo con la matita. Nelle note puoi aggiungere ripetizioni e regolazione della Unica.' : massPlan ? 'Scrivi il carico sotto ogni esercizio: più ripetizioni o più peso con la stessa tecnica vuol dire che stai crescendo. Quando arrivi in cima alle ripetizioni in tutte le serie, aumenta.' : 'Finché sei in deficit il muscolo cresce poco per tutti: se braccia e cosce non calano e le ripetizioni salgono, sta funzionando. Scrivi il carico sotto ogni esercizio, così vedi se avanzi.'}</p>
      <p className="cut-note"><strong>{currentPhase.name}</strong> · {scheduledDay.coaching || currentPhase.detail}</p>
      {winter ? <div className="cut-phase-list"><p>Serie tradizionali. Completa un esercizio alla volta, poi passa al successivo. Scegli la versione leggera se recuperi con difficoltà.</p>
        <a className="cut-source" href="https://acsm.org/resistance-training-guidelines-update-2026/" target="_blank" rel="noreferrer">Allenamento di forza · ACSM</a>
        <a className="cut-source" href="https://www.cdc.gov/physical-activity-basics/measuring/index.html" target="_blank" rel="noreferrer">Ritmo della camminata · CDC</a>
      </div> : <div className="cut-phase-list">{phases.map((phase) => <details key={phase.weeks}><summary><span>SETTIMANE {phase.weeks}</span><b>{phase.name}</b></summary><p>{phase.detail}</p></details>)}</div>}
  </>;
  const sharedBoxes = <>
    {view === 'food' && fixedMenu && <FamilyMenuControls family={family} chatId={chatId} canPublish={personalPlan}
      onStart={() => family.start(mealPrefs, mealPicks)} week={week} day={day} date={todayKey} />}
    {view === 'food' && <section className="cut-section">
      <div className="cut-section-title">Dislike condivisi</div>
      {shared.error && <p role="status">Sincronizzazione in attesa. Riprovo appena possibile.</p>}
      {sharedDishes.length > 0 ? <ul className="cut-shared-list">{sharedDishes.map(id =>
        <li key={id}>{DISH_TITLE[id]} <b>👎 {shared.counts[id]}</b></li>)}</ul>
        : !shared.error && <p className="cut-fine">I dislike sui piatti compariranno qui per tutti.</p>}
    </section>}
  </>;
  const MealRow = personalPlan ? motion.div : 'div';

  return <main className={`cut-page cut-view-${view}${massPlan ? ' manga' : personalPlan ? ' comic' : ''}`}>
    <header className="cut-topline"><span>SHADOW / 01</span><span>PROTOCOLLO {massPlan ? 'MASSA' : fixedMenu || fuelGoal === 'cut' ? 'CUT' : 'BULK'}</span></header>
    {view === 'today' && personalPlan && <ComicHome log={trainingLog} days={trainingDays} week={currentWeek} start={planStart} level={level}
      todaySession={todayTraining} tomorrow={trainingDays[(today + 1) % 7]} creatineTaken={creatineTaken} onCreatine={toggleCreatine} weight={latestWeight && round1(latestWeight)}
      meals={plannedWeeks[Math.min(currentWeek, totalWeeks - 1)][today].slots.map((slot) => ({ label: mealText(slot.label,currentWeek), title: mealText(recipeFor(slot.meal)?.title || slot.meal,currentWeek), image: slot.image && !missingImages[slot.image] ? slot.image : null }))}
      onToday={() => guided && !completed[sessionKey] ? setPlaying(true) : todayTraining.weeklyMma ? onNavigate('mma', { mmaDay: today }) : onNavigate('program')}
      onOpenDay={(i) => onNavigate('program', { mmaDay: i })} onNavigate={onNavigate} rewardOnce={rewardOnce} imageMissing={imageMissing} />}
    {view === 'today' && !personalPlan && <>
      {massPlan ? <section className="manga-hero">
        <img className="manga-art" src={currentPhase.art} alt="" />
        <span className="manga-sfx" aria-hidden="true">ゴゴゴ</span>
        <div><span className="manga-chapter">第{trainingWeek + 1}話 · Capitolo {trainingWeek + 1}</span><h1>{currentPhase.name}</h1><p>Oggi circa {targetFor(today).toLocaleString('it-IT')} kcal. Si sale piano: 0,2–0,3 kg a settimana, muscolo prima del grasso.</p></div>
      </section> : <section className="cut-hero">
        <div className="cut-hero-copy"><span className="cut-kicker">IL TUO PERCORSO • {trainingWeeks} SETTIMANE</span><h1>Il prossimo<br /><em>livello.</em></h1><p>{!fixedMenu ? (fuel ? `${fuelGoal === 'bulk' ? 'Bulk' : 'Cut'}: circa ${fuel.kcal.toLocaleString('it-IT')} kcal e ${fuel.protein} g di proteine al giorno. ` : '') : profile ? `Da ${formatKg(profile.startWeightKg)} kg verso ${formatKg(profile.targetWeightKg)} kg. ` : ''}Forza, velocità e continuità. Una giornata alla volta.</p></div>
        <img src="/avatar8.png" alt="" className="cut-hero-art" /><button type="button" className="cut-hero-summon" onClick={summonChase} aria-label="Evoca il drago" />
        <div className="cut-hero-line" />
      </section>}
      <section className="cut-status">
        <div><small>OBIETTIVO</small><strong>{profile ? <><CountUp value={profile.targetWeightKg} decimals={2} /> <span>kg</span></> : '—'}</strong></div><div><small>OGGI</small><strong><CountUp value={targetFor(today)} /> <span>kcal*</span></strong></div><div><small>FASE</small><strong>{currentPhase.name}</strong></div>
      </section>
      {(fixedMenu ? !profile : !fuel) && <button className="cut-setup" onClick={() => onNavigate(fixedMenu ? 'progress' : 'food')}><span><small>PRIMO PASSO</small><b>Imposta il tuo profilo</b><em>Peso, obiettivo e altezza: calorie e progressi si adattano a te.</em></span><ArrowRight size={18} /></button>}
      <p className="cut-fine">*Stima iniziale. Adattala alla media del peso, alla vita e all’energia negli allenamenti.</p>
      <section className="cut-section"><div className="cut-section-title"><span>OGGI / {dayNames[today].toUpperCase()}</span><button onClick={() => onNavigate('program')}>Settimana <ArrowRight size={15} /></button></div>
        <div className={`cut-feature cut-${todayTraining.type}`}><div className="cut-feature-icon">{sessionIcon(todayTraining.type)}</div><div>{todayTraining.duration !== '—' && <small>{todayTraining.duration}</small>}<h2>{todayTraining.short}</h2><p>{todayTraining.detail}</p></div></div>
        <div className="cut-actions"><button onClick={() => todayTraining.fridayDate ? onNavigate('mma', { mmaDay: 4 }) : onNavigate('program')}>{todayTraining.fridayDate ? 'Apri il coach del venerdì' : isRestDay(todayTraining) ? 'Vedi la settimana' : 'Apri sessione'} <ArrowRight size={16} /></button><button onClick={() => onNavigate('food')}>{fixedMenu ? 'Pasti di oggi' : 'Diario calorie'} <Utensils size={16} /></button></div>
      </section>
      <ThisWeekCard log={trainingLog} days={trainingDays} week={weekly.friday ? weekly.friday.week - 1 : planWeekIndex(new Date(), planStart)} start={planStart} onOpen={() => onNavigate('progress')} />
      <section className="cut-section"><div className="cut-section-title"><span>IL TUO SEGNALE</span><button onClick={() => onNavigate('progress')}>Progressi <ArrowRight size={15} /></button></div>
        <div className="cut-metrics"><div><small>PESO RECENTE</small><b>{latestWeight ? <><CountUp value={round1(latestWeight)} decimals={1} /> kg</> : 'Da registrare'}</b></div><div><small>GIROVITA</small><b>{latestWaist ? `${round1(latestWaist)} cm` : profile?.startWaistCm ? `${formatKg(profile.startWaistCm)} cm iniziali` : 'Da registrare'}</b></div></div>
        <p className="cut-fine">{todayLog?.consumed ? `Oggi hai registrato circa ${Math.round(todayLog.consumed)} kcal nel diario.` : 'Registra cibo e bevande nel diario, anche con quantità approssimative.'}</p>
      </section>
      <section className={`cut-creatine ${creatineTaken ? 'taken' : ''}`}><div className="cut-creatine-icon"><ProtocolIcon name="creatine" size={24} /></div><div><small>ABITUDINE QUOTIDIANA</small><h2>Creatina monoidrato</h2><p>3–5 g al giorno, se hai scelto di assumerla. Può far salire il peso iniziale per acqua nei muscoli.</p><button onClick={toggleCreatine}>{creatineTaken ? <Check size={15} /> : <Plus size={15} />}{creatineTaken ? 'Presa oggi' : <>Segna come presa <span className="cut-xp">+{XP.creatine} XP</span></>}</button></div></section>
      <section className="cut-section cut-brief"><span className="cut-kicker">LA REGOLA DI OGGI</span><p>{rules[today % rules.length]}</p></section>
    </>}

    {view === 'mma' && <MmaAcademy onNavigate={onNavigate} weekly={{ ...weekly, checks:saved.mmaChecks, mark:markMmaExercise }} initialDay={mmaDay} onFridayDone={finishFriday} />}

    {!personalPlan && sharedBoxes}
    {view === 'food' && !fixedMenu && <FuelTracker profile={profile} saveProfile={saveProfile} weightKg={latestWeight} systemLogs={systemLogs} onLogFood={onFoodEvent} onUndoFood={onFoodEvent} onTargets={onFuelTargets} />}
    {view === 'food' && fixedMenu && (!family.reader || family.data) && <>
      {massPlan ? <section className="cut-page-head"><span className="cut-kicker">{totalWeeks * 7} GIORNI • {totalWeeks} SETTIMANE</span><h1>Mangia.<br /><em>Cresci.</em></h1><p>Gli stessi piatti di Emanuele negli stessi giorni, con le dosi per mettere massa. Un piatto non ti piace? Cambialo tra le alternative: calorie e proteine restano in regola.</p></section> : <section className="cut-page-head"><span className="cut-kicker">{TOTAL_WEEKS * 7} GIORNI • {TOTAL_WEEKS} SETTIMANE</span><h1>Mangia bene.<br /><em>Con gusto.</em></h1><p>{personalPlan ? 'Tocca un piatto per la ricetta. Dal 4 gennaio si tolgono gli sgarri.' : 'Cucina da tutto il mondo, pesce almeno 3 volte a settimana, dolci con la tua whey al cioccolato-wafer e alternative per ogni piatto. McDonald’s, pizza e cocktail restano fino alla settimana 14. Dal 4 gennaio niente sgarri, con le stesse dosi di sempre.'}</p></section>}
      <div className="cut-week-picker"><button aria-label="Settimana precedente" onClick={() => setWeek((n) => Math.max(0, n - 1))}><ChevronLeft size={20} /></button><span>SETTIMANA <strong>{week + 1}</strong> / {totalWeeks}</span><button aria-label="Settimana successiva" onClick={() => setWeek((n) => Math.min(totalWeeks - 1, n + 1))}><ChevronRight size={20} /></button></div>
      {family.reader && <p className="cut-fine">{weekRangeLabel(week)} · {massPlan && week >= OLD_WEEKS ? `Porzioni di Alessandro · settimana ${week - OLD_WEEKS + 1} del piano massa` : 'Porzioni di Emanuele'}</p>}
      <div className="cut-day-strip">{dayNames.map((name, index) => <button key={name} className={day === index ? 'active' : ''} onClick={() => setDay(index)}>{name.slice(0, 3)}</button>)}</div>
      <section className="cut-meal-head"><span>{selectedMeal.day}</span><strong>obiettivo ≈ {dayTarget(day, selectedMeal.target).toLocaleString('it-IT')} kcal</strong></section>
      <div className="cut-plan-totals"><span><small>NEL PIANO</small><b>≈ {planTotals.kcal.toLocaleString('it-IT')} kcal</b></span><span className={planTotals.protein < (massPlan ? 122 : 140) ? 'low' : ''}><small>PROTEINE</small><b>≈ {planTotals.protein} g</b></span><span className={planTotals.fiber < 25 ? 'low' : ''}><small>FIBRE</small><b>≈ {planTotals.fiber} g</b></span></div>
      {!massPlan && planTotals.protein < 140 && <p className="cut-note">Proteine un po’ basse oggi: aggiungi uno shake con la tua whey al cioccolato-wafer (30 g ≈ +23 g).</p>}

      {selectedMeal.slots.map((slot, index) => { const { id, label, meal, swappedFrom, swapReason } = slot; const recipe = recipeFor(meal); const canRate = Boolean(week < oldWeeks ? swapGroup(day, index) : slot.family); const alternatives = family.reader ? [] : alternativesFor(slot, mealPrefs); return <MealRow className={`cut-meal-row cut-meal-${index}`} key={personalPlan ? `${week}-${day}-${label}` : label} {...(personalPlan ? slam(index) : null)}><button type="button" className="cut-meal" onClick={() => openMeal(label, meal, id)} aria-label={`Ricetta: ${mealText(recipe?.title || label)}`}>{slotImage(label) ? <img className="cut-meal-image" src={slotImage(label)} alt="" loading="lazy" onError={() => imageMissing(slotImage(label))} /> : personalPlan ? <img className="cut-meal-image cut-meal-comic" src={mealArt(mealText(label))} alt="" loading="lazy" /> : <span className="cut-meal-image cut-meal-icon" aria-hidden="true"><ProtocolIcon name={/calcio/i.test(label) ? 'football' : 'food'} size={34} /></span>}<div className="cut-meal-copy"><span>0{index + 1} / {mealText(label)}</span>{personalPlan && meal.includes(': ') ? <p><b>{mealText(meal.slice(0, meal.indexOf(': ')))}</b>{meal.slice(meal.indexOf(': ') + 2)}</p> : <p>{meal}</p>}{swappedFrom && <small className="cut-meal-swap">{swapReason === 'scelta' ? `Scelto da ${family.reader ? 'Emanuele' : 'te'} al posto di ${recipeFor(swappedFrom)?.title || swappedFrom}` : swapReason === 'gusto' ? `👎 al posto di ${recipeFor(swappedFrom)?.title || swappedFrom}` : `al posto di ${recipeFor(swappedFrom)?.title || swappedFrom}: tiene la settimana in equilibrio`}</small>}{recipe && <em className="cut-meal-macros">≈ {recipe.kcal} kcal · {recipe.protein} g proteine{recipe.tags?.includes('sera prima') ? ' · 🌙 sera prima' : ''} · <b>Ricetta</b></em>}</div><ArrowRight size={16} className="cut-meal-go" /></button>{canRate && thumbs(id)}{alternatives.length > 0 && <button type="button" className="cut-alt-open" onClick={() => setAltSlot(slot)}><Shuffle size={13} aria-hidden="true" /> {alternatives.length} alternative con gli stessi valori</button>}</MealRow>; })}
      {selectedMeal.note && !(personalPlan && isWinterWeek(week+1) && /calcio|partita/i.test(selectedMeal.note)) && <p className="cut-note">{selectedMeal.note}</p>}
      {week >= oldWeeks && <section className="cut-section cut-week-tools">
        {peoplePicker}
        <details><summary>🛒 Spesa della settimana</summary>{shoppingList(plannedWeeks[week], people).groups.map(([title, rows]) => <React.Fragment key={title}><h4 className="cut-shop-title">{title}</h4><ul className="cut-shop">{rows.map(([name, qty]) => <li key={name} className={ticked.includes(name) ? 'got' : ''}><label><input type="checkbox" checked={ticked.includes(name)} onChange={() => toggleShop(name)} /><span>{name}</span><b>{qty}</b></label></li>)}</ul></React.Fragment>)}<p className="cut-fine">{personalPlan && 'La domenica alle 10 ti arriva anche su Telegram, per la settimana dopo. '}Pollo, macinato e merluzzo costano meno comprati in blocco e congelati.</p></details>
        <details><summary>🍳 Il weekend prima: cosa preparare</summary><ul className="cut-shop">{weekPrep(plannedWeeks[week]).map((dish) => <li key={dish.id}><span>{dish.title}{dish.freezer ? ' · ❄️ si congela' : ''}</span><b>{dish.prepMin} min</b></li>)}</ul></details>
      </section>}
      <p className="cut-fine">Le calorie del giorno sono una stima. Quantità e prodotti reali possono cambiare molto il totale: usa il diario per calibrare le porzioni.</p>
      <button className="cut-primary" onClick={() => onNavigate('system')}>Registra ciò che hai mangiato <ArrowRight size={17} /></button>
      {!massPlan && (personalPlan ? <details className="px-fold"><summary><i aria-hidden="true">🍔</i><span><b>Ricette fit porn</b><small>Le idee in più, fuori dal piano</small></span></summary><div>{extraRecipes}</div></details>
        : <section className="cut-section"><div className="cut-section-title"><span>FIT PORN / RICETTE</span><BookOpen size={16} /></div>{extraRecipes}</section>)}
      {family.reader ? <section className="cut-section cut-tastes" aria-label="Gusti di Emanuele">
        <div className="cut-section-title"><span>GUSTI DI EMANUELE</span><ThumbsUp size={16} /></div>
        {[[superIds, '⭐ Super Like'], [likedIds, '👍 Mi piace'], [dislikedIds, '👎 Non mi piace']].map(([ids, label]) => ids.length > 0 &&
          <div className="cut-taste-group" key={label}><small>{label}</small><div>{ids.map(id => <span className="cut-taste" key={id}>{DISH_TITLE[id]}</span>)}</div></div>)}
        {!superIds.length && !likedIds.length && !dislikedIds.length && <p className="cut-fine">Ancora nessun voto.</p>}
      </section> : <section className="cut-section cut-tastes">
        <div className="cut-section-title"><span>I TUOI GUSTI</span>
          {likedIds.length > 0 ? <button type="button" onClick={() => setReviewIds(likedIds)}>Rivedi i Mi piace <Star size={15} /></button> : <ThumbsUp size={16} />}
          {personalPlan && !massPlan && <button type="button" onClick={() => { setSaved((prev) => ({ ...prev, voteAllSeen: false })); setVoteAll(true); }}>Vota tutte</button>}
        </div>{superIds.length || likedIds.length || dislikedIds.length ? <><p className="cut-fine">⭐ e 👍 non vengono mai tolti e sono i primi sostituti (prima i ⭐). 👎 escono da tutte le settimane: al loro posto entra un piatto simile che tiene calorie, proteine, fibre, pesce e legumi in regola. Tocca ⭐ accanto a un 👍 per dargli il super like; tocca un piatto per togliere il voto.</p>{[[superIds, 'super', '⭐ Super like'], [likedIds, 'up', '👍 Ti piacciono'], [dislikedIds, 'down', '👎 Non ti piacciono']].map(([ids, value, title]) => ids.length > 0 && <div className="cut-taste-group" key={value}><small>{title} · {ids.length}</small><div>{ids.map((id) => <span key={id} className="cut-taste-item"><button type="button" className={`cut-taste ${value} ${bursting(id) ? 'pop' : ''}`} onClick={() => setMealPref(id, value)} aria-label={`Togli il voto da ${DISH_TITLE[id]}`}>{value === 'super' && '⭐ '}{DISH_TITLE[id]} <span aria-hidden="true">×</span>{bursting(id) && <SuperBurst key={superBurst.n} />}</button>{value === 'up' && <button type="button" className="cut-taste-star" onClick={() => setMealPref(id, 'super')} aria-label={`Super like a ${DISH_TITLE[id]}`}><Star size={14} /></button>}</span>)}</div></div>)}</> : <p className="cut-fine">Metti 👍 o 👎 sui piatti del menu: li ricordo qui. Un 👎 sostituisce quel piatto in tutte le settimane con uno simile, senza uscire dalla dieta.</p>}</section>}
      {personalPlan ? <details className="px-fold"><summary><i aria-hidden="true">📖</i><span><b>Come usare il piano</b><small>Le regole dei pasti</small></span></summary><div>{rules.map((rule) => <p className="cut-rule" key={rule}>{rule}</p>)}</div></details>
        : <section className="cut-section"><div className="cut-section-title"><span>COME USARE IL PIANO</span></div>{rules.map((rule) => <p className="cut-rule" key={rule}>{rule}</p>)}</section>}
    </>}

    {personalPlan && sharedBoxes}

    {view === 'program' && <>
      {winter ? <section className="cut-page-head winter-heading">
        <span className="cut-kicker">FINO AL 31 GENNAIO · CUT</span>
        <h1>Forza e <em>MMA.</em></h1>
        <p>Parte alta lunedì e giovedì, gambe martedì e sabato. Dopo i pesi, camminata. MMA mercoledì e venerdì. Domenica riposo.</p>
      </section> : massPlan ? <section className="cut-page-head"><span className="cut-kicker">3 SEDUTE • ≈ 45 MIN</span><h1>Allenati<br /><em>per crescere.</em></h1><p>Martedì, giovedì e sabato, sempre tutto il corpo. Martedì e sabato con Emanuele, giovedì per conto tuo.</p></section> : <section className="cut-page-head"><span className="cut-kicker">CALCIO • FORZA • VELOCITÀ</span><h1>Allenati<br /><em>con metodo.</em></h1><p>{weekly.friday ? 'Calcio lunedì e giovedì, forza martedì e sabato, MMA mercoledì e venerdì.' : 'Il calcio resta fisso lunedì e giovedì. I carichi più impegnativi per le gambe arrivano sabato.'}</p></section>}
      {scheduledDay.fridayDate && weekly.friday.week > trainingWeeks
        ? <div className="cut-week-picker"><span>VENERDÌ · SETTIMANA <strong>{weekly.friday.week}</strong> · ANNO {weekly.friday.year}</span></div>
        : <div className="cut-week-picker"><button aria-label="Settimana precedente" onClick={() => showTrainingWeek(Math.max(0, trainingWeek - 1))}><ChevronLeft size={20} /></button><span>SETTIMANA <strong>{trainingWeek + 1}</strong> / {trainingWeeks}</span><button aria-label="Settimana successiva" onClick={() => showTrainingWeek(Math.min(trainingWeeks - 1, trainingWeek + 1))}><ChevronRight size={20} /></button></div>}
      {!personalPlan && planInfo}
      <div className="cut-day-strip">{dayNames.map((name, index) => <button key={name} className={day === index ? 'active' : ''} onClick={() => setDay(index)}>{name.slice(0, 3)}</button>)}</div>
      <section key={personalPlan ? day : undefined} className={`cut-feature cut-${trainingDays[day].type}`}>{personalPlan && <><img src={sessionArt(day, scheduledDay)} alt="" /><span className="cx-speed" aria-hidden="true" /></>}<div className="cut-feature-icon">{sessionIcon(trainingDays[day].type)}</div><div>{trainingDays[day].duration !== '—' && <small>{scheduledDay.fridayDate && new Date(scheduledDay.fridayDate + 'T12:00:00').toLocaleDateString('it-IT', { day:'numeric', month:'long', year:'numeric' }) + ' · '}{trainingDays[day].duration}</small>}<h2>{trainingDays[day].short}</h2><p>{trainingDays[day].detail}</p></div></section>
      {scheduledDay.winter && <p className="cut-note"><strong>{weekRangeLabel(trainingWeek)}</strong> · {scheduledDay.coaching}</p>}
      {trainingDays[day].focus && <p className="cut-note"><strong>Un solo obiettivo in campo:</strong> {trainingDays[day].focus}</p>}
      {guided && <motion.button type="button" className="cx-go cx-start" onClick={() => setPlaying(true)} {...slam(1)}>▶ Seduta guidata</motion.button>}
      {shownExercises && <><button className={`cut-toggle ${lightSelected ? 'active' : ''}`} aria-pressed={lightSelected}
        onClick={() => scheduledDay.fridayDate ? weekly.chooseFridayDose(lightSelected ? 'standard' : 'light') : scheduledDay.weeklyMma ? weekly.chooseDose(lightSelected ? 'standard' : 'light') : setLight(n => !n)}>
        {lightSelected ? 'Versione leggera attiva' : 'Scegli la versione leggera'} <RotateCcw size={15} /></button>
        {scheduledDay.weeklyMma && trainingWeek === currentWeek && <button className="cut-secondary" onClick={() => onNavigate('mma', { mmaDay: day })}>{scheduledDay.fridayDate ? 'Apri il coach del venerdì' : 'Apri il coach della settimana'} <ArrowRight size={16}/></button>}
        <div className="cut-exercises" key={personalPlan ? day : undefined}>{shownExercises.map(([name, prescription, info = {}], index, list) => <React.Fragment key={name}>{info.block && info.block !== list[index - 1]?.[2]?.block && <h3 className="cut-block-title">{info.block}</h3>}<div className={`cut-exercise ${exerciseVideo?.name === name ? 'open' : ''}`}><span>{String(index + 1).padStart(2, '0')}</span><div className="cut-exercise-main"><b>{name}</b><small>{scheduledDay.winter && info.rest ? prescription + " · recupero " + info.rest + " s" : scheduledDay.weeklyStrength ? prescription : light && info.block?.startsWith('Superserie') ? '2 serie facili, 3 ripetizioni di margine' : (trainingWeek < 7 || trainingWeek === 10) && info.block?.startsWith('Superserie') ? prescription.replace(/^3 ×/, '2 ×') : prescription}</small>{info.cue && <small className="cut-exercise-cue">{info.cue}</small>}{tracksLift(info) && liftField(name)}
        {exerciseVideo?.name === name && (() => { const videos = info.videos || videosFor(name); const current = videos[exerciseVideo.index] || videos[0]; return <div className="cut-exercise-video">
          {videos.length > 1 && <div className="cut-video-tabs">{videos.map((video, videoIndex) => <button type="button" key={video.id} className={videoIndex === exerciseVideo.index ? 'active' : ''} onClick={() => setExerciseVideo({ name, index: videoIndex })}>{video.label}</button>)}</div>}
          <iframe key={current.id} className="cut-video-frame" title={`Video tecnica: ${name}`} src={videoSrc(current)} allow="accelerometer; encrypted-media; gyroscope; picture-in-picture; fullscreen" allowFullScreen loading="lazy" />
          <small className="cut-video-credit">Video di {current.channel} · YouTube, in inglese{(scheduledDay.unica || scheduledDay.fridayDate) && <> · <a href={`https://www.youtube.com/watch?v=${current.id}${current.start ? `&t=${current.start}s` : ''}`} target="_blank" rel="noreferrer">{current.start ? 'Apri il capitolo su YouTube' : 'Apri su YouTube'}</a></>}</small>
        </div>; })()}
      </div>{(info.videos || videosFor(name)).length > 0 && <button type="button" className="cut-exercise-play" aria-expanded={exerciseVideo?.name === name} aria-label={`${exerciseVideo?.name === name ? 'Chiudi' : 'Guarda'} il video: ${name}`} onClick={() => setExerciseVideo((prev) => (prev?.name === name ? null : { name, index: 0 }))}><PlayCircle size={22} /></button>}</div></React.Fragment>)}</div><p className="cut-fine">{scheduledDay.weeklyMma ? 'Il timer include i recuperi tra i round. Se metti in pausa per rivedere un fotogramma, il conteggio si ferma.' : scheduledDay.unica ? 'Completa le serie di ogni esercizio prima di cambiare postazione. Recupera 90–120 s nel blocco Forza e circa 60 s nei complementari.' : scheduledDay.weeklyStrength ? 'Nelle superserie alterna i due esercizi e recupera 75 secondi dopo la coppia.' : trainingDays[day].type === 'football' ? 'Dolore forte a femorali, inguine, tendine o ginocchio: fermati e dillo all’allenatore. Gambe pesanti o meno di 6 ore di sonno: fai solo i primi due punti. Femorali ancora rigidi dal sabato: scatti sotto l’85%.' : trainingDays[day].type === 'strength' ? 'Superserie: fai il primo esercizio, subito il secondo, poi riposa 75 secondi e ripeti. Negli esplosivi fermati appena rallenti. Tutto il resto: chiudi la serie vicino al limite, con tecnica pulita.' : 'Riposa 60–90 s tra le serie. Ferma la serie quando la tecnica peggiora.'}</p></>}
      {isRestDay(scheduledDay) ? <p className="cut-note">Giorno di riposo: niente da segnare. Il recupero fa parte del piano.</p> : <>
        <button className={`cut-primary ${completed[sessionKey] ? 'done' : ''}`} onClick={() => completeSession(canMakeUpToday ? calendarDay : scheduledDate)}>
          {completed[sessionKey] ? <><Check size={18} />Sessione completata</> : <><Plus size={18} />{canMakeUpToday ? 'Segna come fatta oggi' : 'Segna come completata'} <span className="cut-xp">+{XP.session} XP</span></>}
        </button>
        {canMakeUpToday && <button className="cut-secondary" onClick={() => completeSession()}>L’ho fatta {dayNames[day].toLowerCase()} {Number(scheduledDate.slice(-2))}</button>}
      </>}
      {scheduledDay.unica ? <section className="cut-section">
        <div className="cut-section-title"><span>GUIDA TECHNOGYM</span><PlayCircle size={18} /></div>
        <a className="cut-source" href={`https://www.youtube.com/watch?v=${unicaGuideId}`} target="_blank" rel="noreferrer">Guarda tutte le postazioni della Unica su YouTube <ArrowRight size={15} /></a>
      </section> : !scheduledDay.fridayDate && <section className="cut-section"><div className="cut-section-title"><span>VIDEO TECNICA</span><PlayCircle size={18} /></div><button className="cut-video" onClick={() => setVideoOpen((n) => !n)}><img src={personalPlan ? '/fumetto/forza.webp' : '/avatar7.png'} alt="" /><span><PlayCircle size={28} /><b>{videoOpen ? 'Nascondi video' : 'Guarda le dimostrazioni'}</b><small>Riscaldamento, squat, trazioni • NHS</small></span></button>{videoOpen && <div className="cut-video-links"><div className="cut-video-tabs">{[['1763945815001', 'Warm-up'], ['1763919389001', 'Squat'], ['1763919425001', 'Trazioni']].map(([id, label]) => <button key={id} className={videoId === id ? 'active' : ''} onClick={() => setVideoId(id)}>{label}</button>)}</div><iframe key={videoId} className="cut-video-frame" title="Dimostrazione tecnica NHS" src={`https://players.brightcove.net/79855382001/EkC1XU82e_default/index.html?videoId=${videoId}`} allow="encrypted-media; fullscreen; picture-in-picture" allowFullScreen loading="lazy" /><a href="https://www.nhs.uk/live-well/exercise/strength-and-flex-exercise-plan-how-to-videos/" target="_blank" rel="noreferrer">Altri video NHS <ArrowRight size={15} /></a></div>}</section>}
      {personalPlan && <details className="px-fold"><summary><i aria-hidden="true">🧭</i><span><b>Come funziona il piano</b><small>{currentPhase.name}: fasi e consigli</small></span></summary><div>{planInfo}</div></details>}
      <button className="cut-secondary" onClick={() => onNavigate('training')}>Apri il vecchio laboratorio allenamento <ArrowRight size={16} /></button>
    </>}

    {view === 'progress' && (() => {
      const nowWeek = currentWeek;
      const status = (onOpen) => <SaveStatus log={trainingLog} measures={progress.length} votes={Object.keys(mealPrefs).length} onOpen={onOpen} />;
      const strengthInputs = <><label>Piegamenti consecutivi<input inputMode="numeric" value={pushups} onChange={(e) => setPushups(e.target.value)} placeholder="es. 30" /></label><label>Trazioni consecutive<input inputMode="numeric" value={pullups} onChange={(e) => setPullups(e.target.value)} placeholder="es. 3" /></label><label>Carico di riferimento (kg per manubrio)<input inputMode="decimal" value={load} onChange={(e) => setLoad(e.target.value)} placeholder="es. 12" /></label></>;
      const form = <form className="cut-form" onSubmit={saveMeasure}><label>Peso del mattino (kg)<input inputMode="decimal" value={weight} onChange={(e) => setWeight(e.target.value)} placeholder="es. 86,2" /></label><label>Girovita (cm)<input inputMode="decimal" value={waist} onChange={(e) => setWaist(e.target.value)} placeholder="es. 91" /></label>{personalPlan ? <details className="px-tests"><summary>Aggiungi una prova di forza</summary>{strengthInputs}</details> : strengthInputs}<button className="cut-primary" type="submit">Salva misura <Plus size={17} />{!saved.xpAwarded?.[`measure-${todayKey}`] && <span className="cut-xp">+{XP.measure} XP</span>}</button></form>;
      const trend = <WeightTrend progress={progress} startWeight={profile?.startWeightKg} targetWeight={profile?.targetWeightKg} />;
      const history = <section className="cut-section"><div className="cut-section-title"><span>STORICO MISURE</span></div>{progress.length ? [...progress].reverse().map((entry, index) => <div className="cut-history" key={`${entry.date}-${index}`}><span>{new Date(`${entry.date}T12:00:00`).toLocaleDateString('it-IT', { day: 'numeric', month: 'short' })}</span><b>{entry.weight ? `${round1(entry.weight)} kg` : entry.pushups ? `${entry.pushups} pieg.` : '—'}</b><b>{entry.waist ? `${round1(entry.waist)} cm` : entry.pullups ? `${entry.pullups} traz.` : entry.load ? `${round1(entry.load)} kg` : '—'}</b></div>) : <p className="cut-fine">La prima misura del mattino avvierà lo storico dei progressi.</p>}</section>;
      const panels = {
        anno: <YearStats log={trainingLog} progress={progress} start={planStart} currentWeek={nowWeek} totalWeeks={trainingWeeks} />,
        settimane: <>
        <WeeksHistory log={trainingLog} start={planStart} currentWeek={nowWeek} totalWeeks={trainingWeeks} />
      <TrainingLog />
        </>,
        forza: <StrengthPanel progress={progress} onAddMeasure={() => personalPlan ? document.querySelector('.cut-form')?.scrollIntoView({ behavior: 'smooth', block: 'center' }) : setProgressTab('corpo')} />,
        corpo: <>
      {profile && <div className="cut-goal"><div><small>PARTENZA</small><b>{formatKg(profile.startWeightKg)} kg</b></div><div className="cut-goal-track" role="progressbar" aria-label="Avanzamento verso l'obiettivo" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(goalPct)}><span style={{ transform: `scaleX(${goalPct / 100})` }} /></div><div><small>OBIETTIVO</small><b>{formatKg(profile.targetWeightKg)} kg</b></div></div>}
          {trend}{form}{history}
        </>,
        profilo: <>
      <PrivateBackup/>
      <ProgressRecovery chatId={chatId} onHelp={() => onNavigate('help')}/>
      <details className="cut-profile" open={!profile}><summary><span>IL TUO PROFILO</span><b>{profile ? 'Modifica' : 'Da impostare'}</b></summary>
        <form className="cut-form cut-profile-form" onSubmit={submitProfile}>
          <div className="cut-sex" role="radiogroup" aria-label="Sesso biologico, per la stima delle calorie">{[['m', 'Uomo'], ['f', 'Donna']].map(([value, label]) => <button type="button" role="radio" aria-checked={profileForm.sex === value} key={value} className={profileForm.sex === value ? 'active' : ''} onClick={() => setProfileForm((prev) => ({ ...prev, sex: value }))}>{label}</button>)}</div>
          <div className="cut-form-row"><label>Età<input inputMode="numeric" value={profileForm.age} onChange={setProfileField('age')} placeholder="es. 25" /></label><label>Altezza (cm)<input inputMode="numeric" value={profileForm.heightCm} onChange={setProfileField('heightCm')} placeholder="es. 178" /></label></div>
          <div className="cut-form-row"><label>Peso di partenza (kg)<input inputMode="decimal" value={profileForm.startWeightKg} onChange={setProfileField('startWeightKg')} placeholder="es. 80" required /></label><label>Obiettivo (kg)<input inputMode="decimal" value={profileForm.targetWeightKg} onChange={setProfileField('targetWeightKg')} placeholder="es. 76" required /></label></div>
          <label>Girovita iniziale (cm, facoltativo)<input inputMode="decimal" value={profileForm.startWaistCm} onChange={setProfileField('startWaistCm')} placeholder="es. 88" /></label>
          {profileError && <p className="cut-error" role="alert">{profileError}</p>}
          <button className="cut-primary" type="submit">{profileSaved ? 'Profilo salvato!' : 'Salva profilo'} <Check size={17} /></button>
        </form>
      </details>
      {profileSaved && <p className="cut-saved-note" role="status">✓ Profilo salvato su questo telefono</p>}
      {personalPlan && <EggCollection />}
      <section className="cut-section"><div className="cut-section-title"><span>CHECK OGNI 4 SETTIMANE</span></div><p className="cut-rule">Segna anche quante trazioni e piegamenti consecutivi riesci a fare e i carichi usati. Se forza, energia o prestazioni calano troppo, alleggerisci l’allenamento e rivedi l’apporto energetico.</p><p className="cut-rule">Le stime di massa grassa della bilancia OKOK servono solo come riferimento: peso medio, girovita e prestazioni sono più utili per questo percorso.</p></section>
      <section className="cut-section"><div className="cut-section-title"><span>FONTI DEL PROTOCOLLO</span></div>{(massPlan ? massaEvidence : evidence).map((source) => <a className="cut-source" href={source.url} key={source.url} target="_blank" rel="noreferrer">{source.label}<ArrowRight size={15} /></a>)}</section>
        </>,
      };
      if (personalPlan) return <ComicProgress log={trainingLog} days={trainingDays} week={nowWeek} start={planStart} profile={profile} weight={latestWeight} panels={panels} form={form} trend={trend} history={history} status={status} />;
      return <>
      <section className="cut-page-head"><span className="cut-kicker">MISURA • ADATTA • CONTINUA</span><h1>Vedi il<br /><em>cambiamento.</em></h1><p>Conta la tendenza di più settimane, non il numero di una singola pesata.</p></section>
      <div className="wk-tabs" role="tablist" aria-label="Sezioni dei progressi">{[['anno', 'Anno'], ['settimane', 'Settimane'], ['forza', 'Forza'], ['corpo', 'Corpo'], ['profilo', 'Profilo']].map(([id, label]) => <button type="button" role="tab" aria-selected={progressTab === id} key={id} className={progressTab === id ? 'active' : ''} onClick={() => setProgressTab(id)}>{label}</button>)}</div>
      {status(progressTab === 'profilo' ? null : () => setProgressTab('profilo'))}
      {panels[progressTab]}
      </>;
    })()}
    {playing && guided && <ComicSession id={`${scheduledDate}-${shownExercises.length}`} title={scheduledDay.short} exercises={shownExercises} field={liftField} video={(name, info) => { const first = (info?.videos || videosFor(name))[0]; return first && videoSrc(first); }} onClose={() => setPlaying(false)}
      onFinish={() => { setPlaying(false); if (!completed[sessionKey]) completeSession(canMakeUpToday ? calendarDay : scheduledDate); }} />}
    {win && <ComicWin win={win} log={trainingLog} onClose={() => { setWin(null); fireEgg(surpriseEgg()); }} />}
    {altSlot && <MealAlternatives slot={altSlot} dishes={alternativesFor(altSlot, mealPrefs)} plannedTitle={recipeFor(altSlot.swappedFrom)?.title} missingImages={missingImages} onImageMissing={imageMissing} onPick={(id) => setMealPick(altSlot, id)} onReset={() => setMealPick(altSlot, null)} onOpen={(dish) => setSelectedRecipe({ ...dish, tag: `${altSlot.label} • ${dish.time}` })} onClose={() => setAltSlot(null)} />}
    {voteAll && personalPlan && !massPlan && !family.reader && !saved.voteAllSeen && ['today', 'food'].includes(view) &&
      <RecipeVoteAll ids={MY_DISHES} titles={DISH_TITLE} images={DISH_IMAGE} prefs={mealPrefs} thumbs={thumbs}
        onLater={() => setVoteAll(false)} onDone={() => setSaved((prev) => ({ ...prev, voteAllSeen: true }))} />}
    {reviewIds.length > 0 && <LikedRecipeReview ids={reviewIds} prefs={mealPrefs} titles={DISH_TITLE}
      burst={superBurst}
      onPromote={id => setMealPref(id, 'super')} onClose={() => setReviewIds([])} />}
    {superBurst && mealPrefs[superBurst.id] === 'super' && <div key={superBurst.n} className="cut-super-toast" role="status"><Star size={42} /><b>SUPER LIKE</b><small>{DISH_TITLE[superBurst.id] || ''}</small></div>}
    {selectedRecipe && <div className="cut-modal-backdrop" onClick={() => setSelectedRecipe(null)}><div className="cut-modal" role="dialog" aria-modal="true" aria-labelledby="cut-recipe-title" onClick={(e) => e.stopPropagation()}><button className="cut-close" onClick={() => setSelectedRecipe(null)}>Chiudi</button>{selectedRecipe.image && !missingImages[selectedRecipe.image] && <img src={selectedRecipe.image} alt="" onError={() => imageMissing(selectedRecipe.image)} />}<small>{selectedRecipe.tag}</small><h2 id="cut-recipe-title">{selectedRecipe.title}</h2>{SWAPPABLE.has(selectedRecipe.id) && <>{thumbs(selectedRecipe.id, true)}{mealPrefs[selectedRecipe.id] === 'down' && <p className="cut-thumbs-note">Fatto: non comparirà più nel piano, al suo posto c’è un piatto simile. Premi di nuovo 👎 per riaverlo.</p>}{mealPrefs[selectedRecipe.id] === 'up' && <p className="cut-thumbs-note">Salvato: non lo tolgo mai, ed è tra i primi sostituti.</p>}</>}{selectedRecipe.kcal && <div className="cut-macro-chips"><span>≈ {selectedRecipe.kcal} kcal</span><span>{selectedRecipe.protein} g proteine</span>{selectedRecipe.fiber != null && <span>{selectedRecipe.fiber} g fibre</span>}{selectedRecipe.cost != null && <span>≈ {selectedRecipe.cost.toFixed(2).replace('.', ',')} € a porzione</span>}{selectedRecipe.tags?.includes('sera prima') && <span>🌙 si prepara la sera prima</span>}</div>}{selectedRecipe.why && <p className="cut-fine">{selectedRecipe.why}</p>}<h3>Ingredienti</h3>{selectedRecipe.dose ? <>{peoplePicker}<ul className="cut-ingredients">{selectedRecipe.dose.map((item) => <li key={item[0]}>{doseLine(item, people)}</li>)}</ul></> : Array.isArray(selectedRecipe.ingredients) ? <ul className="cut-ingredients">{selectedRecipe.ingredients.map((item) => <li key={item}>{item}</li>)}</ul> : <p>{selectedRecipe.ingredients}</p>}<h3>Preparazione</h3>{Array.isArray(selectedRecipe.steps) ? <ol className="cut-steps">{selectedRecipe.steps.map((step) => <li key={step}>{step}</li>)}</ol> : <p>{selectedRecipe.steps}</p>}{selectedRecipe.kcal && <p className="cut-fine">Valori stimati sulle quantità indicate: condimenti e marche li cambiano. Registra nel diario quello che mangi davvero.</p>}</div></div>}
  </main>;
}
